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
export function generateLevel(level: number, seed: number): Board {
  const n = jellyCount(level);
  const top = maxJellyRow(level);
  const rng = new Rng(seed);

  for (let attempt = 0; attempt < 50; attempt++) {
    const board = new Board();
    let placed = 0;
    let tries = 0;
    while (placed < n && tries < 20000) {
      tries++;
      const x = rng.int(W);
      const y = rng.int(top + 1);
      if (!board.isFree(x, y)) continue;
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
