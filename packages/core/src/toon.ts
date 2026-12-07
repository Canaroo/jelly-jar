/**
 * Toon Blobs (solo, Level 5+): a colorless wild card earned once per level by the first chain of 2+.
 * It parachutes into a random low non-spawn column and goes off when a straight run of 3 (2 during a
 * Sugar Rush) of one color touches any side of it. Pure board helpers; Game owns the timing.
 */
import type { Board } from './board';
import { H, SPAWN_X, VISIBLE_H, W } from './constants';
import type { Rng } from './rng';
import type { Color, Pos, ToonKind } from './types';

export const TOON_KINDS: readonly ToonKind[] = ['boom', 'zap', 'slick'];
/** Levels (0-based) from which a Toon Blob can be earned: Level 5 on screen. */
export const TOON_MIN_LEVEL = 4;
/** Most Toon Blobs one level can earn; the second is always a different one from the first. */
export const TOON_PER_LEVEL = 2;
/** Run length that sets a blob off; during a Sugar Rush runs of 3 already pop, so 2 does it. */
export const TOON_RUN = 3;
export const TOON_RUSH_RUN = 2;
/** Frames the jar holds while the blob appears at the mouth, then per row of its parachute fall. */
export const TOON_ENTRY_FRAMES = 30;
export const TOON_FALL_FRAMES = 5;
/** Frames of the blob's big moment before its cells pop (1.6 s): the build-up is the show. */
export const TOON_FIRE_FRAMES = 96;
/** Frames the board holds after the blast, holes and all, so the awed Jellies can be seen before things fall. */
export const TOON_AFTER_FRAMES = 60;
/** The blob is a wildcard: it plus this many Jellies of one color in a straight line through it sets it off. */
export const TOON_LINE = 2;
/** Ka-Poof pops at most this many Jellies of the trigger color. */
export const SLICK_MAX = 6;
/** Boom-Boom's blast: every cell within this many steps (a diamond: the 3×3 plus two more each straight way). */
export const BOOM_REACH = 2;
/** A blob lands in any safe column at most this many rows taller than the lowest one. */
export const TOON_LAND_SLACK = 3;

export function findToon(board: Board): (Pos & { kind: ToonKind }) | null {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = board.get(x, y);
      if (c?.toon) return { x, y, kind: c.toon };
    }
  return null;
}

/** The straight run (horizontal or vertical) of one color through (x, y). */
function runThrough(board: Board, x: number, y: number, dx: number, dy: number): Pos[] {
  const c = board.get(x, y);
  if (!c || c.toon) return [];
  const same = (px: number, py: number) => {
    const o = board.get(px, py);
    return !!o && !o.toon && o.color === c.color;
  };
  const cells: Pos[] = [{ x, y }];
  for (let i = 1; same(x - dx * i, y - dy * i); i++) cells.unshift({ x: x - dx * i, y: y - dy * i });
  for (let i = 1; same(x + dx * i, y + dy * i); i++) cells.push({ x: x + dx * i, y: y + dy * i });
  return cells;
}

/** The Jellies of one color running straight out from the blob at (x, y), one step (dx, dy) at a time. */
function rayFrom(board: Board, x: number, y: number, dx: number, dy: number, color: Color): Pos[] {
  const out: Pos[] = [];
  for (let i = 1; ; i++) {
    const o = board.get(x + dx * i, y + dy * i);
    if (!o || o.toon || o.color !== color) return out;
    out.push({ x: x + dx * i, y: y + dy * i });
  }
}

/**
 * What sets the blob at (x, y) off, or null. The blob is a wildcard: it counts as any color, so
 * TOON_LINE Jellies of one color in a straight line with it (both on one side, or split across it)
 * make the line. A straight run of `need`+ touching any side of it also does. Returns the biggest such
 * group (ties: first found, checking below, left, right, above; horizontal before vertical).
 */
export function toonTrigger(board: Board, x: number, y: number, need: number): { color: Color; cells: Pos[] } | null {
  let best: { color: Color; cells: Pos[] } | null = null;
  // the blob as the missing piece of a line
  for (const [dx, dy] of [
    [1, 0],
    [0, 1],
  ]) {
    for (const s of [-1, 1]) {
      const n = board.get(x + dx * s, y + dy * s);
      if (!n || n.toon) continue;
      const line = [...rayFrom(board, x, y, -dx, -dy, n.color).reverse(), ...rayFrom(board, x, y, dx, dy, n.color)];
      if (line.length >= TOON_LINE && (!best || line.length > best.cells.length)) best = { color: n.color, cells: line };
    }
  }
  for (const [nx, ny] of [
    [x, y - 1],
    [x - 1, y],
    [x + 1, y],
    [x, y + 1],
  ]) {
    const c = board.get(nx, ny);
    if (!c || c.toon) continue;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
    ]) {
      const run = runThrough(board, nx, ny, dx, dy);
      if (run.length >= need && (!best || run.length > best.cells.length)) best = { color: c.color, cells: run };
    }
  }
  return best;
}

/** Cells the blob's power pops (not counting the trigger run or the blob itself). */
export function toonPower(board: Board, kind: ToonKind, x: number, y: number, color: Color): Pos[] {
  const out: Pos[] = [];
  const take = (px: number, py: number) => {
    const c = board.get(px, py);
    if (c && !c.toon) out.push({ x: px, y: py });
  };
  if (kind === 'boom') {
    for (let py = y - BOOM_REACH; py <= y + BOOM_REACH; py++)
      for (let px = x - BOOM_REACH; px <= x + BOOM_REACH; px++)
        if (Math.abs(px - x) + Math.abs(py - y) <= BOOM_REACH && !(px === x && py === y)) take(px, py);
  } else if (kind === 'zap') {
    // a cross: its whole row and its whole column
    for (let px = 0; px < W; px++) if (px !== x) take(px, y);
    for (let py = 0; py < H; py++) if (py !== y) take(x, py);
  } else {
    // Ka-Poof: the lowest Jellies of the trigger color, nearest the blob first on a tie
    const js: Pos[] = [];
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        const c = board.get(px, py);
        if (c?.kind === 'jelly' && c.color === color) js.push({ x: px, y: py });
      }
    js.sort((a, b) => a.y - b.y || Math.abs(a.x - x) - Math.abs(b.x - x) || a.x - b.x);
    out.push(...js.slice(0, SLICK_MAX));
  }
  return out;
}

/**
 * Where a new blob lands: never the two spawn columns (blocking them ends the run) or a nearly full
 * one; any column within TOON_LAND_SLACK rows of the lowest, picked by `rng`, so it doesn't always
 * drop into the same spot. Null if no column has room at the top.
 */
export function pickToonColumn(board: Board, rng: Rng): number | null {
  const heights: { x: number; h: number }[] = [];
  for (let x = 0; x < W; x++) {
    if (x === SPAWN_X || x === SPAWN_X + 1) continue;
    if (!board.isFree(x, H - 2)) continue;
    let h = 0;
    for (let y = VISIBLE_H - 1; y >= 0; y--)
      if (board.get(x, y)) {
        h = y + 1;
        break;
      }
    if (h >= VISIBLE_H - 2) continue; // nearly full: don't stack it to the brim
    heights.push({ x, h });
  }
  if (!heights.length) return null;
  const min = Math.min(...heights.map((c) => c.h));
  const lowest = heights.filter((c) => c.h <= min + TOON_LAND_SLACK);
  return lowest[rng.int(lowest.length)].x;
}

/** Shuffled bag of the three blobs, never starting with `last` (so no back-to-back repeat across refills). */
export function toonBag(rng: Rng, last?: ToonKind): ToonKind[] {
  const bag = [...TOON_KINDS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (last && bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]];
  return bag;
}
