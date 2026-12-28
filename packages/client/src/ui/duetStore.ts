import type { Color, Gift } from '@jelly/core';

/**
 * Duet Hall's saved jars (4.3+), on this device: for each Duet, the jars cleared so far in the go you're on (`takes`)
 * and the ones that made your best total (`best`). A jar is always kept with the gifts it was played with, so a
 * better first jar means playing the ones after it again. No DOM here, so it can be tested.
 */

export interface Take {
  score: number;
  gifts: Gift[];
  drops: number;
  /** The jar after each Drop (encodeBoard strings), for the little replay beside the next jar. */
  film: string[];
}
export interface DuetSave {
  takes: Take[];
  best: Take[];
}

const keyOf = (id: string) => `jellyjar.duet.${id}`;

const isGift = (g: unknown): g is Gift => {
  const v = g as Gift;
  return !!v && Number.isInteger(v.drop) && [0, 1, 2].includes(v.color) && Number.isInteger(v.x) && v.x >= 0 && v.x < 8;
};
function readTakes(v: unknown, max: number): Take[] {
  if (!Array.isArray(v)) return [];
  const out: Take[] = [];
  for (const t of v.slice(0, max)) {
    if (!t || typeof t.score !== 'number') break; // the jars after a broken one lean on it
    out.push({ score: t.score, drops: Number(t.drops) || 0, gifts: Array.isArray(t.gifts) ? t.gifts.filter(isGift) : [], film: Array.isArray(t.film) ? t.film.map(String) : [] });
  }
  return out;
}

export function loadDuet(id: string, jars: number): DuetSave {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(id)) ?? '{}');
    return { takes: readTakes(v?.takes, jars), best: readTakes(v?.best, jars) };
  } catch {
    return { takes: [], best: [] };
  }
}

function save(id: string, d: DuetSave): void {
  try {
    localStorage.setItem(keyOf(id), JSON.stringify(d));
  } catch {
    // no room: the replays are only for show, so save the jars without them
    try {
      const bare = (ts: Take[]) => ts.map((t) => ({ ...t, film: [] }));
      localStorage.setItem(keyOf(id), JSON.stringify({ takes: bare(d.takes), best: bare(d.best) }));
    } catch {
      /* storage blocked */
    }
  }
}

export const takesTotal = (ts: readonly Take[]): number => ts.reduce((n, t) => n + t.score, 0);
/** Every gift on its way to the jar after `ts`. */
export const giftsFrom = (ts: readonly Take[]): Gift[] => ts.flatMap((t) => t.gifts);

/** Jar `jar` was cleared after `before`: it joins them, and any jar after it (played with other gifts) is dropped. */
export function noteTake(id: string, jars: number, before: readonly Take[], take: Take): DuetSave {
  const d = loadDuet(id, jars);
  d.takes = [...before, take];
  if (d.takes.length === jars && (d.best.length < jars || takesTotal(d.takes) > takesTotal(d.best))) d.best = d.takes;
  save(id, d);
  return d;
}

/** Go back to the first `n` jars of your best total. */
export function useBest(id: string, jars: number, n: number): DuetSave {
  const d = loadDuet(id, jars);
  if (d.best.length >= n) {
    d.takes = d.best.slice(0, n);
    save(id, d);
  }
  return d;
}

/** The best total's first `n` jars are there and aren't the ones you're on. */
export function bestDiffers(d: DuetSave, n: number): boolean {
  if (d.best.length < n) return false;
  const sig = (ts: Take[]) => JSON.stringify(ts.slice(0, n).map((t) => [t.score, t.drops, t.gifts]));
  return sig(d.best) !== sig(d.takes);
}

/** The jar to play next: the first not cleared yet, or the last one again. */
export const nextJar = (d: DuetSave, jars: number): number => Math.min(d.takes.length, jars - 1);

export const COLOR_NAME: Record<Color, string> = { 0: 'Red', 1: 'Blue', 2: 'Yellow' };
