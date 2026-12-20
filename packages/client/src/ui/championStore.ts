import { JOURNEY } from '@jelly/core';
import { journeyStars, loadJourney, type JourneyProgress } from './profile';

/**
 * The Journey Champion title on this device (3.24+, see champion.ts): kept apart from the party's DOM code so it
 * can be tested on its own.
 */

const KEY = 'jellyjar.champion';

export type ChampKind = 'champ' | 'gold';

export interface Champion {
  /** When the Journey was first finished (ms). */
  at: number;
  /** When every stage first had 3 stars (ms). */
  goldAt?: number;
  /** Best totals seen since: stars and the sum of the stage bests. */
  stars: number;
  score: number;
  /** A party not shown yet (it waits for the map if the result card was skipped). */
  pending?: ChampKind;
}

export const journeyFinished = (p: JourneyProgress): boolean => !!p[JOURNEY[JOURNEY.length - 1].id];
export const journeyPerfect = (p: JourneyProgress): boolean => JOURNEY.every((s) => (p[s.id]?.stars ?? 0) >= 3);
export const journeyScore = (p: JourneyProgress): number => JOURNEY.reduce((n, s) => n + (p[s.id]?.score ?? 0), 0);

export function loadChampion(): Champion | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!v || typeof v.at !== 'number') return null;
    return {
      at: v.at,
      goldAt: typeof v.goldAt === 'number' ? v.goldAt : undefined,
      stars: Number(v.stars) || 0,
      score: Number(v.score) || 0,
      pending: v.pending === 'champ' || v.pending === 'gold' ? v.pending : undefined,
    };
  } catch {
    return null;
  }
}

function saveChampion(c: Champion): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* storage blocked */
  }
}

/** The badge you wear: null until you've finished the Journey. */
export const championKind = (c = loadChampion()): ChampKind | null => (c ? (c.goldAt ? 'gold' : 'champ') : null);

/**
 * After a Journey clear (and when the map opens, which also catches players who finished before 3.24): records a
 * newly earned title and returns the party that's due, if any (kept as pending until it's shown).
 */
export function checkChampion(p = loadJourney(), now = Date.now()): ChampKind | null {
  const c = loadChampion();
  const stars = journeyStars(p);
  const score = journeyScore(p);
  if (!c) {
    if (!journeyFinished(p)) return null;
    const kind: ChampKind = journeyPerfect(p) ? 'gold' : 'champ';
    saveChampion({ at: now, goldAt: kind === 'gold' ? now : undefined, stars, score, pending: kind });
    return kind;
  }
  let { goldAt, pending } = c;
  if (!goldAt && journeyFinished(p) && journeyPerfect(p)) {
    goldAt = now;
    pending = 'gold';
  }
  saveChampion({ ...c, goldAt, stars: Math.max(c.stars, stars), score: Math.max(c.score, score), pending });
  return pending ?? null;
}

export const pendingChampion = (): ChampKind | null => loadChampion()?.pending ?? null;

export function clearPending(): void {
  const c = loadChampion();
  if (c?.pending) saveChampion({ ...c, pending: undefined });
}

