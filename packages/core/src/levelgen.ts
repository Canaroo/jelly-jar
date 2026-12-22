import { Board } from './board';
import { W } from './constants';
import { Rng } from './rng';
import type { Color } from './types';

export function jellyCount(level: number): number {
  return Math.min(84, (level + 1) * 4);
}

/** Highest row index (inclusive) Jellies may occupy. */
export function maxJellyRow(level: number): number {
  if (level <= 14) return 9;
  if (level <= 16) return 10;
  if (level <= 18) return 11;
  return 12;
}

function runLength(board: Board, x: number, y: number, color: Color, dx: number, dy: number): number {
  let n = 1;
  for (const s of [1, -1]) {
    let cx = x + dx * s;
    let cy = y + dy * s;
    while (board.get(cx, cy)?.color === color) {
      n++;
      cx += dx * s;
      cy += dy * s;
    }
  }
  return n;
}

function makesThree(board: Board, x: number, y: number, c: Color): boolean {
  return runLength(board, x, y, c, 1, 0) >= 3 || runLength(board, x, y, c, 0, 1) >= 3;
}

/**
 * Deterministic Jelly layout for a level. Colors are balanced (round-robin preference)
 * and no row or column starts with 3 of a color in a line.
 */
export interface LevelShape {
  /** How many Jellies (default: the level's count). */
  count?: number;
  /** Highest row they may sit on (default: the level's). */
  top?: number;
  /** Only cells where this is true may hold a Jelly (Journey's special layouts). */
  mask?: (x: number, y: number) => boolean;
  /** Each Jelly's flavor by where it sits, in place of the balanced mix (Rainbow Ribbon's stripes). */
  color?: (x: number, y: number) => Color;
}

export function generateLevel(level: number, seed: number, shape: LevelShape = {}): Board {
  const top = shape.top ?? maxJellyRow(level);
  const mask = shape.mask ?? (() => true);
  let room = 0;
  for (let y = 0; y <= top; y++) for (let x = 0; x < W; x++) if (mask(x, y)) room++;
  // a masked shape never asks for more Jellies than it has room for (with some left over to pick from);
  // unshaped levels are exactly as before
  const want = shape.count ?? jellyCount(level);
  const n = shape.mask ? Math.min(want, Math.floor(room * 0.75)) : want;
  const rng = new Rng(seed);

  for (let attempt = 0; attempt < 50; attempt++) {
    const board = new Board();
    let placed = 0;
    let tries = 0;
    while (placed < n && tries < 20000) {
      tries++;
      const x = rng.int(W);
      const y = rng.int(top + 1);
      if (!board.isFree(x, y) || !mask(x, y)) continue;
      if (shape.color) {
        const c = shape.color(x, y);
        if (makesThree(board, x, y, c)) continue;
        board.set(x, y, { kind: 'jelly', color: c, link: null });
        placed++;
        continue;
      }
      const pref = placed % 3;
      for (let k = 0; k < 3; k++) {
        const c = ((pref + k) % 3) as Color;
        if (!makesThree(board, x, y, c)) {
          board.set(x, y, { kind: 'jelly', color: c, link: null });
          placed++;
          break;
        }
      }
    }
    if (placed === n) return board;
  }
  throw new Error(`could not generate level ${level}`);
}
