import { Game, type GameOptions } from './game';
import { ALL_STAGES, type JourneyStage } from './journey';
import { candies, type OrderSize, type KitchenRules } from './kitchen';
import { generateLevel } from './levelgen';
import type { Color, Pos } from './types';

/**
 * The Candy Kitchen's three trial stages. They aren't part of ALL_STAGES: only the trial build adds them (main.ts), so
 * the live game never sees them. Seeds, pars and targets come from sim/kitchen.sim.ts (TUNE=1).
 */
const order = (size: OrderSize, color: Color | null, need = 1) => ({ size, color, need });
const PLANS: { name: string; jellies: number; top: number; rules: KitchenRules; speed: 'low' | 'med'; seed: number; par: number; two: number; three: number }[] = [
  { name: 'First Batch', jellies: 16, top: 5, rules: { orders: [order(2, null, 1)], shake: false }, speed: 'low', seed: 4588, par: 26, two: 1800, three: 2600 },
  { name: 'Color Counter', jellies: 28, top: 6, rules: { orders: [order(2, 0), order(2, 1), order(2, 2)], shake: true }, speed: 'low', seed: 4394, par: 32, two: 4500, three: 6800 },
  { name: 'The Big Bite', jellies: 40, top: 7, rules: { orders: [order(4, null)], shake: true }, speed: 'med', seed: 4394, par: 30, two: 24000, three: 34000 },
];
export const KITCHEN_FIRST = ALL_STAGES.length;
export const KITCHEN: readonly JourneyStage[] = PLANS.map((p, k) => ({
  index: KITCHEN_FIRST + k,
  kitchen: { name: p.name, jellies: p.jellies, top: p.top, rules: p.rules },
  id: `K-${k + 1}`,
  label: `K-${k + 1}`,
  world: 6, // Cotton Candy's look and tune, for now
  stage: k,
  added: false,
  level: 8,
  speed: p.speed,
  seed: p.seed,
  twist: null,
  toon: null,
  par: p.par,
  targets: [p.two, p.three] as const,
  pace: undefined,
}) as unknown as JourneyStage);

/** The trial build plays them through the Journey's own screens, so there they join its list. */
export function addKitchen(): void {
  if (!ALL_STAGES.includes(KITCHEN[0])) (ALL_STAGES as JourneyStage[]).push(...KITCHEN);
}

export function kitchenOptions(s: JourneyStage): GameOptions {
  const k = s.kitchen!;
  return { level: s.level, speed: s.speed, seed: s.seed, par: s.par, board: generateLevel(s.level, s.seed, { count: k.jellies, top: k.top }), kitchen: k.rules };
}

/** What the Drop in play would set off if it were dropped now. */
export interface DropPreview {
  /** Candies in the jar now that would merge, and the middle of where the pair would grow (cells, y up). */
  lean: { id: number; x: number; y: number }[];
  /** Where Jawbreakers would roll to: the one it is, which way, and its bottom-left cell once it stops. */
  rolls: { id: number; dir: -1 | 1; x: number; y: number; color: Color }[];
  /** The Jellies growing candy would eat, or a Jawbreaker flatten. Jellies don't move, so these are where they sit now. */
  eaten: Pos[];
}

/** Plays the Drop out on a copy of the game, so the preview is exactly what will happen. */
export function previewDrop(game: Game): DropPreview {
  const out: DropPreview = { lean: [], rolls: [], eaten: [] };
  if (!game.kitchen || game.phase !== 'falling' || !game.active || !candies(game.board).length) return out;
  const here = new Set(candies(game.board).map((c) => c.id));
  const g = Game.restore(game.snapshot())!;
  for (let f = 0, done = false; f < 2000 && !done; f++) {
    for (const e of g.step({ cmds: f ? [] : ['hard'], soft: false })) {
      if (e.type === 'spawn' || e.type === 'won' || e.type === 'lost') done = true;
      if (e.type === 'rollEnd' && here.has(e.candy.id)) out.rolls.push({ id: e.candy.id, dir: e.dir, x: e.candy.x, y: e.candy.y, color: e.candy.color });
      if (e.type === 'flatten') for (const p of e.cells) if (game.board.get(p.x, p.y)?.kind === 'jelly') out.eaten.push({ x: p.x, y: p.y });
      if (e.type !== 'candyMerge') continue;
      const to = e.into ? { x: e.into.x + e.into.size / 2, y: e.into.y + e.into.size / 2 } : { x: (e.a.x + e.b.x + 3) / 2, y: (e.a.y + e.b.y + 3) / 2 };
      for (const c of [e.a, e.b]) if (here.delete(c.id)) out.lean.push({ id: c.id, ...to });
      for (const p of e.gobbled) if (game.board.get(p.x, p.y)?.kind === 'jelly') out.eaten.push(p);
    }
  }
  return out;
}
