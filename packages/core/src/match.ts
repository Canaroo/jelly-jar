import type { Board } from './board';
import { H, MIN_RUN, W } from './constants';
import type { Cell, Color, Pos } from './types';

export interface MatchLine {
  color: Color;
  cells: Pos[];
}

export interface MatchResult {
  /** Each horizontal or vertical run of 4+ (3+ during a Sugar Rush) counts as one line. An L or T shape is two lines. */
  lines: MatchLine[];
  /** Union of all matched cells, deduplicated (shared corners appear once). */
  cells: Pos[];
}

/** Toon Blobs are never part of a match. In the Candy Kitchen a Gumdrop counts as its color; bigger candy doesn't. */
const plain = (c: Cell) => !c.toon && (!c.candy || c.size === 1);

export function findMatches(board: Board, minRun = MIN_RUN): MatchResult {
  const lines: MatchLine[] = [];

  const scan = (len: number, at: (i: number) => Pos) => {
    let start = 0;
    for (let i = 1; i <= len; i++) {
      const p0 = at(start);
      const c0 = board.get(p0.x, p0.y);
      const pi = i < len ? at(i) : null;
      const ci = pi ? board.get(pi.x, pi.y) : null;
      // two Gumdrops side by side merge instead of matching: the run stops between them
      const pair = ci?.candy && board.get(at(i - 1).x, at(i - 1).y)?.candy;
      if (ci && c0 && !pair && plain(ci) && plain(c0) && ci.color === c0.color) continue;
      if (c0 && plain(c0) && i - start >= minRun) {
        const cells: Pos[] = [];
        for (let k = start; k < i; k++) cells.push(at(k));
        lines.push({ color: c0.color, cells });
      }
      start = i;
    }
  };

  for (let y = 0; y < H; y++) scan(W, (x) => ({ x, y }));
  for (let x = 0; x < W; x++) scan(H, (y) => ({ x, y }));

  const seen = new Set<number>();
  const cells: Pos[] = [];
  for (const l of lines) {
    for (const p of l.cells) {
      const k = p.y * W + p.x;
      if (!seen.has(k)) {
        seen.add(k);
        cells.push(p);
      }
    }
  }
  return { lines, cells };
}

/** Remove cells and sever any surviving partner into an independent 1×1 half. Returns jellies removed. */
export function clearCells(board: Board, cells: Pos[]): number {
  let jellies = 0;
  for (const p of cells) {
    const partner = board.partnerOf(p.x, p.y);
    if (partner) {
      const pc = board.get(partner.x, partner.y);
      if (pc) pc.link = null;
    }
  }
  for (const p of cells) {
    if (board.get(p.x, p.y)?.kind === 'jelly') jellies++;
    board.set(p.x, p.y, null);
  }
  return jellies;
}
