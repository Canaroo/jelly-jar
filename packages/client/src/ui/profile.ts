import { TOON_KINDS, type GameSnapshot, type SpeedSetting, type ToonKind } from '@jelly/core';
import { webBase } from '../net/net';
import { readStoredName, writeStoredName } from './nameStore';

/**
 * Everything kept on this device (localStorage): the player's name, the saved run, and the local score board.
 * Nothing here is sent anywhere; sharing a score is always the player's own action.
 */

const RUN_KEY = 'jellyjar.run';
const SCORES_KEY = 'jellyjar.scores';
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
  /** Sugar Shake (1.51+): earned and not used yet, and whether this run has used it. */
  shakeHeld?: boolean;
  shakeUsed?: boolean;
  /** Toon Blobs still to meet, in order (refilled shuffled), and the last one met. */
  toonBag?: ToonKind[];
  toonLast?: ToonKind;
  /** Toon Blobs already met this run (each wears a name tag the first time it shows up). */
  toonsMet?: ToonKind[];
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

function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage blocked or full */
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
  return {
    level: r.level,
    speed: r.speed as SpeedSetting,
    banked: typeof r.banked === 'number' ? r.banked : 0,
    rush: typeof r.rush === 'number' ? Math.max(0, Math.min(1, r.rush)) : 0,
    rushCooldown: typeof r.rushCooldown === 'number' ? Math.max(0, Math.min(99, Math.round(r.rushCooldown))) : 0,
    toonBag: Array.isArray(r.toonBag) ? r.toonBag.filter((k): k is ToonKind => TOON_KINDS.includes(k as ToonKind)) : undefined,
    toonLast: TOON_KINDS.includes(r.toonLast as ToonKind) ? r.toonLast : undefined,
    toonsMet: Array.isArray(r.toonsMet) ? r.toonsMet.filter((k): k is ToonKind => TOON_KINDS.includes(k as ToonKind)) : undefined,
    game: r.game && typeof r.game === 'object' && (r.game as GameSnapshot).fields?.level === r.level ? r.game : undefined,
  };
}

export function saveRun(run: RunSave | null): void {
  write(RUN_KEY, run);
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

const SPEED_LABEL: Record<SpeedSetting, string> = { low: 'Low', med: 'Med', hi: 'Hi' };

export function shareText(e: ScoreEntry): string {
  return `${displayName(e.name)} scored ${e.score.toLocaleString()} in Jelly Jar, reaching Level ${e.level + 1} on ${SPEED_LABEL[e.speed]} speed. Can you beat it?`;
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
