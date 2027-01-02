import { Board } from './board';
import { H, W } from './constants';
import type { MatchLine } from './match';
import type { Cell, Color, Pos } from './types';

/**
 * The Candy Kitchen (trial): match 4 to make candy, touch two to grow it, and growing candy eats the Jellies around it.
 * The stage is won, like any other, when every Jelly is gone.
 *  - A match leaves a Gumdrop (1×1) where your last piece landed; a run of 5+ leaves two.
 *  - Two touching candies of the same size (corners count) merge into the next: Bonbon (2×2), then Jawbreaker (3×3).
 *    Any colors will do, and the one made last sets the color.
 *  - The grown candy eats every Jelly it touches, corners too, and shoves pieces and other candy aside. Pieces that
 *    are stuck in its way are eaten; stuck candy stops it growing.
 *  - Round candy rolls off an edge into a lower gap beside it.
 *  - Two touching Jawbreakers go off in a Grand Pop.
 *  - A Gumdrop still counts as its color in a match (the match leaves a fresh one). Bigger candy is never part of one.
 *  - Orders are a bonus: a candy one asks for leaves the jar for double points.
 * Everything here is plain grid rules, no physics and no luck, so the same moves always give the same jar.
 */
export type CandySize = 1 | 2 | 3;
export const CANDY_NAMES: Record<CandySize, string> = { 1: 'Gumdrop', 2: 'Bonbon', 3: 'Jawbreaker' };

export interface Order {
  size: CandySize;
  /** null: any color will do. */
  color: Color | null;
  need: number;
  done: number;
}

export interface KitchenRules {
  orders: { size: CandySize; color: Color | null; need: number }[];
  /** Tip the Jar is in this stage. */
  tip: boolean;
}

/** What a candy is worth to an order, before the chain and the speed's multiplier. */
export const CANDY_POINTS: Record<CandySize, number> = { 1: 20, 2: 120, 3: 500 };
/**
 * A bite scores by the square of the Jellies in it, times 1 for a Bonbon, 2 for a Jawbreaker and 3 for a Grand Pop: one
 * big bite beats many little ones. Candy that eats nothing scores nothing, so there's no leaving the last Jelly alive
 * to cook for points (when candy paid for itself, dragging a stage out scored twice what playing it well did).
 */
export const BITE_POINTS = 20;
export const bitePoints = (jellies: number, into: CandySize | 4): number => BITE_POINTS * jellies * jellies * (into - 1);
/** A filled order pays this many times the candy's points. */
export const ORDER_MULT = 2;
/** Tip the Jar: how much of the meter a merge fills (bigger merges more), and a plain match. */
export const TIP_PER_MERGE = 0.3;
export const TIP_PER_MATCH = 0.1;
/** Frames a merge, an order leaving and a Grand Pop are shown for. */
export const MERGE_FRAMES = 24;
/** After things move, a beat for them to land and settle before the next match or merge. */
export const REST_FRAMES = 12;
export const SHIP_FRAMES = 34;
export const GRAND_FRAMES = 44;
export const TIP_FRAMES = 5;

/** A candy in the jar: (x, y) is its bottom-left cell. */
export interface Candy {
  id: number;
  x: number;
  y: number;
  size: CandySize;
  color: Color;
}

export function candies(board: Board): Candy[] {
  const out: Candy[] = [];
  const seen = new Set<number>();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = board.get(x, y);
      if (!c?.candy || seen.has(c.candy)) continue;
      seen.add(c.candy);
      out.push({ id: c.candy, x, y, size: c.size!, color: c.color });
    }
  return out;
}

export function candyCells(c: { x: number; y: number; size: number }): Pos[] {
  const out: Pos[] = [];
  for (let dy = 0; dy < c.size; dy++) for (let dx = 0; dx < c.size; dx++) out.push({ x: c.x + dx, y: c.y + dy });
  return out;
}

export function putCandy(board: Board, c: Candy): void {
  for (const p of candyCells(c)) board.set(p.x, p.y, { kind: 'half', color: c.color, link: null, candy: c.id, size: c.size });
}

/** Do two candies touch, along an edge or at a corner? */
export function touching(a: Candy, b: Candy): boolean {
  const gapX = Math.max(a.x, b.x) - Math.min(a.x + a.size, b.x + b.size);
  const gapY = Math.max(a.y, b.y) - Math.min(a.y + a.size, b.y + b.size);
  return gapX <= 0 && gapY <= 0;
}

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
 */
function growSpot(board: Board, a: Candy, b: Candy): { x: number; y: number; gobbled: Pos[]; moves: Move[] } | null {
  const size = a.size + 1;
  const bare = new Board([...board.cells]);
  for (const p of [...candyCells(a), ...candyCells(b)]) bare.set(p.x, p.y, null);
  let best: { x: number; y: number; gobbled: Pos[]; after: Board } | null = null;
  let bestV = -1;
  for (let y = Math.max(0, Math.min(a.y, b.y) - 1); y <= Math.max(a.y, b.y) + 1; y++)
    for (let x = Math.max(0, Math.min(a.x, b.x) - 1); x <= Math.max(a.x, b.x) + 1; x++) {
      if (x + size > W || y + size > H - 2) continue;
      const over = [overlap(a, x, y, size), overlap(b, x, y, size)];
      if (!over[0] || !over[1]) continue;
      const after = makeRoom(bare, x, y, size);
      const under = candyCells({ x, y, size }).filter((p) => after.get(p.x, p.y));
      if (under.some((p) => after.get(p.x, p.y)!.candy)) continue;
      const gobbled = [...under, ...around({ x, y, size }).filter((p) => after.get(p.x, p.y)?.kind === 'jelly')];
      const jellies = gobbled.filter((p) => after.get(p.x, p.y)!.kind === 'jelly').length;
      const v = (over[0] + over[1]) * 10000 + jellies * 500 - (gobbled.length - jellies) * 40 - y;
      if (v > bestV) {
        bestV = v;
        best = { x, y, gobbled, after };
      }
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

/**
 * Round candy rolls off an edge: one that could go a column over and down a row does, to the side with the longer
 * drop. With the same drop on both sides it stays balanced, so it's never a coin toss.
 */
export function rollStep(board: Board): boolean {
  let moved = false;
  for (const c of candies(board).sort((a, b) => a.y - b.y)) {
    const open = (x: number, y: number) => y >= 0 && Array.from({ length: c.size }, (_, i) => board.isFree(x + i, y)).every(Boolean);
    const drop = (dir: -1 | 1): number => {
      const edge = dir < 0 ? c.x - 1 : c.x + c.size;
      if (edge < 0 || edge >= W) return 0;
      for (let i = 0; i < c.size; i++) if (!board.isFree(edge, c.y + i)) return 0;
      let n = 0;
      while (open(c.x + dir, c.y - 1 - n)) n++;
      return n;
    };
    const left = drop(-1);
    const right = drop(1);
    if (left === right) continue;
    for (const p of candyCells(c)) board.set(p.x, p.y, null);
    putCandy(board, { ...c, x: c.x + (left > right ? -1 : 1), y: c.y - 1 });
    moved = true;
  }
  return moved;
}

/** The next merge the jar has ready, lowest first, or null. `nextId` names the new candy. */
export function findMerge(board: Board, nextId: number): Merge | null {
  const all = candies(board);
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.size !== b.size || !touching(a, b)) continue;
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
export function findOrder(board: Board, orders: readonly Order[]): { candy: Candy; order: number } | null {
  for (const candy of candies(board)) {
    // an order for this color comes before an "any color" one
    let order = orders.findIndex((o) => o.done < o.need && o.size === candy.size && o.color === candy.color);
    if (order < 0) order = orders.findIndex((o) => o.done < o.need && o.size === candy.size && o.color === null);
    if (order >= 0) return { candy, order };
  }
  return null;
}

/** Let every candy with room under all of it fall one row. */
export function candyGravity(board: Board): boolean {
  let moved = false;
  for (const c of candies(board).sort((a, b) => a.y - b.y)) {
    if (c.y > 0 && Array.from({ length: c.size }, (_, i) => board.isFree(c.x + i, c.y - 1)).every(Boolean)) {
      for (const p of candyCells(c)) board.set(p.x, p.y, null);
      putCandy(board, { ...c, y: c.y - 1 });
      moved = true;
    }
  }
  return moved;
}

/** Tip the Jar: everything loose (candy and pieces; Jellies hold on) slides one column toward `dir` if there's room. */
export function tipStep(board: Board, dir: -1 | 1): boolean {
  let moved = false;
  for (let k = 0; k < W; k++) {
    const x = dir < 0 ? k : W - 1 - k;
    for (let y = 0; y < H; y++) {
      const c = board.get(x, y);
      if (!c || c.kind === 'jelly') continue;
      // gather the whole piece; each is moved once, from its leading edge
      let cells: Pos[];
      if (c.candy) {
        const me = candies(board).find((q) => q.id === c.candy)!;
        if (y !== me.y || x !== (dir < 0 ? me.x : me.x + me.size - 1)) continue;
        cells = candyCells(me);
      } else if (c.link === 'U') cells = [{ x, y }, { x, y: y + 1 }];
      else if (c.link === 'D') continue;
      else if (c.link === (dir < 0 ? 'R' : 'L')) cells = [{ x, y }, { x: x - dir, y }];
      else if (c.link) continue;
      else cells = [{ x, y }];
      const mine = new Set(cells.map((p) => p.y * W + p.x));
      if (!cells.every((p) => mine.has(p.y * W + p.x + dir) && p.x + dir >= 0 && p.x + dir < W ? true : board.isFree(p.x + dir, p.y))) continue;
      const held: (Cell | null)[] = cells.map((p) => board.get(p.x, p.y));
      for (const p of cells) board.set(p.x, p.y, null);
      cells.forEach((p, i) => board.set(p.x + dir, p.y, held[i]));
      moved = true;
    }
  }
  return moved;
}
