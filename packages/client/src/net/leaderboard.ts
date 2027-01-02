import type { SpeedSetting } from '@jelly/core';
import { FIREBASE_CONFIG } from './firebaseConfig';
import { APP_VERSION } from '../update';
import { PREVIEW } from '../preview';
import { SEASON, cleanName, type ScoreEntry } from '../ui/profile';

/**
 * The world leaderboard (Firebase Firestore). Finished Endless runs are posted with the player's name, and the boards
 * are read as top 50s: all time or this week (Monday to Sunday, UTC), one board per speed, this season only
 * (season 2 began with 2.0's rescaled scoring; season 1's runs stay in the database, unshown).
 * The Firebase code only loads the first time it's needed, so it costs nothing until then.
 * Rules (what may be posted) are in firebase/firestore.rules.
 *
 * Dev: ?fbemu uses the local Firebase emulators (npm run test:rules starts the Firestore one).
 */

const EMULATOR = import.meta.env.DEV && new URLSearchParams(location.search).has('fbemu');
const CONFIG = EMULATOR ? { apiKey: 'demo-key', authDomain: 'demo-jelly-jar.firebaseapp.com', projectId: 'demo-jelly-jar', appId: 'demo' } : PREVIEW ? null : FIREBASE_CONFIG;

export const leaderboardOn = (): boolean => !!CONFIG;

export type Period = 'week' | 'all';

export interface WorldRow {
  id: string;
  name: string;
  score: number;
  /** Level reached, 0-based. */
  level: number;
  speed: SpeedSetting;
  /** Level the run started at, 0-based (an Endless checkpoint; 0: Level 1). */
  start: number;
  /** This device's own score (same anonymous player). */
  mine: boolean;
  /** The player (anonymous id) and when it was posted (ms), for the beaten-score alerts (2.8+). */
  uid: string;
  at: number;
}

const BOARD_SIZE = 50;
const POSTS_KEY = 'jellyjar.posts';
/** A post that keeps failing (offline for a week, or refused) is given up on after this many tries. */
const MAX_TRIES = 6;

/** Weeks start Monday 00:00 UTC (the rules work them out the same way). */
export const weekOf = (ms: number): number => Math.floor((ms + 259200000) / 604800000);

// --------------------------------------------------------------------------------------------- connection

type Fs = typeof import('firebase/firestore/lite');
interface Conn {
  fs: Fs;
  db: import('firebase/firestore/lite').Firestore;
  uid: string;
}

let conn: Promise<Conn> | null = null;

function connect(): Promise<Conn> {
  if (!CONFIG) return Promise.reject(new Error('no leaderboard'));
  conn ??= (async () => {
    const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore/lite')]);
    const app = initializeApp(CONFIG);
    const a = auth.getAuth(app);
    const db = fs.getFirestore(app);
    if (EMULATOR) {
      auth.connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
      fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    }
    // an anonymous player: no account, no email; the same id on this device from run to run
    await a.authStateReady();
    const user = a.currentUser ?? (await auth.signInAnonymously(a)).user;
    return { fs, db, uid: user.uid };
  })();
  // a failure (offline) isn't kept: the next call tries again
  conn.catch(() => (conn = null));
  return conn;
}

// ------------------------------------------------------------------------------------------------ names

/** Words a name can't contain (letters only, after undoing l33t-speak). Anything that slips by, delete in the console. */
const BLOCKED = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fag', 'slut', 'whore', 'rape', 'nazi', 'hitler', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'porn', 'retard', 'kike', 'spic', 'chink', 'twat', 'wank', 'asshole'];

function boardName(name: string): string {
  const n = cleanName(name).replace(/[<>\u0000-\u001f]/g, '').trim();
  const plain = n
    .toLowerCase()
    .replace(/[0@]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/3/g, 'e')
    .replace(/[4]/g, 'a')
    .replace(/[5$]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z]/g, '');
  return !n || BLOCKED.some((w) => plain.includes(w)) ? 'Player' : n;
}

// ------------------------------------------------------------------------------------------------ posting

interface Pending {
  id: string;
  name: string;
  score: number;
  level: number;
  speed: SpeedSetting;
  /** Level the run started at, 0-based. */
  start?: number;
  /** Scoring season (missing: season 1, queued before 2.0). */
  season?: number;
  /** When the run ended (its week). */
  date: number;
  tries: number;
}

function readPosts(): Pending[] {
  try {
    const v = JSON.parse(localStorage.getItem(POSTS_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function writePosts(p: Pending[]): void {
  try {
    if (p.length) localStorage.setItem(POSTS_KEY, JSON.stringify(p));
    else localStorage.removeItem(POSTS_KEY);
  } catch {
    /* storage blocked */
  }
}

const newId = () => `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Line a finished run up to post (posting itself is flushPosts). Returns its id, to find it on the boards. */
export function queuePost(e: ScoreEntry): string | null {
  if (!CONFIG || e.score <= 0) return null;
  const id = newId();
  writePosts([...readPosts(), { id, name: e.name, score: Math.round(e.score), level: e.level, speed: e.speed, start: e.start ?? 0, season: SEASON, date: e.date, tries: 0 }]);
  return id;
}

/** The player typed their name after the run: a post still waiting goes up with it. */
export function renamePost(id: string, name: string): void {
  writePosts(readPosts().map((p) => (p.id === id ? { ...p, name } : p)));
}

let flushing: Promise<string[]> | null = null;

/**
 * Post everything waiting (oldest first). Returns the ids that went up. Runs that can't go yet stay queued:
 * offline, or a second run within 20 s of the last post (the rules' spam limit), and try again next time.
 */
export function flushPosts(): Promise<string[]> {
  if (!CONFIG || !readPosts().length) return Promise.resolve([]);
  flushing ??= (async () => {
    const done: string[] = [];
    try {
      const { fs, db, uid } = await connect();
      for (const p of readPosts()) {
        // too old for the rules' "this week or last week", or queued in the old scoring season: drop it
        if (weekOf(Date.now()) - weekOf(p.date) > 1 || p.season !== SEASON) {
          writePosts(readPosts().filter((q) => q.id !== p.id));
          continue;
        }
        try {
          const b = fs.writeBatch(db);
          b.set(fs.doc(db, 'scores', p.id), {
            uid,
            name: boardName(p.name),
            score: p.score,
            level: Math.max(0, Math.min(98, p.level)),
            speed: p.speed,
            season: SEASON,
            start: Math.max(0, Math.min(p.level, p.start ?? 0)),
            week: weekOf(p.date),
            at: fs.serverTimestamp(),
            v: String(APP_VERSION).slice(0, 12),
          });
          b.set(fs.doc(db, 'players', uid), { last: fs.serverTimestamp() });
          await b.commit();
          done.push(p.id);
          writePosts(readPosts().filter((q) => q.id !== p.id));
        } catch {
          writePosts(readPosts().flatMap((q) => (q.id !== p.id ? [q] : q.tries + 1 >= MAX_TRIES ? [] : [{ ...q, tries: q.tries + 1 }])));
          break; // the rest wait for the next flush
        }
      }
    } catch {
      /* offline: everything stays queued */
    }
    return done;
  })().finally(() => (flushing = null));
  return flushing;
}

// ------------------------------------------------------------------------------------------------ reading

/** One board: the top 50 for a speed, all time or this week. Throws when it can't be reached. */
export async function topScores(speed: SpeedSetting, period: Period): Promise<WorldRow[]> {
  const { fs, db, uid } = await connect();
  const where = [fs.where('speed', '==', speed), fs.where('season', '==', SEASON)];
  if (period === 'week') where.push(fs.where('week', '==', weekOf(Date.now())));
  const snap = await fs.getDocs(fs.query(fs.collection(db, 'scores'), ...where, fs.orderBy('score', 'desc'), fs.limit(BOARD_SIZE)));
  const rows: WorldRow[] = snap.docs.map((d) => {
    const v = d.data();
    return { id: d.id, name: String(v.name ?? 'Player'), score: Number(v.score) || 0, level: Number(v.level) || 0, start: Number(v.start) || 0, speed, mine: v.uid === uid, uid: String(v.uid ?? ''), at: msOf(v.at) };
  });
  try {
    worldBoardHook?.(speed, period, rows, uid);
  } catch {
    /* an alert bug never breaks the board */
  }
  return rows;
}

let worldBoardHook: ((speed: SpeedSetting, period: Period, rows: WorldRow[], me: string) => void) | null = null;
/** Called with every Endless board read (the beaten-score alerts compare it with the last time, 2.8+). */
export const onWorldBoard = (fn: typeof worldBoardHook): void => void (worldBoardHook = fn);

/** An Endless run as the "posted since" check sees it (2.8+). */
export interface RunPost {
  uid: string;
  speed: SpeedSetting;
  season: number;
  week: number;
  score: number;
  at: number;
}

/** Endless runs posted after `since` (server ms), oldest first, up to `pages` × 100. */
export async function runPostsSince(since: number, pages = 3): Promise<{ posts: RunPost[]; me: string }> {
  const { fs, db, uid } = await connect();
  const posts: RunPost[] = [];
  let after = since;
  for (let i = 0; i < pages; i++) {
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'scores'), fs.where('at', '>', fs.Timestamp.fromMillis(after)), fs.orderBy('at', 'asc'), fs.limit(100)));
    for (const d of snap.docs) {
      const v = d.data();
      const sp = v.speed as SpeedSetting;
      posts.push({ uid: String(v.uid ?? ''), speed: sp, season: Number(v.season) || 1, week: Number(v.week) || 0, score: Number(v.score) || 0, at: msOf(v.at) });
    }
    if (snap.docs.length < 100) break;
    after = posts[posts.length - 1].at;
  }
  return { posts, me: uid };
}

/** Where a posted run landed: its place on this week's and the all-time board (0: not in the top 50). */
export async function placeOf(id: string, speed: SpeedSetting): Promise<{ week: number; all: number }> {
  const [week, all] = await Promise.all([topScores(speed, 'week'), topScores(speed, 'all')]);
  return { week: week.findIndex((r) => r.id === id) + 1, all: all.findIndex((r) => r.id === id) + 1 };
}

// ------------------------------------------------------------------------------------------------ Journey stages

const STAGE_POSTS_KEY = 'jellyjar.stagePosts';

/** A stage best waiting to go up: only the best per stage is kept. */
interface StagePending {
  name: string;
  score: number;
  stars: number;
  tries: number;
}

export interface StageRow {
  name: string;
  score: number;
  stars: number;
  mine: boolean;
  /** The anonymous player who posted it, and when (server time, ms; 0 if not known). */
  uid: string;
  at: number;
}

/** Every read of a stage's board is also told to this (2.7+: the beaten-score alerts keep their snapshots fresh). */
let stageBoardHook: ((stage: string, rows: StageRow[]) => void) | null = null;
export const onStageBoard = (fn: (stage: string, rows: StageRow[]) => void): void => void (stageBoardHook = fn);

const msOf = (v: unknown): number => (v && typeof (v as { toMillis?: () => number }).toMillis === 'function' ? (v as { toMillis: () => number }).toMillis() : 0);

function readStagePosts(): Record<string, StagePending> {
  try {
    const v = JSON.parse(localStorage.getItem(STAGE_POSTS_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function writeStagePosts(p: Record<string, StagePending>): void {
  try {
    if (Object.keys(p).length) localStorage.setItem(STAGE_POSTS_KEY, JSON.stringify(p));
    else localStorage.removeItem(STAGE_POSTS_KEY);
  } catch {
    /* storage blocked */
  }
}

/** A new personal best on a Journey stage: line it up for that stage's board (flushStageBests posts it). */
export function queueStageBest(stage: string, name: string, score: number, stars: number): boolean {
  if (!CONFIG || score <= 0 || stars < 1) return false;
  const all = readStagePosts();
  if ((all[stage]?.score ?? 0) >= score) return true;
  all[stage] = { name, score: Math.round(score), stars, tries: 0 };
  writeStagePosts(all);
  return true;
}

/** The name was typed after the stage: bests still waiting go up with it. */
export function renameStageBests(name: string): void {
  const all = readStagePosts();
  for (const k of Object.keys(all)) all[k].name = name;
  writeStagePosts(all);
}

let stageFlushing: Promise<string[]> | null = null;

/**
 * Post the waiting stage bests. A post the rules turn down (a better score is already up, from another device,
 * or the 20-second limit) is tried again a few times, then dropped. Returns the stages that went up.
 */
export function flushStageBests(): Promise<string[]> {
  if (!CONFIG || !Object.keys(readStagePosts()).length) return Promise.resolve([]);
  stageFlushing ??= (async () => {
    const done: string[] = [];
    try {
      await flushPosts(); // Endless runs first: both share the 20-second limit
      const { fs, db, uid } = await connect();
      for (const [stage, p] of Object.entries(readStagePosts())) {
        try {
          const b = fs.writeBatch(db);
          b.set(fs.doc(db, 'stages', `${stage}_${uid}`), {
            uid,
            name: boardName(p.name),
            stage,
            score: p.score,
            stars: Math.max(1, Math.min(3, p.stars)),
            at: fs.serverTimestamp(),
            v: String(APP_VERSION).slice(0, 12),
          });
          b.set(fs.doc(db, 'players', uid), { last: fs.serverTimestamp() });
          await b.commit();
          done.push(stage);
          const all = readStagePosts();
          if (all[stage]?.score === p.score) delete all[stage];
          writeStagePosts(all);
        } catch {
          const all = readStagePosts();
          if (all[stage]) {
            if (all[stage].tries + 1 >= MAX_TRIES) delete all[stage];
            else all[stage].tries++;
          }
          writeStagePosts(all);
          break; // the rest wait for the next flush
        }
      }
    } catch {
      /* offline: everything stays queued */
    }
    return done;
  })().finally(() => (stageFlushing = null));
  return stageFlushing;
}

/** A stage's top 50. Throws when it can't be reached. */
export async function stageBoard(stage: string): Promise<StageRow[]> {
  const { fs, db, uid } = await connect();
  const snap = await fs.getDocs(fs.query(fs.collection(db, 'stages'), fs.where('stage', '==', stage), fs.orderBy('score', 'desc'), fs.limit(BOARD_SIZE)));
  const rows = snap.docs.map((d) => {
    const v = d.data();
    return { name: String(v.name ?? 'Player'), score: Number(v.score) || 0, stars: Number(v.stars) || 1, mine: v.uid === uid, uid: String(v.uid ?? ''), at: msOf(v.at) };
  });
  try {
    stageBoardHook?.(stage, rows);
  } catch {
    /* the board still shows */
  }
  return rows;
}

/** A stage best someone posted (for "what changed since I last looked?"). */
export interface StagePost {
  stage: string;
  uid: string;
  name: string;
  score: number;
  at: number;
}

/**
 * Stage bests posted after `since` (server time, ms), oldest first: up to `pages` × 100.
 * Returns them with this player's id. Throws when it can't be reached.
 */
export async function stagePostsSince(since: number, pages = 3): Promise<{ posts: StagePost[]; me: string }> {
  const { fs, db, uid } = await connect();
  const posts: StagePost[] = [];
  let after = since;
  for (let i = 0; i < pages; i++) {
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'stages'), fs.where('at', '>', fs.Timestamp.fromMillis(after)), fs.orderBy('at', 'asc'), fs.limit(100)));
    for (const d of snap.docs) {
      const v = d.data();
      posts.push({ stage: String(v.stage ?? ''), uid: String(v.uid ?? ''), name: String(v.name ?? 'Player'), score: Number(v.score) || 0, at: msOf(v.at) });
    }
    if (snap.docs.length < 100) break;
    after = posts[posts.length - 1].at;
  }
  return { posts, me: uid };
}

/** This device's anonymous player id (connecting if needed). */
export const myUid = async (): Promise<string> => (await connect()).uid;
