/**
 * Toon Blobs (solo, Level 5+): a colorless wild card earned by a chain of 2+, as many a level as you can earn (3.24+).
 * It parachutes into a random low non-spawn column and goes off when a straight run of 3 (2 during a
 * Sugar Rush) of one color touches any side of it. Pure board helpers; Game owns the timing.
 */
import type { Board } from './board';
import { H, SPAWN_X, VISIBLE_H, W } from './constants';
import type { Rng } from './rng';
import type { Color, Pos, ToonKind } from './types';

export const TOON_KINDS: readonly ToonKind[] = ['boom', 'zap', 'slick', 'squish', 'tick', 'copy'];
/** Levels (0-based) from which a Toon Blob can be earned: Level 5 on screen. */
export const TOON_MIN_LEVEL = 4;
/**
 * Blobs earned before the spacing kicks in: the first two come on the next free combo (a chain of 2+
 * with no blob on the board), but from the third on (no cap since 3.24; it was 3 a level) each waits a
 * combo more, skipping one and coming on the one after.
 */
export const TOON_SKIP_FROM = 2;
/** Run length that sets a blob off; during a Sugar Rush runs of 3 already pop, so 2 does it. */
export const TOON_RUN = 3;
export const TOON_RUSH_RUN = 2;
/** Frames the jar holds while the blob appears at the mouth (long enough to read its arrival line; 30 before 1.41), then per row of its parachute fall. */
export const TOON_ENTRY_FRAMES = 75;
export const TOON_FALL_FRAMES = 11; // 5 before 2.0, 7 before 3.26: slower still, so there's time to steer it over the stacks
/** Frames of the blob's big moment before its cells pop (2.1 s; 1.6 s before 1.41): it says its line, then the build-up is the show. */
export const TOON_FIRE_FRAMES = 126;
/** The short show (3.27+): a blob the player has already watched go off this run says its line and acts at once (1.1 s). */
export const TOON_QUICK_FIRE_FRAMES = 66;
/** Frames the board holds after the blast, holes and all, so the awed Jellies can be seen before things fall. */
export const TOON_AFTER_FRAMES = 60;
/** The blob is a wildcard: it plus this many Jellies of one color in a straight line through it sets it off. */
export const TOON_LINE = 2;
/** Ka-Poof pops at most this many Jellies of the trigger color. */
export const SLICK_MAX = 6;
/** Boom-Boom's blast: every cell within this many steps (a diamond: the 3×3 plus two more each straight way). */
export const BOOM_REACH = 2;
/** Copy-Cat repaints this far around it (1: its 3×3) and pops at most this many cells besides the trigger run. */
export const COPY_REACH = 1;
export const COPY_MAX = 14;
/** Dizzy-Tick: Sugar Rush meter it adds (no Rush running), or frames it adds to a running Rush (up to a full Rush). */
export const TICK_RUSH_METER = 0.5;
export const TICK_RUSH_FRAMES = 8 * 60;
/**
 * Dizzy-Tick: this many Drops after it are frozen in time for up to TICK_HOVER_FRAMES (8 s) each. While frozen the Drop
 * can be moved freely through empty space (up and down too); when time resumes it falls from wherever it was left.
 */
export const TICK_HOVER_DROPS = 3;
export const TICK_HOVER_FRAMES = 8 * 60;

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
  } else if (kind === 'copy') {
    // Copy-Cat: after copyCatRepaint, the trigger-color cluster joined to its 3×3, nearest first, capped
    const seen = new Set<number>([y * W + x]);
    let front: Pos[] = [];
    for (let py = y - COPY_REACH; py <= y + COPY_REACH; py++)
      for (let px = x - COPY_REACH; px <= x + COPY_REACH; px++) {
        const c = board.get(px, py);
        if (c && !c.toon && c.color === color && !seen.has(py * W + px)) {
          seen.add(py * W + px);
          front.push({ x: px, y: py });
        }
      }
    while (front.length && out.length < COPY_MAX) {
      front.sort((a, b) => Math.abs(a.x - x) + Math.abs(a.y - y) - (Math.abs(b.x - x) + Math.abs(b.y - y)) || a.y - b.y || a.x - b.x);
      const next: Pos[] = [];
      for (const p of front) {
        if (out.length >= COPY_MAX) break;
        out.push(p);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          const c = board.get(nx, ny);
          if (c && !c.toon && c.color === color && !seen.has(ny * W + nx)) {
            seen.add(ny * W + nx);
            next.push({ x: nx, y: ny });
          }
        }
      }
      front = next;
    }
  } else if (kind === 'squish' || kind === 'tick') {
    // no cells of their own: Squish-O works after the pop (unlinkAll), Dizzy-Tick on time (Game)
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

/** Copy-Cat: every occupied cell in its 3×3 (Jellies and Drop halves alike) takes the trigger color. Returns the cells that changed, with the color each had. */
export function copyCatRepaint(board: Board, x: number, y: number, color: Color): (Pos & { was: Color })[] {
  const out: (Pos & { was: Color })[] = [];
  for (let py = y - COPY_REACH; py <= y + COPY_REACH; py++)
    for (let px = x - COPY_REACH; px <= x + COPY_REACH; px++) {
      const c = board.get(px, py);
      if (!c || c.toon || c.color === color) continue;
      out.push({ x: px, y: py, was: c.color });
      c.color = color;
    }
  return out;
}

/** Squish-O: break every Drop pair in the jar, so each half falls on its own into the gaps. Returns how many pairs broke. */
/**
 * Squish-O's slam: where everything ends up once every column is packed down (pairs already broken, Jellies
 * falling too). Returns the cells that will move, at their landing spots, and the longest drop in rows.
 */
export function squishLandings(board: Board): { cells: Pos[]; rows: number } {
  const cells: Pos[] = [];
  let rows = 0;
  for (let x = 0; x < W; x++) {
    let k = 0;
    for (let y = 0; y < H; y++) {
      if (!board.get(x, y)) continue;
      if (y !== k) {
        cells.push({ x, y: k });
        rows = Math.max(rows, y - k);
      }
      k++;
    }
  }
  return { cells, rows };
}

export function unlinkAll(board: Board): number {
  let n = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = board.get(x, y);
      if (c?.link) {
        if (c.link === 'R' || c.link === 'U') n++;
        c.link = null;
      }
    }
  return n;
}

/** Where the steered blob would land in one column, and whether it would go off there. */
export interface ToonSpot {
  x: number;
  y: number;
  hot: boolean;
}

/**
 * The blast preview (3.27+): for the parachuting blob at (x, y), every column it can still be slid to (through empty
 * cells in its row), where it would land in each, and whether landing there sets it off. `hit` is what it would pop
 * landing straight down where it is now (the trigger run, the blob and its power), empty if it wouldn't go off.
 * `need` is the run that sets it off (TOON_RUN, or TOON_RUSH_RUN in a Rush). The board is not changed.
 */
export function toonPreview(board: Board, x: number, y: number, need: number): { spots: ToonSpot[]; hit: Pos[] } {
  const blob = board.get(x, y);
  const spots: ToonSpot[] = [];
  let hit: Pos[] = [];
  if (!blob?.toon) return { spots, hit };
  let lo = x;
  let hi = x;
  while (lo > 0 && !board.get(lo - 1, y)) lo--;
  while (hi < W - 1 && !board.get(hi + 1, y)) hi++;
  for (let cx = lo; cx <= hi; cx++) {
    const b = board.clone();
    b.set(x, y, null);
    let ly = y;
    while (ly > 0 && !b.get(cx, ly - 1)) ly--;
    b.set(cx, ly, { ...blob });
    const trig = toonTrigger(b, cx, ly, need);
    spots.push({ x: cx, y: ly, hot: !!trig });
    if (cx === x && trig) {
      if (blob.toon === 'copy') copyCatRepaint(b, cx, ly, trig.color);
      const seen = new Set<number>();
      for (const p of [{ x: cx, y: ly }, ...trig.cells, ...toonPower(b, blob.toon, cx, ly, trig.color)]) {
        if (seen.has(p.y * W + p.x)) continue;
        seen.add(p.y * W + p.x);
        hit.push(p);
      }
    }
  }
  return { spots, hit };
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

/** Shuffled bag of all the blobs, never starting with `last` (so no back-to-back repeat across refills). */
export function toonBag(rng: Rng, last?: ToonKind): ToonKind[] {
  const bag = [...TOON_KINDS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (last && bag[0] === last) [bag[0], bag[1]] = [bag[1], bag[0]];
  return bag;
}
