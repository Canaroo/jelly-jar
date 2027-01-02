import type { JourneyStage, Twist, TwistKind } from './journey';
import type { Feel, FeelKind, KitchenRules, OrderSize } from './kitchen';
import { KITCHEN_TUNING } from './kitchenTuning';
import type { Color, SpeedSetting } from './types';

/**
 * The Candy Kitchen Journey (4.4+): its own 10 worlds of 5 stages, open from the start, beside the Journey. Matches
 * become candy, touching candies grow, and growing candy eats the Jellies around it (kitchen.ts has the rules).
 * Each world is about one idea and its fifth stage is a special one. Keys and labels are "K" and the number
 * ("K3-2"); its stars are its own (out of 150) and open its worlds the way the Journey's do.
 */
export const KITCHEN_WORLDS = 10;
export const KITCHEN_PER_WORLD = 5;
export const KITCHEN_STAGES = KITCHEN_WORLDS * KITCHEN_PER_WORLD;

const [GUM, BON, JAW, POP] = [1, 2, 3, 4] as const;
const [RED, BLUE, YELLOW] = [0, 1, 2] as const;
type Plan = [size: OrderSize, color: Color | null, need: number][];
const any = (size: OrderSize, need = 1): Plan[number] => [size, null, need];
const of = (size: OrderSize, color: Color): Plan[number] => [size, color, 1];

/** World by world: what each stage's bonus asks for, stage by stage, and the special stage's twist. */
const WORLDS: readonly { speed: SpeedSetting; shake: boolean; twist: TwistKind; orders: readonly Plan[] }[] = [
  // Gumdrop Counter: matches make Gumdrops, and two of those make a Bonbon
  { speed: 'low', shake: false, twist: 'headStart', orders: [[any(GUM)], [any(BON)], [any(BON)], [any(BON, 2)], [any(BON, 2)]] },
  // Bonbon Bakery: the newest candy picks the color
  { speed: 'low', shake: false, twist: 'towers', orders: [[any(BON, 2)], [of(BON, RED)], [of(BON, BLUE)], [of(BON, YELLOW), any(BON)], [any(BON, 2)]] },
  // Jawbreaker Alley: two Bonbons, and it rolls
  { speed: 'low', shake: false, twist: 'bowling', orders: [[any(JAW)], [any(JAW)], [any(BON), any(JAW)], [any(JAW)], [any(JAW)]] },
  // Milkshake Bar: Shake the Jar
  { speed: 'med', shake: true, twist: 'fullShake', orders: [[any(BON, 2)], [any(JAW)], [of(BON, RED), of(BON, BLUE)], [any(JAW)], [any(JAW)]] },
  // Taffy Pull: every color wanted
  { speed: 'med', shake: true, twist: 'taffy', orders: [[of(BON, RED), of(BON, YELLOW)], [of(BON, BLUE), of(BON, YELLOW)], [of(BON, RED), of(BON, BLUE), of(BON, YELLOW)], [of(JAW, RED)], [of(BON, RED), of(BON, BLUE), of(BON, YELLOW)]] },
  // Waffle Works: bigger jars, bigger bites
  { speed: 'med', shake: true, twist: 'syrup', orders: [[any(JAW)], [any(BON), any(JAW)], [of(JAW, BLUE)], [any(JAW, 2)], [any(JAW)]] },
  // Chocolate Falls: Grand Pops
  { speed: 'med', shake: true, twist: 'chocolate', orders: [[any(JAW, 2)], [any(POP)], [any(JAW, 2)], [any(POP)], [any(POP)]] },
  // Licorice Lane: candy tied up in ropes
  { speed: 'hi', shake: true, twist: 'licorice', orders: [[of(JAW, YELLOW)], [any(JAW, 2)], [any(POP)], [any(JAW)], [any(POP)]] },
  // Midnight Pantry: tall, busy jars
  { speed: 'hi', shake: true, twist: 'bonbonBox', orders: [[any(JAW, 2)], [of(JAW, RED), of(JAW, BLUE)], [any(POP)], [any(JAW), any(POP)], [any(POP)]] },
  // The Grand Kitchen: all of it
  { speed: 'hi', shake: true, twist: 'grandKitchen', orders: [[any(POP)], [any(JAW, 2)], [any(JAW), any(POP)], [any(POP)], [any(POP), any(JAW)]] },
];

/** What a feel's taste does, where that's less than the boss does (TWISTS has the boss's own words). */
export const TASTE_TEXT: Partial<Record<FeelKind, string>> = {
  taffy: 'Gumdrops stretch over a gap to reach each other.',
  chocolate: 'Gumdrops drift one step after every Drop.',
};
/** Each world's own feel (4.7+): a taste in its fourth stage, all of it in the fifth. Pockets sit where no Jelly does. */
const FEELS: Partial<Record<TwistKind, readonly [taste: Feel, boss: Feel]>> = {
  taffy: [{ kind: 'taffy', boss: false }, { kind: 'taffy', boss: true }],
  syrup: [
    { kind: 'syrup', boss: false, pockets: [{ x: 2, y: 4 }, { x: 5, y: 4 }] },
    { kind: 'syrup', boss: true, pockets: [{ x: 4, y: 3 }, { x: 1, y: 4 }, { x: 6, y: 5 }, { x: 3, y: 6 }] },
  ],
  chocolate: [{ kind: 'chocolate', boss: false, dir: 1 }, { kind: 'chocolate', boss: true, dir: 1 }],
  licorice: [{ kind: 'licorice', boss: false }, { kind: 'licorice', boss: true }],
};

/** Jellies and how high they reach: 12 in K1-1, climbing evenly to 50. */
const jelliesOf = (n: number) => Math.round(12 + (38 * n) / (KITCHEN_STAGES - 1));
const topOf = (n: number) => 4 + Math.round((5 * n) / (KITCHEN_STAGES - 1));
/** It's a planning game, so its Drops start as the Journey's do and never get past about World 7's pace. */
const PACE = { rows: [1.65, 3.4], hover: [40, 28] } as const;

export function kitchenStage(n: number, first: number, twists: Record<TwistKind, Twist>): JourneyStage {
  const world = Math.floor(n / KITCHEN_PER_WORLD);
  const stage = n % KITCHEN_PER_WORLD;
  const w = WORLDS[world];
  const k = n / (KITCHEN_STAGES - 1);
  const twist = stage === KITCHEN_PER_WORLD - 1 ? twists[w.twist] : null;
  const feel = FEELS[w.twist]?.[stage - 3];
  const rules: KitchenRules = {
    ...(feel ? { feel } : {}),
    orders: w.orders[stage].map(([size, color, need]) => ({ size, color, need })),
    shake: w.shake,
    ...(twist?.kind === 'fullShake' || twist?.kind === 'grandKitchen' ? { shakeFull: true } : {}),
  };
  const tune = KITCHEN_TUNING[n];
  const id = `K${world + 1}-${stage + 1}`;
  return {
    index: first + n,
    kitchen: { jellies: jelliesOf(n), top: topOf(n), rules },
    id,
    label: id,
    world,
    stage,
    added: false,
    level: 8,
    speed: w.speed,
    seed: tune.seed,
    twist,
    toon: null,
    par: tune.par,
    targets: [tune.two, tune.three],
    pace: {
      rows: Math.round(PACE.rows[0] * (PACE.rows[1] / PACE.rows[0]) ** k * 100) / 100,
      hover: Math.round(PACE.hover[0] + (PACE.hover[1] - PACE.hover[0]) * k),
    },
  };
}
