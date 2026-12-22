import { ALL_STAGES, type SpeedSetting } from '@jelly/core';
import { SEASON } from '../ui/profile';
import { leaderboardOn, onStageBoard, onWorldBoard, runPostsSince, stageBoard, stagePostsSince, topScores, weekOf, type Period } from './leaderboard';
import { applyDiff, diffBoard, type BeatenAlert, type Store } from './beatenDiff';

export type { BeatenAlert } from './beatenDiff';

/**
 * "While you were away" (2.7+): spots when someone passes your best on a Journey stage's world board.
 *
 * Each stage you're on the board for keeps a small snapshot on this device: your score there and who was above
 * you. Whenever a board is read (the map's stage sheet, a result card, or the check when the game opens), the
 * snapshot is compared with it: anyone above you now who wasn't before has passed you, and that's an alert. The
 * check itself asks Firestore one thing, "which stage bests were posted since I last looked?", and only reads the
 * boards of stages you've played that had activity. Nothing new on the server; see docs/design/beaten-alerts.md.
 *
 * An alert lasts until you're back where you were (same rank or better); then it's "yanked" (the map pulls the
 * skull flag out once) and, if it was your own new best that did it, the result card cheers a revenge.
 *
 * Endless (2.8+) works the same way on the weekly and all-time boards of each speed (keys "e:med:all",
 * "e:med:w2950"), with two differences: only a pass that pushes you down from the top 10 counts (busy boards would
 * otherwise nag), and the check asks "which runs were posted since I last looked?" of the scores collection. A
 * week's alerts go when the week does (the boards reset on Monday).
 */

const KEY = 'jellyjar.beaten';
/** Don't check more often than this (the game opening, coming back to the app). */
const CHECK_EVERY_MS = 10 * 60 * 1000;

/** Endless: only passes that push you down from this place or better start an alert. */
export const ENDLESS_TOP = 10;

type EndlessStore = Store & { sinceE: number | null };
const empty = (): EndlessStore => ({ since: null, checked: 0, snaps: {}, alerts: {}, yanked: [], revenge: {}, sinceE: null });

// ------------------------------------------------------------------------------------------------ Endless keys

export const endlessKey = (speed: SpeedSetting, period: Period, week = weekOf(Date.now())): string => (period === 'all' ? `e:${speed}:all` : `e:${speed}:w${week}`);

/** "e:med:w2950" → its speed and board (null: a Journey stage). */
export function endlessBoard(key: string): { speed: SpeedSetting; period: Period; week: number } | null {
  const m = /^e:(low|med|hi):(?:(all)|w(\d+))$/.exec(key);
  return m ? { speed: m[1] as SpeedSetting, period: m[2] ? 'all' : 'week', week: Number(m[3] ?? 0) } : null;
}

/** A past week's board (reset since): its snapshot and alert are dropped. */
const stale = (key: string): boolean => {
  const b = endlessBoard(key);
  return !!b && b.period === 'week' && b.week !== weekOf(Date.now());
};

function load(): EndlessStore {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    const s: EndlessStore = v && typeof v === 'object' ? { ...empty(), ...v } : empty();
    for (const m of [s.snaps, s.alerts, s.revenge]) for (const k of Object.keys(m)) if (stale(k)) delete m[k];
    return s;
  } catch {
    return empty();
  }
}

function save(s: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked */
  }
}

// ------------------------------------------------------------------------------------------------ the check

/** Your bests on this device, by stage (the Journey progress). */
let bests: () => Record<string, number> = () => ({});
let me: string | null = null;
let checking: Promise<boolean> | null = null;

/** Every board read updates the snapshots (and so the alerts). */
onStageBoard((stage, rows) => {
  if (!me) {
    const mine = rows.find((r) => r.mine);
    if (mine) me = mine.uid;
  }
  if (!me) return;
  const s = load();
  const d = diffBoard(s.snaps[stage], rows, me, bests()[stage] ?? 0);
  if (!d) return;
  applyDiff(s, stage, d);
  save(s);
});

/** Every Endless board read does the same, top 10 only. */
onWorldBoard((speed, period, rows, uid) => {
  me = uid;
  const key = endlessKey(speed, period);
  const s = load();
  const d = diffBoard(s.snaps[key], rows, uid);
  // not on it: remember that (so it isn't read again just to learn it); being on it later is a fresh start
  if (!d) s.snaps[key] = { my: 0, rank: 999, above: [], off: true };
  else applyDiff(s, key, d, Date.now(), ENDLESS_TOP);
  s.yanked = s.yanked.filter((k) => !endlessBoard(k)); // no map flags for Endless
  save(s);
});

/** The speeds you've played Endless at (set once by the game). */
let endlessSpeeds: () => SpeedSetting[] = () => [];
export function setEndlessSpeeds(fn: () => SpeedSetting[]): void {
  endlessSpeeds = fn;
}

/**
 * The Endless part of a check: runs posted since last time that beat your best on a board where you're in the top
 * 10 (or already have an alert) get that board re-read; a board never looked at gets a quiet first snapshot.
 */
async function checkEndless(): Promise<void> {
  const speeds = endlessSpeeds();
  if (!speeds.length) return;
  const s0 = load();
  let newest = s0.sinceE ?? 0;
  const wk = weekOf(Date.now());
  const boards = new Map<string, [SpeedSetting, Period]>();
  const need = (sp: SpeedSetting, p: Period) => boards.set(endlessKey(sp, p), [sp, p]);
  if (s0.sinceE !== null) {
    const { posts, me: uid } = await runPostsSince(s0.sinceE);
    me = uid;
    for (const p of posts) {
      newest = Math.max(newest, p.at);
      if (p.uid === uid || p.season !== SEASON) continue;
      for (const period of ['all', 'week'] as const) {
        if (period === 'week' && p.week !== wk) continue;
        const k = endlessKey(p.speed, period);
        const sn = s0.snaps[k];
        if (sn && !sn.off && (sn.rank <= ENDLESS_TOP || s0.alerts[k]) && p.score > sn.my) need(p.speed, period);
      }
    }
  }
  for (const sp of speeds) for (const p of ['all', 'week'] as const) if (!s0.snaps[endlessKey(sp, p)]) need(sp, p);
  for (const [sp, p] of boards.values()) {
    const rows = await topScores(sp, p); // the hook above does the diff
    for (const r of rows) newest = Math.max(newest, r.at);
  }
  const s = load();
  s.sinceE = Math.max(newest, s.sinceE ?? 0);
  save(s);
}

/** Where your bests come from (set once by the game). */
export function setBests(fn: () => Record<string, number>): void {
  bests = fn;
}

/**
 * Look for stages where someone passed you since the last check. Resolves true when there's something new to show.
 * Throttled (CHECK_EVERY_MS) unless `force`. Quietly does nothing offline.
 */
export function checkBeaten(force = false): Promise<boolean> {
  if (!leaderboardOn()) return Promise.resolve(false);
  checking ??= (async () => {
    const s0 = load();
    if (!force && Date.now() - s0.checked < CHECK_EVERY_MS) return unseen().length > 0;
    const mineHere = bests();
    const played = Object.keys(mineHere).filter((k) => mineHere[k] > 0 && ALL_STAGES.some((st) => st.id === k));
    try {
      let stages: string[];
      let newest = s0.since ?? 0;
      if (s0.since === null) {
        // first time: snapshot every stage you've played, quietly (passes from before this version don't count)
        stages = played;
      } else {
        const { posts, me: uid } = await stagePostsSince(s0.since);
        me = uid;
        for (const p of posts) newest = Math.max(newest, p.at);
        // only someone else beating your best on a stage you've played matters
        const hit = new Set(posts.filter((p) => p.uid !== uid && (mineHere[p.stage] ?? 0) > 0 && p.score > Math.min(mineHere[p.stage], load().snaps[p.stage]?.my ?? Infinity)).map((p) => p.stage));
        // and stages you've played that have no snapshot yet get one
        for (const k of played) if (!load().snaps[k]) hit.add(k);
        stages = [...hit];
      }
      for (const st of stages) {
        const rows = await stageBoard(st); // the hook above does the diff
        for (const r of rows) newest = Math.max(newest, r.at);
      }
      const s = load();
      if (s0.since === null) {
        // the first snapshots are the baseline: nothing from before counts as "while you were away"
        s.alerts = {};
        s.yanked = [];
        s.revenge = {};
      }
      s.since = Math.max(newest, s.since ?? 0);
      s.checked = Date.now();
      save(s);
    } catch {
      /* offline: try again next time */
    }
    try {
      await checkEndless();
    } catch {
      /* offline: try again next time */
    }
    return unseen().length > 0;
  })().finally(() => (checking = null));
  return checking;
}

// ------------------------------------------------------------------------------------------------ reading it

/** Your world place on a Journey stage, as last read (3.1+: the Scores hub), or null if unknown or off the board. */
export function stageRank(stage: string): number | null {
  const sn = load().snaps[stage];
  return sn && !sn.off && sn.rank > 0 ? sn.rank : null;
}

/** Every stage you've been passed on, newest first. */
export function beatenAlerts(): BeatenAlert[] {
  // a stage that's no longer in the table (renumbered by an update) is dropped, not shown
  return Object.values(load().alerts)
    .filter((a) => ALL_STAGES.some((st) => st.id === a.stage))
    .sort((a, b) => b.at - a.at);
}

/** Every Endless board you've been pushed down on (top 10), newest first. */
export function endlessAlerts(): BeatenAlert[] {
  return Object.values(load().alerts)
    .filter((a) => endlessBoard(a.stage))
    .sort((a, b) => b.at - a.at);
}

/** The alert on one Endless board (this week's, or all time), for the Scores screen. */
export const endlessAlertFor = (speed: SpeedSetting, period: Period): BeatenAlert | null => load().alerts[endlessKey(speed, period)] ?? null;

/** Alerts not shown on the card yet: Journey first, then Endless. */
export const unseen = (): BeatenAlert[] => [...beatenAlerts(), ...endlessAlerts()].filter((a) => !a.seen);

export function markSeen(): void {
  const s = load();
  for (const a of Object.values(s.alerts)) a.seen = true;
  save(s);
}

/** Flags to pull out on the map this time (then they're gone for good). */
export function takeYanked(): string[] {
  const s = load();
  const y = s.yanked.filter((k) => !s.alerts[k]);
  s.yanked = [];
  save(s);
  return y;
}

/** A revenge taken on this stage by the run just posted (read once, by the result card). */
export function takeRevenge(stage: string): { rival: string; crown: boolean } | null {
  const s = load();
  const r = s.revenge[stage] ?? null;
  if (r) {
    delete s.revenge[stage];
    save(s);
  }
  // only a fresh one: a revenge spotted long ago (a name typed later) isn't this run's
  return r && Date.now() - (r.at ?? 0) < 10 * 60 * 1000 ? { rival: r.rival, crown: r.crown } : null;
}

/** Dev: put a pretend alert in (window.__beaten). */
export function devAlert(a: Partial<BeatenAlert> & { stage: string }): void {
  const s = load();
  s.alerts[a.stage] = { rival: 'Dad', rivalScore: 600, more: 0, my: 550, before: 1, after: 2, crown: true, seen: false, at: Date.now(), ...a };
  save(s);
}
