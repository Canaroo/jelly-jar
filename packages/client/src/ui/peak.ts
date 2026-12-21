/**
 * A Journey stage's Peak (3.28+): the best score anyone has posted on its world board, shown on the stage card
 * beside the star targets so a ★★★ player can see how much room is left. A stage has no true maximum (it only
 * ends when the last Jelly pops, and Sugar Rushes have no per-stage limit), so world #1 is the ceiling we show.
 * The last Peak seen for each stage is kept, so the card can show it at once and while offline.
 */

const KEY = "jellyjar.peak";

export interface Peak {
  score: number;
  name: string;
  /** This player holds it. */
  mine: boolean;
}

type Saved = Record<string, { score: number; name: string; mine?: boolean }>;

function loadAll(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** The last Peak seen for stage key `id` (null if none yet). */
export function loadPeak(id: string): Peak | null {
  const p = loadAll()[id];
  return p && Number(p.score) > 0
    ? { score: Number(p.score), name: String(p.name ?? ""), mine: !!p.mine }
    : null;
}

export function savePeak(id: string, p: Peak): void {
  const all = loadAll();
  all[id] = { score: p.score, name: p.name, ...(p.mine ? { mine: true } : {}) };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked */
  }
}

/**
 * The Peak from a board (best first) and this player's own best on the stage. Your own best counts too, so a new
 * best that hasn't reached the board yet (or a board that's behind) still shows you on top. Null: nobody has a score.
 */
export function peakOf(
  rows: readonly { name: string; score: number; mine?: boolean }[],
  myBest: number,
): Peak | null {
  const top = rows[0];
  if (top && top.score > 0 && top.score > myBest)
    return { score: top.score, name: top.name, mine: !!top.mine };
  if (myBest > 0)
    return { score: myBest, name: top?.mine ? top.name : "", mine: true };
  return null;
}

/**
 * The progress bar: how full it is and where the ★★★ mark sits, both in percent. Without a Peak (or with one no
 * higher than ★★★) it runs to ★★★ as before; with a higher Peak it runs to the Peak, with a mark at ★★★.
 */
export function barOf(
  best: number,
  three: number,
  peak: number | null,
): { fill: number; star: number | null } {
  const end = peak !== null && peak > three ? peak : three;
  const fill =
    end > 0 ? Math.min(100, Math.round((best / end) * 1000) / 10) : 0;
  return {
    fill,
    star: end > three ? Math.round((three / end) * 1000) / 10 : null,
  };
}

/** The line under the targets once all three stars are in (HTML: the numbers are formatted by `n`). */
export function peakLine(
  best: number,
  p: Peak | null,
  n: (v: number) => string,
): string {
  if (!p) return `Your best: ${n(best)}. All 3 stars!`;
  if (p.mine || best >= p.score)
    return `Your best: ${n(best)}. All 3 stars, and you hold the world Peak!`;
  return `Your best: ${n(best)}. All 3 stars! <b>${n(p.score - best)}</b> more to reach the world Peak.`;
}
