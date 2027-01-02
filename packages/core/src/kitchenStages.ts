import type { Board } from './board';
import { Game, type GameOptions } from './game';
import type { JourneyStage } from './journey';
import { candies, putCandy, type Candy } from './kitchen';
import { generateLevel, type LevelShape } from './levelgen';
import type { Color, Pos } from './types';

/** The candy a special stage starts with, on the floor. */
const WAITING: Partial<Record<string, readonly Candy[]>> = {
  headStart: [{ id: 1, x: 1, y: 0, size: 1, color: 0 }, { id: 2, x: 6, y: 0, size: 1, color: 1 }],
  bowling: [{ id: 1, x: 0, y: 0, size: 3, color: 1 }],
  bonbonBox: [{ id: 1, x: 0, y: 0, size: 2, color: 0 }, { id: 2, x: 6, y: 0, size: 2, color: 1 }],
  grandKitchen: [{ id: 1, x: 5, y: 0, size: 3, color: 2 }],
  // ropes of two Bonbons, lying on top of Jellies: one over half the jar, or two that make a lid right across it
  rope: [{ id: 1, x: 0, y: 2, size: 2, color: 0, tied: 1 }, { id: 2, x: 2, y: 2, size: 2, color: 1, tied: 1 }],
  licorice: [
    { id: 1, x: 0, y: 3, size: 2, color: 0, tied: 1 }, { id: 2, x: 2, y: 3, size: 2, color: 1, tied: 1 },
    { id: 3, x: 4, y: 3, size: 2, color: 2, tied: 2 }, { id: 4, x: 6, y: 3, size: 2, color: 0, tied: 2 },
  ],
};
const HEART = ['...##...', '..####..', '.######.', '########', '########', '########', '########', '########', '.##..##.'];

function kitchenBoard(s: JourneyStage): Board {
  const k = s.kitchen!;
  const kind = s.twist?.kind ?? '';
  const feel = k.rules.feel;
  const waiting = WAITING[feel?.kind === 'licorice' && !feel.boss ? 'rope' : kind] ?? [];
  const dry = (x: number, y: number) => !feel?.pockets?.some((p) => p.x === x && p.y === y);
  // room for the waiting candy, and a clear way down the wall beside a Jawbreaker's top: the first shot is always on
  const free = (x: number, y: number) =>
    waiting.every((c) => x < c.x || x >= c.x + c.size || y < c.y || y >= c.y + c.size) && !waiting.some((c) => c.size === 3 && x === (c.x ? 7 : 0));
  const shape: LevelShape = { count: k.jellies, top: k.top };
  if (kind === 'towers') Object.assign(shape, { top: k.top + 3, mask: (x: number) => x === 1 || x === 2 || x === 5 || x === 6 });
  else if (kind === 'syrup') Object.assign(shape, { top: 10, mask: (x: number, y: number) => (x + y) % 2 === 0 });
  else if (kind === 'chocolate') Object.assign(shape, { top: 8, mask: (x: number, y: number) => HEART[y]?.[x] === '#' });
  else if (waiting.length) shape.mask = free;
  else if (feel?.pockets) shape.mask = dry;
  if (kind === 'grandKitchen') shape.top = 11;
  const b = generateLevel(s.level, s.seed, shape);
  for (const c of waiting) putCandy(b, c);
  return b;
}

/** Everything to start a Candy Kitchen stage. */
export function kitchenOptions(s: JourneyStage): GameOptions {
  return {
    level: s.level,
    speed: s.speed,
    seed: s.seed,
    par: s.par,
    pace: s.pace,
    board: kitchenBoard(s),
    kitchen: s.kitchen!.rules,
  };
}

/** What the Drop in play would set off if it were dropped now. */
export interface DropPreview {
  /** Candies in the jar now that would merge, and the middle of where the pair would grow (cells, y up). */
  lean: { id: number; x: number; y: number }[];
  /** Gumdrops in the jar now that a match would pop (their ids). */
  popped: number[];
  /** Where Jawbreakers would roll to: the one it is, which way, and its bottom-left cell once it stops. */
  rolls: { id: number; dir: -1 | 1; x: number; y: number; color: Color }[];
  /** The Jellies growing candy would eat, or a Jawbreaker flatten. Jellies don't move, so these are where they sit now. */
  eaten: Pos[];
}

/** Plays the Drop out on a copy of the game, so the preview is exactly what will happen. */
export function previewDrop(game: Game): DropPreview {
  const out: DropPreview = { lean: [], popped: [], rolls: [], eaten: [] };
  if (!game.kitchen || game.phase !== 'falling' || !game.active) return out;
  const here = new Set(candies(game.board).map((c) => c.id));
  const g = Game.restore(game.snapshot())!;
  for (let f = 0, done = false; f < 2000 && !done; f++) {
    for (const e of g.step({ cmds: f ? [] : ['hard'], soft: false })) {
      if (e.type === 'spawn' || e.type === 'won' || e.type === 'lost') done = true;
      if (e.type === 'rollEnd' && here.has(e.candy.id)) out.rolls.push({ id: e.candy.id, dir: e.dir, x: e.candy.x, y: e.candy.y, color: e.candy.color });
      if (e.type === 'flatten') for (const p of e.cells) if (game.board.get(p.x, p.y)?.kind === 'jelly') out.eaten.push({ x: p.x, y: p.y });
      if (e.type === 'pop') for (const p of e.cells) if (p.candy && here.delete(p.candy)) out.popped.push(p.candy);
      if (e.type !== 'candyMerge') continue;
      const to = e.into ? { x: e.into.x + e.into.size / 2, y: e.into.y + e.into.size / 2 } : { x: (e.a.x + e.b.x + 3) / 2, y: (e.a.y + e.b.y + 3) / 2 };
      for (const c of [e.a, e.b]) if (here.delete(c.id)) out.lean.push({ id: c.id, ...to });
      for (const p of e.gobbled) if (game.board.get(p.x, p.y)?.kind === 'jelly') out.eaten.push(p);
    }
  }
  return out;
}
