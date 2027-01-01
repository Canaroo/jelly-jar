import type { GameOptions } from './game';
import { ALL_STAGES, type JourneyStage } from './journey';
import type { CandySize, KitchenRules } from './kitchen';
import { generateLevel } from './levelgen';
import type { Color } from './types';

/**
 * The Candy Kitchen's three trial stages. They aren't part of ALL_STAGES: only the trial build adds them (main.ts), so
 * the live game never sees them. Seeds, pars and targets come from sim/kitchen.sim.ts (TUNE=1).
 */
const order = (size: CandySize, color: Color | null, need = 1) => ({ size, color, need });
const PLANS: { name: string; text: string; jellies: number; rules: KitchenRules; speed: 'low' | 'med'; seed: number; par: number; two: number; three: number }[] = [
  { name: 'First Batch', text: 'Match 4 to make a Gumdrop. Touch two together to make a Bonbon.', jellies: 12, rules: { orders: [order(2, null, 2)], tip: false }, speed: 'low', seed: 4200, par: 14, two: 1500, three: 1900 },
  { name: 'Color Counter', text: 'The candy made last sets the color. And now you can tip the jar!', jellies: 18, rules: { orders: [order(2, 0), order(2, 1), order(2, 2)], tip: true }, speed: 'low', seed: 4491, par: 24, two: 2500, three: 4000 },
  { name: 'The Big Order', text: 'Two Bonbons make a Jawbreaker. Growing candy shoves its neighbors, so use it!', jellies: 22, rules: { orders: [order(3, 1), order(3, 0), order(2, 2)], tip: true }, speed: 'med', seed: 4491, par: 42, two: 16000, three: 20000 },
];
export const KITCHEN_FIRST = ALL_STAGES.length;
export const KITCHEN: readonly JourneyStage[] = PLANS.map((p, k) => ({
  index: KITCHEN_FIRST + k,
  kitchen: { name: p.name, text: p.text, jellies: p.jellies, rules: p.rules },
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
  return { level: s.level, speed: s.speed, seed: s.seed, par: s.par, board: generateLevel(s.level, s.seed, { count: k.jellies, top: 6 }), kitchen: k.rules };
}
