import type { Board } from './board';
import type { ActiveDrop, Cell, Color, Link, Rot } from './types';

export interface PlacedHalf {
  x: number;
  y: number;
  color: Color;
  link: Link;
}

/**
 * Cell positions for each rotation state, pivot = bottom-left (x, y).
 *  0: A(x,y)   B(x+1,y)     — horizontal
 *  1: A(x,y+1) B(x,y)       — vertical, A on top
 *  2: B(x,y)   A(x+1,y)     — horizontal, swapped
 *  3: B(x,y+1) A(x,y)       — vertical, B on top
 * Returns [A, B] with each half's link pointing at the other.
 */
export function dropCells(d: ActiveDrop): [PlacedHalf, PlacedHalf] {
  const { x, y, a, b } = d;
  switch (d.rot) {
    case 0:
      return [
        { x, y, color: a, link: 'R' },
        { x: x + 1, y, color: b, link: 'L' },
      ];
    case 1:
      return [
        { x, y: y + 1, color: a, link: 'D' },
        { x, y, color: b, link: 'U' },
      ];
    case 2:
      return [
        { x: x + 1, y, color: a, link: 'L' },
        { x, y, color: b, link: 'R' },
      ];
    case 3:
      return [
        { x, y, color: a, link: 'U' },
        { x, y: y + 1, color: b, link: 'D' },
      ];
  }
}

export function fits(board: Board, d: ActiveDrop): boolean {
  return dropCells(d).every((c) => board.isFree(c.x, c.y));
}

export function tryShift(board: Board, d: ActiveDrop, dx: number, dy: number): ActiveDrop | null {
  const n = { ...d, x: d.x + dx, y: d.y + dy };
  return fits(board, n) ? n : null;
}

/**
 * 90° rotation with one kick test:
 *  - to horizontal: if blocked on the right (wall OR block), try one column left.
 *  - to vertical: needs the cell above the pivot; no kick (prevents infinite floor-kick stalling).
 */
export function tryRotate(board: Board, d: ActiveDrop, dir: 1 | -1): ActiveDrop | null {
  const rot = ((d.rot + dir + 4) % 4) as Rot;
  const cand = { ...d, rot };
  if (fits(board, cand)) return cand;
  if (rot % 2 === 0) {
    const kicked = { ...cand, x: d.x - 1 };
    if (fits(board, kicked)) return kicked;
  }
  return null;
}

/** 180° in place — occupies the same cells with the colors swapped, so it fits whenever the Drop does. */
export function quickTurn(board: Board, d: ActiveDrop): ActiveDrop | null {
  const cand = { ...d, rot: ((d.rot + 2) % 4) as Rot };
  return fits(board, cand) ? cand : null;
}

export function lockDrop(board: Board, d: ActiveDrop): PlacedHalf[] {
  const halves = dropCells(d);
  for (const h of halves) {
    const cell: Cell = { kind: 'half', color: h.color, link: h.link };
    board.set(h.x, h.y, cell);
  }
  return halves;
}

export function hardDropTarget(board: Board, d: ActiveDrop): ActiveDrop {
  let cur = d;
  for (;;) {
    const n = tryShift(board, cur, 0, -1);
    if (!n) return cur;
    cur = n;
  }
}
