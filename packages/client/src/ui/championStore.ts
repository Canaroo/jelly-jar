import { DUET, JOURNEY, MIRROR, RAINBOW } from '@jelly/core';
import { duetStars, journeyStars, loadJourney, mirrorStars, rainbowStars, type JourneyProgress } from './profile';

/**
 * The Journey Champion title on this device (3.24+, see champion.ts): kept apart from the party's DOM code so it
 * can be tested on its own.
 */

const KEY = 'jellyjar.champion';

/**
 * The titles, lowest first: Journey Champion (10-5 cleared), Golden Champion (all 150 Journey stars), and from 3.33
 * Rainbow Ribbon's two: Rainbow Legend (R-5 cleared) and Prismatic Legend (all 15 Rainbow stars).
 */
export type ChampKind = 'champ' | 'gold' | 'legend' | 'prism' | 'mirror' | 'monarch' | 'duo' | 'harmony';
export const RAINBOW_KINDS: readonly ChampKind[] = ['legend', 'prism'];
export const isRainbowKind = (k: ChampKind | null | undefined): boolean => k === 'legend' || k === 'prism';
/** Mirror Manor's two (4.0+): Mirror Master (M10-5 cleared) and Mirror Monarch (all 150 Mirror stars). */
export const isMirrorKind = (k: ChampKind | null | undefined): boolean => k === 'mirror' || k === 'monarch';
/** Duet Hall's two (4.3+): Dynamic Duo (the Grand Trio cleared) and Perfect Harmony (all 33 Duet stars). */
export const isDuetKind = (k: ChampKind | null | undefined): boolean => k === 'duo' || k === 'harmony';
/** Rainbow Legend earned, whatever title is worn now (the rainbow jar rim stays a choice once Mirror titles outrank it). */
export const rainbowEarned = (c = loadChampion()): boolean => !!c?.legendAt;

export interface Champion {
  /** When the Journey was first finished (ms). */
  at: number;
  /** When every stage first had 3 stars (ms). */
  goldAt?: number;
  /** When Rainbow Ribbon's last stage was first cleared, and when all its stars were first had (ms). */
  legendAt?: number;
  prismAt?: number;
  /** When Mirror Manor's last stage was first cleared, and when all its stars were first had (ms, 4.0+). */
  mirrorAt?: number;
  monarchAt?: number;
  /** When Duet Hall's finale was first cleared, and when all its stars were first had (ms, 4.3+). */
  duoAt?: number;
  harmonyAt?: number;
  /** Best totals seen since: stars and the sum of the stage bests. */
  stars: number;
  score: number;
  /** A party not shown yet (it waits for the map if the result card was skipped). */
  pending?: ChampKind;
}

export const journeyFinished = (p: JourneyProgress): boolean => !!p[JOURNEY[JOURNEY.length - 1].id];
export const journeyPerfect = (p: JourneyProgress): boolean => JOURNEY.every((s) => (p[s.id]?.stars ?? 0) >= 3);
export const journeyScore = (p: JourneyProgress): number => JOURNEY.reduce((n, s) => n + (p[s.id]?.score ?? 0), 0);
export const rainbowFinished = (p: JourneyProgress): boolean => !!p[RAINBOW[RAINBOW.length - 1].id];
export const rainbowPerfect = (p: JourneyProgress): boolean => rainbowStars(p) >= RAINBOW.length * 3;
export const rainbowScore = (p: JourneyProgress): number => RAINBOW.reduce((n, s) => n + (p[s.id]?.score ?? 0), 0);
export const mirrorFinished = (p: JourneyProgress): boolean => !!p[MIRROR[MIRROR.length - 1].id];
export const mirrorPerfect = (p: JourneyProgress): boolean => mirrorStars(p) >= MIRROR.length * 3;
export const mirrorScore = (p: JourneyProgress): number => MIRROR.reduce((n, s) => n + (p[s.id]?.score ?? 0), 0);
export const duetFinished = (p: JourneyProgress): boolean => !!p[DUET[DUET.length - 1].id];
export const duetPerfect = (p: JourneyProgress): boolean => duetStars(p) >= DUET.length * 3;
export const duetScore = (p: JourneyProgress): number => DUET.reduce((n, s) => n + (p[s.id]?.score ?? 0), 0);
const KINDS: readonly ChampKind[] = ['champ', 'gold', 'legend', 'prism', 'mirror', 'monarch', 'duo', 'harmony'];
const isKind = (v: unknown): v is ChampKind => KINDS.includes(v as ChampKind);

export function loadChampion(): Champion | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!v || typeof v.at !== 'number') return null;
    return {
      at: v.at,
      goldAt: typeof v.goldAt === 'number' ? v.goldAt : undefined,
      legendAt: typeof v.legendAt === 'number' ? v.legendAt : undefined,
      prismAt: typeof v.prismAt === 'number' ? v.prismAt : undefined,
      mirrorAt: typeof v.mirrorAt === 'number' ? v.mirrorAt : undefined,
      monarchAt: typeof v.monarchAt === 'number' ? v.monarchAt : undefined,
      duoAt: typeof v.duoAt === 'number' ? v.duoAt : undefined,
      harmonyAt: typeof v.harmonyAt === 'number' ? v.harmonyAt : undefined,
      stars: Number(v.stars) || 0,
      score: Number(v.score) || 0,
      pending: isKind(v.pending) ? v.pending : undefined,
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
export const championKind = (c = loadChampion()): ChampKind | null =>
  c ? (c.harmonyAt ? 'harmony' : c.duoAt ? 'duo' : c.monarchAt ? 'monarch' : c.mirrorAt ? 'mirror' : c.prismAt ? 'prism' : c.legendAt ? 'legend' : c.goldAt ? 'gold' : 'champ') : null;

/** When a title was earned (ms). */
export const earnedAt = (c: Champion, kind: ChampKind): number => ({ champ: c.at, gold: c.goldAt, legend: c.legendAt, prism: c.prismAt, mirror: c.mirrorAt, monarch: c.monarchAt, duo: c.duoAt, harmony: c.harmonyAt })[kind] ?? c.at;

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
  let { goldAt, legendAt, prismAt, mirrorAt, monarchAt, duoAt, harmonyAt, pending } = c;
  if (!goldAt && journeyFinished(p) && journeyPerfect(p)) {
    goldAt = now;
    pending = 'gold';
  }
  // Rainbow Ribbon (3.33+): its last stage cleared, then all its stars (one clear can earn both: the higher party shows)
  if (!legendAt && rainbowFinished(p)) {
    legendAt = now;
    pending = 'legend';
  }
  if (legendAt && !prismAt && rainbowPerfect(p)) {
    prismAt = now;
    pending = 'prism';
  }
  // Mirror Manor (4.0+): its last stage cleared, then all its stars
  if (!mirrorAt && mirrorFinished(p)) {
    mirrorAt = now;
    pending = 'mirror';
  }
  if (mirrorAt && !monarchAt && mirrorPerfect(p)) {
    monarchAt = now;
    pending = 'monarch';
  }
  // Duet Hall (4.3+): the Grand Trio cleared, then all its stars
  if (!duoAt && duetFinished(p)) {
    duoAt = now;
    pending = 'duo';
  }
  if (duoAt && !harmonyAt && duetPerfect(p)) {
    harmonyAt = now;
    pending = 'harmony';
  }
  saveChampion({ ...c, goldAt, legendAt, prismAt, mirrorAt, monarchAt, duoAt, harmonyAt, stars: Math.max(c.stars, stars), score: Math.max(c.score, score), pending });
  return pending ?? null;
}

export const pendingChampion = (): ChampKind | null => loadChampion()?.pending ?? null;

export function clearPending(): void {
  const c = loadChampion();
  if (c?.pending) saveChampion({ ...c, pending: undefined });
}

