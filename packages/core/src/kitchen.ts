import { Board } from './board';
import { clearCells } from './match';
import { H, W } from './constants';
import { stepGravity } from './gravity';
import type { MatchLine } from './match';
import type { Cell, Color, Pos } from './types';
import type { PoppedCell } from './game';

/**
 * The Candy Kitchen: match 4 to make candy, touch two to grow it, and growing candy eats the Jellies around it.
 * The stage is won, like any other, when every Jelly is gone.
 *  - A match leaves a Gumdrop (1×1) where your last piece landed; a run of 5+ leaves two.
 *  - Two touching candies of the same size (corners count) merge into the next: Bonbon (2×2), then Jawbreaker (3×3).
 *    Any colors will do, and the one made last sets the color.
 *  - The grown candy eats every Jelly it touches, corners too, and shoves pieces and other candy aside. Pieces that
 *    are stuck in its way are eaten; stuck candy stops it growing.
 *  - Gumdrops and Bonbons stay where they land. A Jawbreaker is a heavy ball: a piece landing against it, or an edge
 *    under it, sends it rolling over Jellies and pills until a wall or another candy stops it (see findRoll).
 *  - Two touching Jawbreakers go off in a Grand Pop.
 *  - A Gumdrop counts as its color in a match, and that match pops clean and leaves no candy (4.6: it used to leave a
 *    fresh Gumdrop, so nothing could clear one out of the way). Bigger candy is never part of a match.
 *  - Orders are a bonus: a candy one asks for leaves the jar for double points.
 *  - Shake the Jar, once its meter is full: every Jelly comes loose and the whole jar settles.
 * Everything here is plain grid rules, no physics and no luck, so the same moves always give the same jar.
 */
export type CandySize = 1 | 2 | 3;
/**
 * What a world's last two stages feel like (4.7+): a taste in the fourth, all of it (`boss`) in the fifth.
 *  - taffy: candies stretch over a gap of one cell to merge (Gumdrops only in the taste);
 *  - syrup: candy touching a syrup pocket stays put: it doesn't fall, slip or roll, and a rolling Jawbreaker stops there;
 *  - chocolate: after each Drop, candy with room beside it slides one column along (Gumdrops only in the taste);
 *  - licorice: roped candy can't merge or fill an order until a match pops beside the rope.
 */
export type FeelKind = 'taffy' | 'syrup' | 'chocolate' | 'licorice';
export interface Feel {
  kind: FeelKind;
  boss: boolean;
  /** Syrup: where the pockets are. */
  pockets?: readonly Pos[];
  /** Chocolate: which way it flows. */
  dir?: -1 | 1;
}
/** What an order can ask for: a candy, or (4) a Grand Pop. */
export type OrderSize = CandySize | 4;
export const CANDY_NAMES: Record<OrderSize, string> = { 1: 'Gumdrop', 2: 'Bonbon', 3: 'Jawbreaker', 4: 'Grand Pop' };

export interface Order {
  size: OrderSize;
  /** null: any color will do. */
  color: Color | null;
  need: number;
  done: number;
}

export interface KitchenRules {
  orders: { size: OrderSize; color: Color | null; need: number }[];
  /** Shake the Jar is in this stage. */
  shake: boolean;
  /** …and it starts full. */
  shakeFull?: boolean;
  /** The world's own feel, in its last two stages. */
  feel?: Feel;
}

/** What a candy is worth to an order, before the chain and the speed's multiplier. */
export const CANDY_POINTS: Record<OrderSize, number> = { 1: 20, 2: 120, 3: 500, 4: 1000 };
/**
 * A bite scores by the square of the Jellies in it, times 1 for a Bonbon, 2 for a Jawbreaker and 3 for a Grand Pop: one
 * big bite beats many little ones. Candy that eats nothing scores nothing, so there's no leaving the last Jelly alive
 * to cook for points (when candy paid for itself, dragging a stage out scored twice what playing it well did).
 */
export const BITE_POINTS = 20;
export const bitePoints = (jellies: number, into: CandySize | 4): number => BITE_POINTS * jellies * jellies * (into - 1);
/** A filled order pays this many times the candy's points. */
export const ORDER_MULT = 2;
/** A chain multiplies candy points up to this far, so one lucky chain can't set a score nobody could plan for. */
export const CANDY_CHAIN_MAX = 4;
/** Shake the Jar: how much of the meter a merge fills (bigger merges more), and a plain match. */
export const RATTLE_PER_MERGE = 0.3;
export const RATTLE_PER_MATCH = 0.1;
/** Frames a merge, an order leaving and a Grand Pop are shown for. */
export const MERGE_FRAMES = 24;
/** After things move, a beat for them to land and settle before the next match or merge. */
export const REST_FRAMES = 12;
/** A Jawbreaker is nudged to this speed (columns a second), and gathers this much more every second it rolls. */
export const ROLL_PUSH = 2;
export const ROLL_ACCEL = 12;
/** How far it has rolled after `t` seconds, in columns, and how long `n` columns take it. */
export const rollDistance = (t: number): number => ROLL_PUSH * t + (ROLL_ACCEL * t * t) / 2;
export const rollTime = (n: number): number => (Math.sqrt(ROLL_PUSH * ROLL_PUSH + 2 * ROLL_ACCEL * n) - ROLL_PUSH) / ROLL_ACCEL;
export const SHIP_FRAMES = 34;
export const GRAND_FRAMES = 44;
/** How long the jar is shaken before everything drops. */
export const RATTLE_FRAMES = 36;

/** A candy in the jar: (x, y) is its bottom-left cell. */
export interface Candy {
  id: number;
  x: number;
  y: number;
  size: CandySize;
  color: Color;
  /** The licorice rope it's tied up in. */
  tied?: number;
}

export function candies(board: Board): Candy[] {
  const out: Candy[] = [];
  const seen = new Set<number>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = board.get(x, y);
      if (!c?.candy || seen.has(c.candy)) continue;
      seen.add(c.candy);
      out.push({ id: c.candy, x, y, size: c.size!, color: c.color, ...(c.tied ? { tied: c.tied } : {}) });
    }
  return out;
}

export function candyCells(c: { x: number; y: number; size: number }): Pos[] {
  const out: Pos[] = [];
  for (let dy = 0; dy < c.size; dy++) for (let dx = 0; dx < c.size; dx++) out.push({ x: c.x + dx, y: c.y + dy });
  return out;
}

export function putCandy(board: Board, c: Candy): void {
  for (const p of candyCells(c)) board.set(p.x, p.y, { kind: 'half', color: c.color, link: null, candy: c.id, size: c.size, ...(c.tied ? { tied: c.tied } : {}) });
}

/** Do two candies touch, along an edge or at a corner (or, with a `reach`, come that close)? */
export function touching(a: Candy, b: Candy, reach = 0): boolean {
  const gapX = Math.max(a.x, b.x) - Math.min(a.x + a.size, b.x + b.size);
  const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.size, b.y + b.size);
  return gapX <= reach && gapY <= reach;
}

/** Is a candy held by a syrup pocket? */
export const held = (c: Candy, feel: Feel | null): boolean => !!feel?.pockets?.some((p) => p.x >= c.x && p.x < c.x + c.size && p.y >= c.y && p.y < c.y + c.size);

/** The cells right around a candy, corners too. */
function around(c: { x: number; y: number; size: number }): Pos[] {
  return candyCells({ x: c.x - 1, y: c.y - 1, size: c.size + 2 }).filter(
    (p) => p.x >= 0 && p.x < W && p.y >= 0 && p.y < H && (p.x < c.x || p.x >= c.x + c.size || p.y < c.y || p.y >= c.y + c.size),
  );
}

export interface Merge {
  a: Candy;
  b: Candy;
  /** What it becomes; null for a Grand Pop. */
  into: Candy | null;
  /** Jellies and stuck pieces swallowed. */
  gobbled: Pos[];
  /** Loose cells shoved along their row to make room. */
  moves: Move[];
}

/**
 * How a merge plays out, in frames: the two grow into one (swallowing what was right under it), then it eats the
 * Jellies around it one after another, clockwise from the top, so it's plain which candy ate what.
 */
export interface Feast {
  ring: Pos[];
  /** When the first bite starts, how far apart they are, and how long each one takes. */
  first: number;
  step: number;
  reach: number;
  /** The last one is down. */
  done: number;
  total: number;
}
export function feast(m: Pick<Merge, 'into' | 'gobbled'>): Feast {
  const c = m.into;
  if (!c) return { ring: [], first: 0, step: 0, reach: 0, done: GRAND_FRAMES, total: GRAND_FRAMES };
  const turn = (p: Pos) => (Math.atan2(p.x + 0.5 - c.x - c.size / 2, p.y + 0.5 - c.y - c.size / 2) + Math.PI * 2) % (Math.PI * 2);
  const ring = m.gobbled.filter((p) => p.x < c.x || p.x >= c.x + c.size || p.y < c.y || p.y >= c.y + c.size).sort((a, b) => turn(a) - turn(b));
  const first = MERGE_FRAMES + 6;
  const reach = 15;
  const step = ring.length > 1 ? Math.min(7, 42 / (ring.length - 1)) : 0;
  const done = ring.length ? Math.ceil(first + step * (ring.length - 1) + reach) : MERGE_FRAMES;
  return { ring, first, step, reach, done, total: done + (ring.length ? 10 : 0) };
}

export interface Move {
  from: Pos;
  x: number;
}

const overlap = (a: Candy, x: number, y: number, size: number) =>
  Math.max(0, Math.min(a.x + a.size, x + size) - Math.max(a.x, x)) * Math.max(0, Math.min(a.y + a.size, y + size) - Math.max(a.y, y));

/** The whole loose piece at a cell: a candy, a pill or a single half. */
function pieceAt(board: Board, x: number, y: number): Pos[] {
  const c = board.get(x, y)!;
  if (c.candy) return candyCells(candies(board).find((q) => q.id === c.candy)!);
  const mate = board.partnerOf(x, y);
  return mate ? [{ x, y }, mate] : [{ x, y }];
}

/** Shove a piece one column over, and whatever loose things are in its way. Jellies and walls don't budge: then nothing moves. */
function shove(board: Board, piece: Pos[], dir: -1 | 1): boolean {
  const all = [...piece];
  const key = (p: Pos) => p.y * W + p.x;
  const mine = new Set(all.map(key));
  for (let i = 0; i < all.length; i++) {
    const to = { x: all[i].x + dir, y: all[i].y };
    if (to.x < 0 || to.x >= W) return false;
    const c = board.get(to.x, to.y);
    if (!c || mine.has(key(to))) continue;
    if (c.kind === 'jelly' || c.toon) return false;
    for (const p of pieceAt(board, to.x, to.y)) {
      mine.add(key(p));
      all.push(p);
    }
  }
  const held = all.map((p) => board.get(p.x, p.y));
  for (const p of all) board.set(p.x, p.y, null);
  all.forEach((p, i) => board.set(p.x + dir, p.y, held[i]));
  return true;
}

/** Make room for a candy growing at (x, y): every loose piece there is shoved out sideways, the shorter way first. */
function makeRoom(board: Board, x: number, y: number, size: number): Board {
  let b = board;
  for (const p of candyCells({ x, y, size })) {
    const c = b.get(p.x, p.y);
    if (!c || c.kind === 'jelly' || c.toon) continue;
    const xs = pieceAt(b, p.x, p.y).map((q) => q.x);
    const left = Math.max(...xs) - x + 1;
    const right = x + size - Math.min(...xs);
    for (const dir of left <= right ? ([-1, 1] as const) : ([1, -1] as const)) {
      const trial = new Board([...b.cells]);
      let at = p.x;
      let ok = true;
      for (let n = dir < 0 ? left : right; n > 0 && ok; n--, at += dir) ok = shove(trial, pieceAt(trial, at, p.y), dir);
      if (!ok) continue;
      b = trial;
      break;
    }
  }
  return b;
}

/**
 * Where two candies would grow to: over as much of the two as it can, then where it eats the most Jellies, then low.
 * Loose things there are shoved aside; what's stuck is gobbled, but a stuck candy means there's no room.
 * With no room there at all (two Gumdrops down a gap between Jawbreakers), they pop out to the nearest place that has
 * some, never further down, and eat the Jellies they were touching as well (4.5: before, they just sat there).
 */
function growSpot(board: Board, a: Candy, b: Candy): { x: number; y: number; gobbled: Pos[]; moves: Move[] } | null {
  const size = a.size + 1;
  const bare = new Board([...board.cells]);
  for (const p of [...candyCells(a), ...candyCells(b)]) bare.set(p.x, p.y, null);
  let best = null as { x: number; y: number; gobbled: Pos[]; after: Board } | null;
  let bestV = -1;
  const grow = (x: number, y: number, value: (jellies: number, pills: number) => number, also: Pos[] = []): void => {
    if (x + size > W || y + size > H - 2) return;
    const after = makeRoom(bare, x, y, size);
    const under = candyCells({ x, y, size }).filter((p) => after.get(p.x, p.y));
    if (under.some((p) => after.get(p.x, p.y)!.candy)) return;
    const near = [...around({ x, y, size }), ...also].filter((p) => after.get(p.x, p.y)?.kind === 'jelly');
    const gobbled = [...new Map([...under, ...near].map((p) => [p.y * W + p.x, p])).values()];
    const jellies = gobbled.filter((p) => after.get(p.x, p.y)!.kind === 'jelly').length;
    const v = value(jellies, gobbled.length - jellies);
    if (v > bestV) {
      bestV = v;
      best = { x, y, gobbled, after };
    }
  };
  for (let y = Math.max(0, Math.min(a.y, b.y) - 1); y <= Math.max(a.y, b.y) + 1; y++)
    for (let x = Math.max(0, Math.min(a.x, b.x) - 1); x <= Math.max(a.x, b.x) + 1; x++) {
      const over = [overlap(a, x, y, size), overlap(b, x, y, size)];
      if (over[0] && over[1]) grow(x, y, (jellies, pills) => (over[0] + over[1]) * 10000 + jellies * 500 - pills * 40 - y);
    }
  if (!best) {
    const also = [...around(a), ...around(b)];
    // twice the distance between the middles, squared, so it stays in whole numbers
    const far = (x: number, y: number) => (2 * x + size - (a.x + b.x + a.size)) ** 2 + (2 * y + size - (a.y + b.y + a.size)) ** 2;
    bestV = -Infinity;
    for (let y = Math.min(a.y, b.y); y < H; y++) for (let x = 0; x < W; x++) grow(x, y, (jellies, pills) => jellies - pills * 40 - far(x, y) * 100, also);
  }
  if (!best) return null;
  const was = new Map<Cell, Pos>();
  bare.cells.forEach((c, i) => c && was.set(c, { x: i % W, y: Math.floor(i / W) }));
  const moves: Move[] = [];
  best.after.cells.forEach((c, i) => {
    const from = c && was.get(c)!;
    if (from && from.x !== i % W) moves.push({ from, x: i % W });
  });
  return { x: best.x, y: best.y, gobbled: best.gobbled, moves };
}

/** A merge begins: its two candies leave the grid, and what it shoves aside moves over. */
export function applyShove(board: Board, m: Merge): void {
  for (const p of [...candyCells(m.a), ...candyCells(m.b)]) board.set(p.x, p.y, null);
  const held = m.moves.map((q) => board.get(q.from.x, q.from.y));
  for (const q of m.moves) board.set(q.from.x, q.from.y, null);
  m.moves.forEach((q, i) => board.set(q.x, q.from.y, held[i]));
}

/** The cells a candy would move into going one column over; null at the wall. */
function nextCells(c: Candy, dir: -1 | 1): Pos[] | null {
  const x = dir < 0 ? c.x - 1 : c.x + c.size;
  return x < 0 || x >= W ? null : Array.from({ length: c.size }, (_, i) => ({ x, y: c.y + i }));
}

/** Nothing but the wall and other candy stops a Jawbreaker that has been set rolling. */
const canBowl = (board: Board, c: Candy, dir: -1 | 1): boolean => !!nextCells(c, dir)?.every((p) => !board.get(p.x, p.y)?.candy);

/** The side a candy would go over an edge to: the one with the longer drop, or 0 (none, or the same on both: it stays balanced). */
function edgeOf(board: Board, c: Candy): -1 | 0 | 1 {
  const drop = (dir: -1 | 1): number => {
    if (!nextCells(c, dir)?.every((p) => board.isFree(p.x, p.y))) return 0;
    let n = 0;
    while (c.y - 1 - n >= 0 && Array.from({ length: c.size }, (_, i) => board.isFree(c.x + dir + i, c.y - 1 - n)).every(Boolean)) n++;
    return n;
  };
  const left = drop(-1);
  const right = drop(1);
  return left === right ? 0 : left > right ? -1 : 1;
}

/** A Gumdrop or Bonbon left hanging over an edge drops off it (not one in a rope: its partner holds it). Otherwise they stay where they land. */
export function slipStep(board: Board, feel: Feel | null = null): boolean {
  for (const c of candies(board)) {
    const dir = c.size < 3 && !c.tied && !held(c, feel) ? edgeOf(board, c) : 0;
    if (!dir) continue;
    for (const p of candyCells(c)) board.set(p.x, p.y, null);
    putCandy(board, { ...c, x: c.x + dir, y: c.y - 1 });
    return true;
  }
  return false;
}

/**
 * Jawbreakers are perfect balls, the only candy that rolls. Which one sets off, and which way, or null:
 *  - a piece that just landed against its side sends it the other way, and so does one landing on the left or right of
 *    its top (in the middle it stays balanced);
 *  - one on an edge rolls off it.
 * It's heavy: it keeps going, flattening Jellies and pills, until a wall or another candy stops it. (When pills stopped
 * it, a player could set one rolling on only 1-8% of Drops; this way it's 25-33%, and the stages are no easier.)
 */
export function findRoll(board: Board, landed: readonly Pos[], feel: Feel | null = null): { id: number; dir: -1 | 1 } | null {
  for (const c of candies(board)) {
    if (c.size !== 3 || held(c, feel)) continue;
    let push = 0;
    for (const p of landed) {
      const cell = board.get(p.x, p.y);
      if (!cell || cell.kind !== 'half' || cell.candy) continue;
      const beside = p.y >= c.y && p.y < c.y + 3;
      const onTop = p.y === c.y + 3;
      if ((beside && p.x === c.x - 1) || (onTop && p.x === c.x)) push++;
      if ((beside && p.x === c.x + 3) || (onTop && p.x === c.x + 2)) push--;
    }
    const dir = push > 0 ? 1 : -1;
    if (push && canBowl(board, c, dir)) return { id: c.id, dir };
    const edge = edgeOf(board, c);
    if (edge) return { id: c.id, dir: edge };
  }
  return null;
}

/** A rolling Jawbreaker goes one column further, flattening what's there (returned, with how many were Jellies). Null: it's stopped. */
export function rollOn(board: Board, id: number, dir: -1 | 1, feel: Feel | null = null): { cells: PoppedCell[]; jellies: number } | null {
  const c = candies(board).find((q) => q.id === id);
  if (!c || held(c, feel) || !canBowl(board, c, dir)) return null;
  const cells = nextCells(c, dir)!.flatMap((p) => {
    const q = board.get(p.x, p.y);
    return q ? [{ ...p, color: q.color, kind: q.kind }] : [];
  });
  const jellies = clearCells(board, cells);
  for (const p of candyCells(c)) board.set(p.x, p.y, null);
  putCandy(board, { ...c, x: c.x + dir });
  return { cells, jellies };
}

/** How many columns a Jawbreaker setting off now will roll, drops over edges and all. */
export function rollLength(board: Board, id: number, dir: -1 | 1, feel: Feel | null = null): number {
  const b = new Board(board.cells.map((c) => (c ? { ...c } : null)));
  for (let n = 0; ; ) {
    let fell = candyGravity(b, feel);
    fell = stepGravity(b) || fell;
    if (fell) continue;
    if (!rollOn(b, id, dir, feel)) return n;
    n++;
  }
}

/** The next merge the jar has ready, lowest first, or null. `nextId` names the new candy. */
export function findMerge(board: Board, nextId: number, feel: Feel | null = null): Merge | null {
  // taffy reaches over a gap, but candies that touch go first
  return mergeWithin(board, nextId, () => 0) ?? (feel?.kind === 'taffy' ? mergeWithin(board, nextId, (size) => (feel.boss || size === 1 ? 1 : 0)) : null);
}

function mergeWithin(board: Board, nextId: number, reach: (size: CandySize) => number): Merge | null {
  const all = candies(board).filter((c) => !c.tied);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.size !== b.size || !touching(a, b, reach(a.size))) continue;
      if (a.size === 3) {
        // the Grand Pop: both of them, and everything within 2 cells
        const gobbled: Pos[] = [];
        for (let y = Math.max(0, Math.min(a.y, b.y) - 2); y < Math.min(H, Math.max(a.y, b.y) + 5); y++)
          for (let x = Math.max(0, Math.min(a.x, b.x) - 2); x < Math.min(W, Math.max(a.x, b.x) + 5); x++) {
            const c = board.get(x, y);
            if (c && !c.candy) gobbled.push({ x, y });
          }
        return { a, b, into: null, gobbled, moves: [] };
      }
      const spot = growSpot(board, a, b);
      if (spot) return { a, b, into: { id: nextId, x: spot.x, y: spot.y, size: (a.size + 1) as CandySize, color: a.id > b.id ? a.color : b.color }, gobbled: spot.gobbled, moves: spot.moves };
    }
  return null;
}

/** The runs that leave a Gumdrop: not the ones with a Gumdrop in them, nor any that cross one of those. Those pop clean. */
export function sweetLines(board: Board, lines: readonly MatchLine[]): MatchLine[] {
  const key = (p: Pos) => p.y * W + p.x;
  let left = [...lines];
  const popped = new Set<number>();
  for (;;) {
    const clean = left.filter((l) => l.cells.some((p) => board.get(p.x, p.y)?.candy || popped.has(key(p))));
    if (!clean.length) return left;
    for (const l of clean) for (const p of l.cells) popped.add(key(p));
    left = left.filter((l) => !clean.includes(l));
  }
}

/** Where a match leaves its candy: on the piece that was just set, else the middle of the run. */
export function gumdropSpots(lines: readonly MatchLine[], landed: readonly Pos[]): { x: number; y: number; color: Color }[] {
  const out: { x: number; y: number; color: Color }[] = [];
  const used = new Set<number>();
  const key = (p: Pos) => p.y * W + p.x;
  for (const l of lines) {
    const hit = l.cells.findIndex((p) => landed.some((q) => q.x === p.x && q.y === p.y) && !used.has(key(p)));
    let i = hit >= 0 ? hit : Math.floor((l.cells.length - 1) / 2);
    if (used.has(key(l.cells[i]))) i = l.cells.findIndex((p) => !used.has(key(p)));
    if (i < 0) continue;
    const spots = [l.cells[i]];
    if (l.cells.length >= 5) spots.push(l.cells[i > 0 ? i - 1 : i + 1]);
    for (const p of spots) {
      if (used.has(key(p))) continue;
      used.add(key(p));
      out.push({ ...p, color: l.color });
    }
  }
  return out;
}

/** The first candy in the jar that an open order wants. */
/** A finished Gumdrop or Bonbon an order is waiting for: it's taken from the jar. (A Jawbreaker stays in, to roll: its order counts when it's made.) */
export function findOrder(board: Board, orders: readonly Order[]): { candy: Candy; order: number } | null {
  for (const candy of candies(board)) {
    if (candy.size === 3 || candy.tied) continue;
    // an order for this color comes before an "any color" one
    let order = orders.findIndex((o) => o.done < o.need && o.size === candy.size && o.color === candy.color);
    if (order < 0) order = orders.findIndex((o) => o.done < o.need && o.size === candy.size && o.color === null);
    if (order >= 0) return { candy, order };
  }
  return null;
}

/** Let every candy with room under all of it fall one row. */
export function candyGravity(board: Board, feel: Feel | null = null): boolean {
  let moved = false;
  for (const c of candies(board).sort((a, b) => a.y - b.y)) {
    if (c.y > 0 && !held(c, feel) && Array.from({ length: c.size }, (_, i) => board.isFree(c.x + i, c.y - 1)).every(Boolean)) {
      for (const p of candyCells(c)) board.set(p.x, p.y, null);
      putCandy(board, { ...c, y: c.y - 1 });
      moved = true;
    }
  }
  return moved;
}

/** Chocolate: every candy with room beside it slides one column along, the ones in front first. Jawbreakers are too heavy. */
export function flowStep(board: Board, feel: Feel | null): boolean {
  if (feel?.kind !== 'chocolate') return false;
  const dir = feel.dir ?? 1;
  let moved = false;
  for (const c of candies(board).sort((a, b) => (b.x - a.x) * dir)) {
    if (c.size > (feel.boss ? 2 : 1) || !nextCells(c, dir)?.every((p) => board.isFree(p.x, p.y))) continue;
    for (const p of candyCells(c)) board.set(p.x, p.y, null);
    putCandy(board, { ...c, x: c.x + dir });
    moved = true;
  }
  return moved;
}

/** Licorice: the ropes a match at `cells` pops beside (corners count) come undone. Returns the candies set free. */
export function untie(board: Board, cells: readonly Pos[]): Candy[] {
  const tied = candies(board).filter((c) => c.tied);
  const ropes = new Set(tied.filter((c) => cells.some((p) => touching(c, { ...c, ...p, size: 1 }))).map((c) => c.tied));
  const freed = tied.filter((c) => ropes.has(c.tied)).map(({ tied: _, ...c }): Candy => c);
  for (const c of freed) putCandy(board, c);
  return freed;
}
