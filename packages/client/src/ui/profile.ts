import { ALL_STAGES, JOURNEY, JOURNEY_STAGES_PER_WORLD, JOURNEY_WORLDS, MIRROR, MIRROR_FIRST, RAINBOW, TOON_KINDS, mirrorRevealed, rainbowOpen, starsFor, worldGate, type GameSnapshot, type SpeedSetting, type ToonKind, DUET, DUET_FIRST, duetRevealed, KITCHEN, KITCHEN_FIRST, KITCHEN_PER_WORLD } from '@jelly/core';
import { PREVIEW } from '../preview';
import { webBase } from '../net/net';
import { readStoredName, writeStoredName } from './nameStore';

/**
 * Everything kept on this device (localStorage): the player's name, the saved run, and the local score board.
 * Nothing here is sent anywhere; sharing a score is always the player's own action.
 */

const RUN_KEY = 'jellyjar.run';
/** Season 2 (2.0+): scoring was rescaled to a tenth, so this device's score list starts fresh (season 1's is kept). */
export const SEASON = 2;
const SCORES_KEY = 'jellyjar.scores2';
const OLD_SCORES_KEY = 'jellyjar.scores';
const REACHED_KEY = 'jellyjar.reached';
/** Endless checkpoints: a run can start at the first level of any lap you've reached (Level 11, 21, …). */
export const LAP = 10;
const MAX_SCORES = 10;
export const NAME_MAX = 16;

/** A run: levels played in a row. Its score is the cleared levels' scores (banked) plus the level in play. */
export interface RunSave {
  level: number;
  speed: SpeedSetting;
  banked: number;
  /** Sugar Rush meter carried between levels, 0→1. */
  rush?: number;
  /** Drops left in the Sugar Rush recharge (1.45+). */
  rushCooldown?: number;
  /** Level the run started at (an Endless checkpoint), 0-based. */
  start?: number;
  /** Scoring season the banked points are in (missing: season 1, before 2.0). */
  season?: number;
  /** Sugar Shake (2.0+): earned and not used yet, and whether this run has used it. */
  shakeHeld?: boolean;
  shakeUsed?: boolean;
  /** Toon Blobs still to meet, in order (refilled shuffled), and the last one met. */
  toonBag?: ToonKind[];
  toonLast?: ToonKind;
  /** Toon Blobs already met this run (each wears a name tag the first time it shows up). */
  toonsMet?: ToonKind[];
  /** 3.27+: the blobs this run has watched go off (a repeat plays its short show). */
  toonsFired?: ToonKind[];
  /**
   * The level in progress, frozen exactly (Save & exit, or the app going to the background).
   * Continue picks up from it once, then it's gone: a save can't be reloaded to undo a mistake.
   */
  game?: GameSnapshot;
}

export interface ScoreEntry {
  name: string;
  score: number;
  /** Level reached, 0-based. */
  level: number;
  /** Level the run started at, 0-based (a checkpoint; 0 or missing: Level 1). */
  start?: number;
  speed: SpeedSetting;
  date: number;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** False if the browser wouldn't take it (storage blocked or full). */
function write(key: string, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage blocked or full
  }
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

export function loadName(): string {
  return cleanName(readStoredName());
}

export function saveName(name: string): void {
  writeStoredName(cleanName(name));
}

export const displayName = (name: string) => cleanName(name) || 'Player';

export function loadRun(): RunSave | null {
  const r = read<Partial<RunSave> | null>(RUN_KEY, null);
  if (!r || typeof r.level !== 'number' || !['low', 'med', 'hi'].includes(r.speed as string)) return null;
  // a run saved before the rescale (2.0) carries on in the new scale: its points so far are a tenth of what they were
  const old = r.season !== SEASON;
  const rescale = (n: number) => (old ? Math.round(n / 10) : n);
  let game = r.game && typeof r.game === 'object' && (r.game as GameSnapshot).fields?.level === r.level ? r.game : undefined;
  if (game && old && typeof game.fields.score === 'number') game = { ...game, fields: { ...game.fields, score: rescale(game.fields.score as number) } };
  return {
    level: r.level,
    speed: r.speed as SpeedSetting,
    banked: typeof r.banked === 'number' ? rescale(r.banked) : 0,
    start: typeof r.start === 'number' ? Math.max(0, Math.min(r.level, Math.round(r.start))) : 0,
    season: SEASON,
    shakeHeld: !!r.shakeHeld,
    shakeUsed: !!r.shakeUsed,
    rush: typeof r.rush === 'number' ? Math.max(0, Math.min(1, r.rush)) : 0,
    rushCooldown: typeof r.rushCooldown === 'number' ? Math.max(0, Math.min(99, Math.round(r.rushCooldown))) : 0,
    toonBag: Array.isArray(r.toonBag) ? r.toonBag.filter((k): k is ToonKind => TOON_KINDS.includes(k as ToonKind)) : undefined,
    toonLast: TOON_KINDS.includes(r.toonLast as ToonKind) ? r.toonLast : undefined,
    toonsMet: Array.isArray(r.toonsMet) ? r.toonsMet.filter((k): k is ToonKind => TOON_KINDS.includes(k as ToonKind)) : undefined,
    game,
  };
}

/** False if the run couldn't be stored (3.30+: so "Save & exit" never says it saved when it didn't). */
export function saveRun(run: RunSave | null): boolean {
  return write(RUN_KEY, run);
}

const KEEP_ASKED = 'jellyjar.keepAsked';
/**
 * Ask the browser once (3.30+) to keep the game's data even when the phone is short of space, or the site hasn't
 * been visited for a while (Safari clears a site's storage after 7 days unused unless it's on the Home Screen).
 * Scores, Journey stars and the Champion badge live there. Asked on a result card, after a first finished run, so
 * a browser that shows a question for it (Firefox on a computer) never does so mid-game.
 */
export function askToKeepData(): void {
  try {
    if (localStorage.getItem(KEEP_ASKED)) return;
    localStorage.setItem(KEEP_ASKED, '1');
  } catch {
    return;
  }
  const s = navigator.storage;
  if (!s?.persist || !s.persisted) return;
  void s
    .persisted()
    .then((yes) => (yes ? true : s.persist()))
    .catch(() => {});
}

export function loadScores(): ScoreEntry[] {
  const s = read<unknown>(SCORES_KEY, []);
  return Array.isArray(s) ? (s as ScoreEntry[]).filter((e) => typeof e?.score === 'number') : [];
}

/** Adds a finished run to the board. Returns its rank (1-based), or 0 if it didn't make the top 10. */
export function addScore(entry: ScoreEntry): number {
  if (entry.score <= 0) return 0;
  const all = [...loadScores(), entry].sort((a, b) => b.score - a.score || a.date - b.date);
  const top = all.slice(0, MAX_SCORES);
  write(SCORES_KEY, top);
  return top.indexOf(entry) + 1;
}

/** Re-labels a score already on the board (the player typed their name after the run). */
export function renameScore(date: number, name: string): void {
  write(
    SCORES_KEY,
    loadScores().map((e) => (e.date === date ? { ...e, name: cleanName(name) } : e)),
  );
}

export const bestScore = () => loadScores()[0]?.score ?? 0;

/** The highest Endless level this device has reached, 0-based (season 1's scores count too). */
export function loadReached(): number {
  const old = read<unknown>(OLD_SCORES_KEY, []);
  const levels = [read<number>(REACHED_KEY, 0), ...[...loadScores(), ...(Array.isArray(old) ? (old as ScoreEntry[]) : [])].map((e) => e?.level)];
  return Math.max(0, ...levels.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)));
}

/** An Endless level was reached: remember it, for the checkpoints. */
export function noteReached(level: number): void {
  if (level > read<number>(REACHED_KEY, 0)) write(REACHED_KEY, level);
}

/** The checkpoints a run can start from: Level 1, then the first level of every lap reached (0-based). */
export function checkpoints(): number[] {
  const out = [0];
  for (let l = LAP; l <= Math.min(loadReached(), 98); l += LAP) out.push(l);
  return out;
}

const SPEED_LABEL: Record<SpeedSetting, string> = { low: 'Slow', med: 'Medium', hi: 'Fast' };

export function shareText(e: ScoreEntry): string {
  const from = e.start ? ` (from Level ${e.start + 1})` : '';
  return `${displayName(e.name)} scored ${e.score.toLocaleString()} in Jelly Jar Endless, reaching Level ${e.level + 1}${from} on ${SPEED_LABEL[e.speed]} speed. Can you beat it?`;
}

/** Share with the phone's share sheet, or copy to the clipboard where there isn't one. */
export async function shareScore(e: ScoreEntry): Promise<'shared' | 'copied' | 'failed'> {
  const url = webBase();
  const text = shareText(e);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Jelly Jar', text, url });
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

// ------------------------------------------------------------------------------------------------ Journey

const JOURNEY_KEY = 'jellyjar.journey';

/** Your best on a Journey stage (only cleared stages are kept). */
export interface StageBest {
  score: number;
  stars: number;
}

export type JourneyProgress = Record<string, StageBest>;

export function loadJourney(): JourneyProgress {
  try {
    const v = JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? recheckStars(v) : {};
  } catch {
    return {};
  }
}

const STAGE_BY_ID = new Map(ALL_STAGES.map((s) => [s.id, s]));
/**
 * Stars are saved when they're earned. When a stage's targets come down (3.36: 15 stages were set too high),
 * a saved best that already beats a target earns its stars here, so nobody has to replay for them. Only ever adds
 * stars; saved back when anything changed.
 */
function recheckStars(p: JourneyProgress): JourneyProgress {
  let changed = false;
  for (const [id, b] of Object.entries(p)) {
    const st = STAGE_BY_ID.get(id);
    if (!st || !b || typeof b.score !== 'number') continue;
    const due = starsFor(st, true, b.score);
    if (due > (b.stars || 0)) {
      p[id] = { ...b, stars: due };
      changed = true;
    }
  }
  if (changed) {
    try {
      localStorage.setItem(JOURNEY_KEY, JSON.stringify(p));
    } catch {
      /* storage blocked: re-checked again next time */
    }
  }
  return p;
}

/**
 * A cleared stage: keeps the best score and the most stars (a lower score never takes stars away).
 * Says what's new, for the result card.
 */
export function noteStage(id: string, score: number, stars: number): { newBest: boolean; firstClear: boolean; oldStars: number } {
  const all = loadJourney();
  const old = all[id];
  all[id] = { score: Math.max(old?.score ?? 0, score), stars: Math.max(old?.stars ?? 0, stars) };
  try {
    localStorage.setItem(JOURNEY_KEY, JSON.stringify(all));
  } catch {
    /* storage blocked */
  }
  return { newBest: score > (old?.score ?? 0), firstClear: !old, oldStars: old?.stars ?? 0 };
}

/**
 * Journey stars (out of 150): Rainbow Ribbon's stages ("R-1".."R-5") count on their own, in rainbowStars, and
 * Mirror Manor's ("M1-1".."M10-5", 4.0+) in mirrorStars.
 */
export const journeyStars = (p: JourneyProgress): number => Object.entries(p).reduce((n, [k, b]) => (isSecretKey(k) ? n : n + (b.stars || 0)), 0);
export const rainbowStars = (p: JourneyProgress): number => RAINBOW.reduce((n, s) => n + (p[s.id]?.stars || 0), 0);
export const mirrorStars = (p: JourneyProgress): number => MIRROR.reduce((n, s) => n + (p[s.id]?.stars || 0), 0);
/** Duet Hall's stars (4.3+), out of 33. */
export const duetStars = (p: JourneyProgress): number => DUET.reduce((n, s) => n + (p[s.id]?.stars || 0), 0);
/** The Candy Kitchen Journey's stars (4.4+), out of 150. */
export const kitchenStars = (p: JourneyProgress): number => KITCHEN.reduce((n, s) => n + (p[s.id]?.stars || 0), 0);
/** Every key that isn't one of the Journey's own 50 stages. */
const isSecretKey = (k: string) => k.startsWith('R-') || k.startsWith('M') || k.startsWith('D-') || k.startsWith('K');

/** A Candy Kitchen world opens the way a Journey world does, on Kitchen stars. The first is open to everyone. */
export function kitchenWorldOpen(world: number, p: JourneyProgress): boolean {
  if (world <= 0 || PREVIEW) return true;
  return !!p[KITCHEN[world * KITCHEN_PER_WORLD - 1].id] && kitchenStars(p) >= worldGate(world);
}

/** Duet Hall is there to see: M10-5 has been cleared (4.3+). */
export const duetShown = (p: JourneyProgress): boolean => duetRevealed((id) => !!p[id]);

/** Mirror Manor is on the map: R-5 has been cleared (Rainbow Legend, 4.0+). */
export const mirrorShown = (p: JourneyProgress): boolean => mirrorRevealed((id) => !!p[id]);

/** A Mirror Manor world opens the way a Journey world does, on Mirror stars and the Mirror world before it cleared. */
export function mirrorWorldOpen(world: number, p: JourneyProgress): boolean {
  if (!mirrorShown(p)) return false;
  if (world <= 0) return true;
  return !!p[MIRROR[world * JOURNEY_STAGES_PER_WORLD - 1].id] && mirrorStars(p) >= worldGate(world);
}

/**
 * Worlds that were open before 3.24 (five stages a world, so bigger star gates): worked out once, the first time
 * this version reads the progress, so a world nobody had to earn again stays open. Under the old rules a world
 * opened with round(world × 3 × 1.6) stars and the world before it cleared (its last stage kept its key, "w-3").
 */
const OPEN_KEY = 'jellyjar.journey.open3';

function keptOpen(p: JourneyProgress): number[] {
  try {
    const v = localStorage.getItem(OPEN_KEY);
    if (v) return JSON.parse(v) as number[];
    const stars = journeyStars(p);
    const open: number[] = [];
    for (let w = 1; w < JOURNEY_WORLDS; w++) if (p[`${w}-3`] && stars >= Math.round(w * 3 * 1.6)) open.push(w);
    localStorage.setItem(OPEN_KEY, JSON.stringify(open));
    return open;
  } catch {
    return [];
  }
}

/** A world opens with enough stars and once the world before it is cleared (or it was open before 3.24). */
export function worldOpen(world: number, p: JourneyProgress): boolean {
  if (world <= 0) return true;
  const prevLast = JOURNEY[world * JOURNEY_STAGES_PER_WORLD - 1];
  return (!!p[prevLast.id] && journeyStars(p) >= worldGate(world)) || keptOpen(p).includes(world);
}

/**
 * A stage can be played once its world is open and the stage before it is cleared. A stage you've cleared stays
 * open too: since 3.24 a new stage can sit before one you cleared in the three-a-world Journey.
 */
export function stageOpen(index: number, p: JourneyProgress): boolean {
  if (index >= KITCHEN_FIRST) {
    // the Candy Kitchen (4.4+): its own worlds, opened on its own stars
    const k = index - KITCHEN_FIRST;
    const s = KITCHEN[k];
    if (!s || !kitchenWorldOpen(s.world, p)) return false;
    return s.stage === 0 || !!p[s.id] || !!p[KITCHEN[k - 1].id];
  }
  if (index >= DUET_FIRST) {
    // Duet Hall (4.3+): one after the other, no star gates
    const k = index - DUET_FIRST;
    return !!DUET[k] && duetShown(p) && (k === 0 || !!p[DUET[k].id] || !!p[DUET[k - 1].id]);
  }
  if (index >= MIRROR_FIRST) {
    // Mirror Manor (4.0+): its own worlds, opened on its own stars
    const k = index - MIRROR_FIRST;
    const m = MIRROR[k];
    if (!m || !mirrorWorldOpen(m.world, p)) return false;
    return k === 0 || !!p[m.id] || !!p[MIRROR[k - 1].id];
  }
  if (index >= JOURNEY.length) {
    // Rainbow Ribbon: its star gates (a stage once cleared stays open)
    const r = RAINBOW[index - JOURNEY.length];
    return !!r && (!!p[r.id] || rainbowOpen(r.stage, journeyStars(p), (id) => !!p[id]));
  }
  const s = JOURNEY[index];
  if (!s || !worldOpen(s.world, p)) return false;
  return index === 0 || !!p[s.id] || !!p[JOURNEY[index - 1].id];
}

/**
 * Where Play goes: the first open stage not cleared yet past the furthest one you've cleared (so a player from before
 * 3.24 carries on where they were, with the new stages behind them open to fill in); else the first open one not
 * cleared; else the first one short of 3 stars; else the last.
 */
export function nextStage(p: JourneyProgress): number {
  const open = JOURNEY.filter((s) => stageOpen(s.index, p));
  const furthest = Math.max(-1, ...JOURNEY.filter((s) => p[s.id]).map((s) => s.index));
  // Rainbow Ribbon (3.33+): once the Journey is all cleared, an open Rainbow stage not cleared yet comes next
  const rainbow = RAINBOW.find((s) => !p[s.id] && stageOpen(s.index, p));
  return (open.find((s) => !p[s.id] && s.index > furthest) ?? open.find((s) => !p[s.id]) ?? rainbow ?? open.find((s) => (p[s.id]?.stars ?? 0) < 3) ?? open[open.length - 1] ?? JOURNEY[0]).index;
}

/** Where Play goes in the Candy Kitchen (4.4+): the first open stage not cleared, else the first short of 3 stars, else the last open. */
export function nextKitchen(p: JourneyProgress): number {
  const open = KITCHEN.filter((s) => stageOpen(s.index, p));
  return (open.find((s) => !p[s.id]) ?? open.find((s) => (p[s.id]?.stars ?? 0) < 3) ?? open[open.length - 1] ?? KITCHEN[0]).index;
}

/** Where Play goes in Duet Hall (4.3+): the first open Duet not cleared, else the first short of 3 stars, else the last. */
export function nextDuet(p: JourneyProgress): number {
  const open = DUET.filter((s) => stageOpen(s.index, p));
  return (open.find((s) => !p[s.id]) ?? open.find((s) => (p[s.id]?.stars ?? 0) < 3) ?? open[open.length - 1] ?? DUET[0]).index;
}

/** Where Play goes in Mirror Manor (4.0+): the first open Mirror stage not cleared, else the first short of 3 stars, else the last open. */
export function nextMirror(p: JourneyProgress): number {
  const open = MIRROR.filter((s) => stageOpen(s.index, p));
  return (open.find((s) => !p[s.id]) ?? open.find((s) => (p[s.id]?.stars ?? 0) < 3) ?? open[open.length - 1] ?? MIRROR[0]).index;
}
