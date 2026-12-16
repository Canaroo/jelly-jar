import type { GameOptions } from './game';
import { generateLevel, jellyCount, maxJellyRow, type LevelShape } from './levelgen';
import type { DropColors } from './randomizer';
import { Rng } from './rng';
import { TOON_KINDS, TOON_MIN_LEVEL, TOON_PER_LEVEL } from './toon';
import type { Color, SpeedSetting, ToonKind } from './types';
import { JOURNEY_TUNING } from './journeyTuning';

/**
 * Journey (2.0+): 10 worlds × 3 stages, one world per theme. Every stage is the same for every player
 * (a fixed seed, speed and layout), so its scores can be compared. x-1 is easy, x-2 harder, and x-3 is a
 * special stage with a twist. Stars: ★ for clearing it, ★★ and ★★★ for clearing it with the stage's two
 * score targets (set by a bot, sim/journey.sim.ts, and kept in journeyTuning.ts).
 */
export const JOURNEY_WORLDS = 10;
export const JOURNEY_STAGES_PER_WORLD = 3;
export const JOURNEY_STAGES = JOURNEY_WORLDS * JOURNEY_STAGES_PER_WORLD;

export type TwistKind = 'rushStart' | 'towers' | 'solid' | 'tall' | 'checker' | 'faster' | 'heart' | 'solidFast' | 'tallFast' | 'finale';

export interface Twist {
  kind: TwistKind;
  /** Short name, on the map and the stage card. */
  name: string;
  /** One line on the stage card: "The twist: …". */
  text: string;
}

export const TWISTS: Record<TwistKind, Twist> = {
  rushStart: { kind: 'rushStart', name: 'Sugar to start', text: 'Your Sugar Rush starts full. Make it count!' },
  towers: { kind: 'towers', name: 'Dueling Peaks', text: 'The Jellies are stacked in two tall peaks, facing off.' },
  solid: { kind: 'solid', name: 'Solid Drops', text: 'Every Drop is one flavor, both halves.' },
  tall: { kind: 'tall', name: 'Fizz tower', text: 'The Jellies are stacked higher than usual.' },
  checker: { kind: 'checker', name: 'Checkerboard', text: 'The Jellies sit on a checkerboard.' },
  faster: { kind: 'faster', name: 'Speed up', text: 'Everything falls a little faster.' },
  heart: { kind: 'heart', name: 'Sweetheart', text: 'The Jellies are packed into a big heart.' },
  solidFast: { kind: 'solidFast', name: 'Solid and speedy', text: 'One-flavor Drops, falling a little faster.' },
  tallFast: { kind: 'tallFast', name: 'Midnight tower', text: 'A tall stack of Jellies, falling a little faster.' },
  finale: { kind: 'finale', name: 'Grand finale', text: 'A tall stack, a full Sugar Rush, and the Journey\u2019s fastest Drops.' },
};

/** The twist of each world's special stage, world by world. */
const WORLD_TWIST: readonly TwistKind[] = ['rushStart', 'towers', 'solid', 'tall', 'checker', 'faster', 'heart', 'solidFast', 'tallFast', 'finale'];

/** Each world's speed (its special stage may go one faster). */
const WORLD_SPEED: readonly SpeedSetting[] = ['low', 'low', 'low', 'med', 'med', 'med', 'med', 'hi', 'hi', 'hi'];

const FASTER: Record<SpeedSetting, SpeedSetting> = { low: 'med', med: 'hi', hi: 'hi' };

/*
 * The Journey's pace (3.6+). Before, each world took its speed setting's gravity times the Endless level factor,
 * so it doubled from 3-3 to 4-1 (Slow to Medium) and reached 4× by World 8, and the speed-ups within a stage ran
 * on to 20–30 rows a second: past what people can play. Now the starting gravity climbs evenly, stage by stage,
 * from 1-1's to about what 6-2 started at before, the "faster" twists add a fifth, and a stage's own speed-ups
 * stop at SPEEDUP_MAX. The hover before a new Drop falls shortens evenly too, to what 6-2 had. The speed setting
 * still sets the score multiplier, so the bot-set star targets hold.
 */
export const JOURNEY_PACE_FIRST = 1.65;
export const JOURNEY_PACE_LAST = 4.67;
export const JOURNEY_PACE_FASTER = 1.2;
const HOVER_FIRST = 40;
const HOVER_LAST = 24;

export function journeyPace(index: number, fast: boolean): { rows: number; hover: number } {
  const k = index / (JOURNEY_STAGES - 1);
  const rows = JOURNEY_PACE_FIRST * (JOURNEY_PACE_LAST / JOURNEY_PACE_FIRST) ** k * (fast ? JOURNEY_PACE_FASTER : 1);
  return { rows: Math.round(rows * 100) / 100, hover: Math.round(HOVER_FIRST + (HOVER_LAST - HOVER_FIRST) * k) };
}

export interface JourneyStage {
  /** 0–29. */
  index: number;
  /** "1-1" … "10-3": what players see, and the scoreboard key. */
  id: string;
  /** 0–9, also the theme. */
  world: number;
  /** 0–2 in the world; 2 is the special stage. */
  stage: number;
  /** The Endless level whose rules it uses (Jelly count, timings, Toon Blobs from Level 5). */
  level: number;
  speed: SpeedSetting;
  seed: number;
  twist: Twist | null;
  /** The Toon Blobs it can earn, the same for everyone. */
  toon: ToonKind[] | null;
  /** Par in Drops for the efficiency bonus (the bot's Drop count plus 30%). */
  par: number;
  /** Score targets for ★★ and ★★★ (clearing it is ★). */
  targets: readonly [number, number];
  /** Starting gravity and spawn hover (3.6+, see journeyPace). */
  pace: { rows: number; hover: number };
}

export function journeyStage(index: number): JourneyStage {
  const i = Math.max(0, Math.min(JOURNEY_STAGES - 1, Math.floor(index)));
  const world = Math.floor(i / JOURNEY_STAGES_PER_WORLD);
  const stage = i % JOURNEY_STAGES_PER_WORLD;
  const level = i;
  const twist = stage === JOURNEY_STAGES_PER_WORLD - 1 ? TWISTS[WORLD_TWIST[world]] : null;
  const fast = twist && ['faster', 'solidFast', 'tallFast', 'finale'].includes(twist.kind);
  const tune = JOURNEY_TUNING[i];
  let toon: ToonKind[] | null = null;
  if (level >= TOON_MIN_LEVEL) {
    toon = [];
    for (let k = 0; toon.length < TOON_PER_LEVEL; k++) {
      const kind = TOON_KINDS[(i * TOON_PER_LEVEL + k) % TOON_KINDS.length];
      if (kind !== toon[toon.length - 1]) toon.push(kind);
    }
  }
  return {
    index: i,
    id: `${world + 1}-${stage + 1}`,
    world,
    stage,
    level,
    speed: fast ? FASTER[WORLD_SPEED[world]] : WORLD_SPEED[world],
    seed: tune.seed,
    twist,
    toon,
    par: tune.par,
    targets: [tune.two, tune.three],
    pace: journeyPace(i, !!fast),
  };
}

export const JOURNEY: readonly JourneyStage[] = Array.from({ length: JOURNEY_STAGES }, (_, i) => journeyStage(i));

/** The stage for an id like "4-3" (null if there's none). */
export function journeyById(id: string): JourneyStage | null {
  return JOURNEY.find((s) => s.id === id) ?? null;
}

/** Stars for a finished stage: 0 if it wasn't cleared. */
export function starsFor(s: JourneyStage, won: boolean, score: number): 0 | 1 | 2 | 3 {
  if (!won) return 0;
  return score >= s.targets[1] ? 3 : score >= s.targets[0] ? 2 : 1;
}

/** Stars needed to open each world (world 1 is open from the start). */
export function worldGate(world: number): number {
  return world <= 0 ? 0 : Math.round(world * JOURNEY_STAGES_PER_WORLD * 1.6);
}

function shapeFor(s: JourneyStage): LevelShape {
  const top = maxJellyRow(s.level);
  switch (s.twist?.kind) {
    case 'towers':
      return { top: 12, mask: (x) => x === 1 || x === 2 || x === 5 || x === 6 };
    case 'tall':
    case 'tallFast':
    case 'finale':
      // stacked higher, but never more than 56 Jellies: a full 84 up to row 14 leaves no room to play
      return { top: 13, count: Math.min(56, jellyCount(s.level)) };
    case 'checker':
      return { mask: (x, y) => (x + y) % 2 === 0, top: Math.min(13, top + 2) };
    case 'heart': {
      // a heart 8 wide and 10 tall, point down at the bottom
      const rows = ['...##...', '..####..', '.######.', '########', '########', '########', '########', '########', '.##..##.', '........'];
      return { top: 9, mask: (x, y) => rows[y]?.[x] === '#' };
    }
    default:
      return {};
  }
}

/** One-flavor Drops for the Solid twists: plenty for a whole stage, never the same flavor 4 times running. */
function solidDrops(seed: number): DropColors[] {
  const rng = new Rng(seed ^ 0x5011d);
  const out: DropColors[] = [];
  for (let n = 0; n < 400; n++) {
    let c = rng.int(3) as Color;
    if (n >= 3 && out.slice(-3).every((d) => d.a === c)) c = ((c + 1 + rng.int(2)) % 3) as Color;
    out.push({ a: c, b: c });
  }
  return out;
}

/** Everything to start a stage. */
export function journeyOptions(s: JourneyStage): GameOptions {
  const k = s.twist?.kind;
  const shape = shapeFor(s);
  const shaped = shape.mask || shape.top !== undefined;
  return {
    level: s.level,
    speed: s.speed,
    seed: s.seed,
    rush: true,
    rushMeter: k === 'rushStart' || k === 'finale' ? 1 : 0,
    toon: s.toon,
    finale: true,
    mercy: true,
    par: s.par,
    pace: s.pace,
    ...(shaped ? { board: generateLevel(s.level, s.seed, shape) } : {}),
    ...(k === 'solid' || k === 'solidFast' ? { scripted: solidDrops(s.seed) } : {}),
  };
}
