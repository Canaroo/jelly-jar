import type { GameOptions } from './game';
import { generateLevel, jellyCount, maxJellyRow, type LevelShape } from './levelgen';
import type { DropColors } from './randomizer';
import { Rng } from './rng';
import { TOON_KINDS, TOON_MIN_LEVEL } from './toon';
import type { Color, Gift, SpeedSetting, ToonKind } from './types';
import { JOURNEY_TUNING, JOURNEY_TUNING_ADDED, DUET_TUNING, MIRROR_TUNING, RAINBOW_TUNING } from './journeyTuning';
import { Board } from './board';
import { W } from './constants';
import type { FeelKind, KitchenRules } from './kitchen';
import { KITCHEN_STAGES, kitchenStage } from './kitchenPlans';
import { mixSeed } from './rng';
import { STAR_TARGETS } from './starTargets';
import type { Cell } from './types';

/**
 * Journey (2.0+): 10 worlds × 5 stages (3 before 3.24), one world per theme. Every stage is the same for every
 * player (a fixed seed, speed and layout), so its scores can be compared. x-1 is the easiest, each one after it a
 * step harder, and x-5 is a special stage with a twist. Stars: ★ for clearing it, ★★ and ★★★ for clearing it with
 * the stage's two score targets (set by a bot, sim/journey.sim.ts, and kept in journeyTuning.ts).
 *
 * 3.24: the 30 stages of the three-a-world Journey are kept exactly as they were (layout, seed, speed, par and star
 * targets), and two new ones are slotted into each world between them: old x-1, new, old x-2, new, old x-3 (the
 * special, now x-5). A new stage sits halfway between its neighbors in speed and Jelly count, so each step up is
 * about half what it was and the top stays where it was. Each stage keeps a stable `id` ("w-1".."w-3" for the old
 * ones, the same as before, "w-4" and "w-5" for the new ones) that saves, scoreboards and beaten flags use, so
 * nothing anyone earned moves; `label` is what players see, in play order.
 */
export const JOURNEY_WORLDS = 10;
export const JOURNEY_STAGES_PER_WORLD = 5;
export const JOURNEY_STAGES = JOURNEY_WORLDS * JOURNEY_STAGES_PER_WORLD;

/** The Journey before 3.24: 3 stages a world. Their numbers still drive the kept stages' pace and Toon Blobs. */
const OLD_PER_WORLD = 3;
const OLD_STAGES = JOURNEY_WORLDS * OLD_PER_WORLD;

/** What each slot of a world is: one of the world's old stages, or a new one between two of them. */
const SLOTS: readonly ({ old: number } | { after: number; n: number })[] = [{ old: 0 }, { after: 0, n: 0 }, { old: 1 }, { after: 1, n: 1 }, { old: 2 }];

export type TwistKind =
  | 'rushStart' | 'towers' | 'solid' | 'tall' | 'checker' | 'faster' | 'heart' | 'solidFast' | 'tallFast' | 'finale'
  // Rainbow Ribbon (3.33+)
  | 'stripes' | 'peakParade' | 'dropBudget' | 'chameleon' | 'relay'
  // Duet Hall's finale (4.3+)
  | 'trio'
  // Candy Kitchen Journey (4.4+)
  | 'headStart' | 'bowling' | 'fullShake' | 'bonbonBox' | 'grandKitchen'
  // the Candy Kitchen's world feels (4.7+)
  | FeelKind;

/** Chameleon Jellies shift every this many Drops. */
export const CHAMELEON_EVERY = 8;
/** Jars in a Ribbon Relay. */
export const RELAY_JARS = 3;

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
  stripes: { kind: 'stripes', name: 'Rainbow Stripes', text: 'The Jellies lie in rainbow stripes: no two of a flavor side by side.' },
  peakParade: { kind: 'peakParade', name: 'Peak Parade', text: 'Two tall peaks, and every Drop is one flavor.' },
  dropBudget: { kind: 'dropBudget', name: 'Drop Budget', text: 'Clear the jar within par Drops, or the stage ends.' },
  chameleon: { kind: 'chameleon', name: 'Chameleon Jellies', text: `Every ${CHAMELEON_EVERY} Drops, each Jelly turns the next flavor: red to blue to yellow.` },
  relay: { kind: 'relay', name: 'Ribbon Relay', text: 'Three jars, back to back, each with a full Sugar Rush. Clear all three.' },
  headStart: { kind: 'headStart', name: 'Head Start', text: 'Two Gumdrops are already in the jar. Bring them together!' },
  bowling: { kind: 'bowling', name: 'Bowling Night', text: 'A Jawbreaker is waiting in the corner. Line up your shot!' },
  fullShake: { kind: 'fullShake', name: 'Double Shake', text: 'Shake the Jar starts full. Pick your moment!' },
  bonbonBox: { kind: 'bonbonBox', name: 'Midnight Snack', text: 'A Bonbon is waiting in each corner. Make one more beside either!' },
  grandKitchen: { kind: 'grandKitchen', name: 'The Grand Finale', text: 'The tallest jar, a Jawbreaker ready to roll, and a full Shake the Jar.' },
  taffy: { kind: 'taffy', name: 'Stretchy Taffy', text: 'Candies stretch over a gap to reach each other.' },
  syrup: { kind: 'syrup', name: 'Syrup Pockets', text: 'Candy that touches syrup sticks there.' },
  chocolate: { kind: 'chocolate', name: 'Chocolate River', text: 'Candy drifts one step after every Drop.' },
  licorice: { kind: 'licorice', name: 'Licorice Ropes', text: 'Pop a match beside a rope to free its candy.' },
  trio: { kind: 'trio', name: 'The Grand Trio', text: 'Three jars, one score: you and two of your past selves. Every chain sends its gift to every jar after it.' },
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

/** The pace of old stage `old` (0–29, the three-a-world numbering), as it has been since 3.6. */
export function journeyPace(old: number, fast: boolean): { rows: number; hover: number } {
  const k = old / (OLD_STAGES - 1);
  const rows = JOURNEY_PACE_FIRST * (JOURNEY_PACE_LAST / JOURNEY_PACE_FIRST) ** k * (fast ? JOURNEY_PACE_FASTER : 1);
  return { rows: Math.round(rows * 100) / 100, hover: Math.round(HOVER_FIRST + (HOVER_LAST - HOVER_FIRST) * k) };
}

export interface JourneyStage {
  /** 0–49, in play order (Rainbow Ribbon's stages are 50–54, after them). */
  index: number;
  /** A Rainbow Ribbon stage (the secret world after the Journey; see RAINBOW). */
  rainbow?: boolean;
  /** A Mirror Manor stage (4.0+, the last secret world; see MIRROR): the Journey stage it reflects, 0–49. */
  mirrorOf?: number;
  /** A Duet Hall stage (4.3+; see DUET): its name, and its jars, played one after the other. */
  duet?: Duet;
  /** A Candy Kitchen Journey stage (4.4+; see kitchenStages.ts). */
  kitchen?: { jellies: number; top: number; rules: KitchenRules };
  /**
   * The stage's stable key: saves, scoreboards and beaten flags use it. "w-1".."w-3" are the stages of the
   * three-a-world Journey (the same keys as before 3.24), "w-4" and "w-5" the two added in 3.24.
   */
  id: string;
  /** "1-1" … "10-5": what players see, in play order ("M1-1" … "M10-5" in Mirror Manor). */
  label: string;
  /** 0–9, also the theme (10: Rainbow Ribbon). */
  world: number;
  /** 0–4 in the world; 4 is the special stage. */
  stage: number;
  /** Added in 3.24 (one of each world's x-2 and x-4). */
  added: boolean;
  /** The Endless level whose rules it uses (timings, Toon Blobs from Level 5, and the Jelly count unless `jellies`). */
  level: number;
  /** Jellies in the jar, for the added stages (halfway between their neighbors'). */
  jellies?: number;
  speed: SpeedSetting;
  seed: number;
  twist: Twist | null;
  /** The Toon Blobs it deals, the same for everyone (the list repeats: there's no cap since 3.24). */
  toon: ToonKind[] | null;
  /** Par in Drops for the efficiency bonus (the bot's Drop count plus 30%). */
  par: number;
  /** Score targets for ★★ and ★★★ (clearing it is ★). */
  targets: readonly [number, number];
  /** Starting gravity and spawn hover (3.6+, see journeyPace). */
  pace: { rows: number; hover: number };
}

const isFast = (t: Twist | null) => !!t && ['faster', 'solidFast', 'tallFast', 'finale'].includes(t.kind);
const isSolid = (k: TwistKind | undefined) => k === 'solid' || k === 'solidFast' || k === 'peakParade';

/** The Toon Blobs a stage deals: all six, in turn, starting at its own place (the first three as before 3.24). */
function toonsFor(level: number, base: number): ToonKind[] | null {
  if (level < TOON_MIN_LEVEL) return null;
  return Array.from({ length: TOON_KINDS.length }, (_, k) => TOON_KINDS[(base * 3 + k) % TOON_KINDS.length]);
}

export function journeyStage(index: number): JourneyStage {
  const i = Math.max(0, Math.min(JOURNEY_STAGES - 1, Math.floor(index)));
  const world = Math.floor(i / JOURNEY_STAGES_PER_WORLD);
  const stage = i % JOURNEY_STAGES_PER_WORLD;
  const slot = SLOTS[stage];
  const label = `${world + 1}-${stage + 1}`;
  if ('old' in slot) {
    const old = world * OLD_PER_WORLD + slot.old;
    const twist = slot.old === OLD_PER_WORLD - 1 ? TWISTS[WORLD_TWIST[world]] : null;
    const fast = isFast(twist);
    const tune = JOURNEY_TUNING[old];
    return {
      index: i,
      id: `${world + 1}-${slot.old + 1}`,
      label,
      world,
      stage,
      added: false,
      level: old,
      speed: fast ? FASTER[WORLD_SPEED[world]] : WORLD_SPEED[world],
      seed: tune.seed,
      twist,
      toon: toonsFor(old, old),
      par: tune.par,
      targets: STAR_TARGETS[`${world + 1}-${slot.old + 1}`] ?? [tune.two, tune.three],
      pace: journeyPace(old, fast),
    };
  }
  // an added stage: halfway between the old stages either side of it (the special's twist left out)
  const a = world * OLD_PER_WORLD + slot.after;
  const pa = journeyPace(a, false);
  const pb = journeyPace(a + 1, false);
  const n = world * 2 + slot.n;
  const tune = JOURNEY_TUNING_ADDED[n];
  return {
    index: i,
    id: `${world + 1}-${OLD_PER_WORLD + 1 + slot.n}`,
    label,
    world,
    stage,
    added: true,
    level: a,
    jellies: Math.round((jellyCount(a) + jellyCount(a + 1)) / 2),
    speed: WORLD_SPEED[world],
    seed: tune.seed,
    twist: null,
    toon: toonsFor(a, OLD_STAGES + n),
    par: tune.par,
    targets: STAR_TARGETS[`${world + 1}-${OLD_PER_WORLD + 1 + slot.n}`] ?? [tune.two, tune.three],
    pace: { rows: Math.round(((pa.rows + pb.rows) / 2) * 100) / 100, hover: Math.round((pa.hover + pb.hover) / 2) },
  };
}

export const JOURNEY: readonly JourneyStage[] = Array.from({ length: JOURNEY_STAGES }, (_, i) => journeyStage(i));

/*
 * Rainbow Ribbon (3.33+): the secret world after the Journey. It appears once 10-5 is cleared (Journey Champion), and
 * Journey stars open its stages one by one: R-1 at once, R-5 only with all 150. Five twists, all at Fast speed and a
 * notch quicker than 10-5. Its stars and scores are its own: they don't count toward the Journey's 150, the world
 * gates or the Champion titles. Keys and labels are both "R-1".."R-5".
 */
export const RAINBOW_WORLD = JOURNEY_WORLDS;
const RAINBOW_TWISTS: readonly TwistKind[] = ['stripes', 'peakParade', 'dropBudget', 'chameleon', 'relay'];
export const RAINBOW_STAGES = RAINBOW_TWISTS.length;
/** Journey stars needed to open each Rainbow stage (each also needs the one before it cleared). */
export const RAINBOW_GATES: readonly number[] = [0, 110, 125, 140, 150];
/** The Journey level whose timings it uses (10-5's) and its own starting pace (10-5 is 5.6 rows/s, hover 24). */
const RAINBOW_LEVEL = OLD_STAGES - 1;
const RAINBOW_PACE = { rows: 5.9, hover: 22 };

export function rainbowStage(n: number): JourneyStage {
  const k = Math.max(0, Math.min(RAINBOW_STAGES - 1, Math.floor(n)));
  const tune = RAINBOW_TUNING[k];
  return {
    index: JOURNEY_STAGES + k,
    rainbow: true,
    id: `R-${k + 1}`,
    label: `R-${k + 1}`,
    world: RAINBOW_WORLD,
    stage: k,
    added: false,
    level: RAINBOW_LEVEL,
    speed: 'hi',
    seed: tune.seed,
    twist: TWISTS[RAINBOW_TWISTS[k]],
    toon: toonsFor(RAINBOW_LEVEL, JOURNEY_STAGES + k),
    par: tune.par,
    targets: STAR_TARGETS[`R-${k + 1}`] ?? [tune.two, tune.three],
    pace: RAINBOW_PACE,
  };
}

export const RAINBOW: readonly JourneyStage[] = Array.from({ length: RAINBOW_STAGES }, (_, k) => rainbowStage(k));

/*
 * Mirror Manor (4.0+): the last secret world, an enchanted house of mirrors that appears once R-5 is cleared
 * (Rainbow Legend). It is the whole Journey again, all 50 stages, seen in a mirror: each jar's Jellies are flipped
 * left to right AND upside down (the Sweetheart is an upside-down heart), red and blue Jellies swap flavors, and the
 * Drops come in a new order, so an old solution doesn't work. Nothing is Slow: it starts at Medium, at about 4-1's
 * pace, and climbs evenly to 10-5's, the Journey's fastest. The Toon Blobs come in the reverse order.
 * Its stars are its own (out of 150), and its worlds open on them the way the Journey's do. Keys are "M" and the
 * Journey stage's key ("M6-3"), labels "M" and its label ("M6-5").
 */
export const MIRROR_STAGES = JOURNEY_STAGES;
/** Index of the first Mirror stage in ALL_STAGES (after the Journey and Rainbow Ribbon). */
export const MIRROR_FIRST = JOURNEY_STAGES + RAINBOW_STAGES;
const MIRROR_FROM = journeyPace(9, false); // 4-1's pace
const MIRROR_TO = journeyPace(OLD_STAGES - 1, false);
const MIRROR_CAP = journeyPace(OLD_STAGES - 1, true).rows; // 10-5's, the fastest in the Journey

/** A Mirror stage's starting pace: Medium-and-up from 4-1's to 10-5's, a fifth faster on the "faster" twists (never past 10-5). */
export function mirrorPace(n: number, fast: boolean): { rows: number; hover: number } {
  const k = n / (MIRROR_STAGES - 1);
  const rows = Math.min(MIRROR_CAP, MIRROR_FROM.rows * (MIRROR_TO.rows / MIRROR_FROM.rows) ** k * (fast ? JOURNEY_PACE_FASTER : 1));
  return { rows: Math.round(rows * 100) / 100, hover: Math.round(MIRROR_FROM.hover + (MIRROR_TO.hover - MIRROR_FROM.hover) * k) };
}

export function mirrorStage(n: number): JourneyStage {
  const k = Math.max(0, Math.min(MIRROR_STAGES - 1, Math.floor(n)));
  const o = JOURNEY[k];
  const tune = MIRROR_TUNING[k];
  const id = `M${o.id}`;
  return {
    ...o,
    index: MIRROR_FIRST + k,
    mirrorOf: k,
    id,
    label: `M${o.label}`,
    speed: o.speed === 'low' ? 'med' : o.speed,
    seed: tune.seed,
    // the Sweetheart says what the mirror did to it
    twist: o.twist?.kind === 'heart' ? { ...o.twist, text: 'The Jellies are packed into a big heart, turned upside down.' } : o.twist,
    toon: o.toon ? [...o.toon].reverse() : null,
    par: tune.par,
    targets: STAR_TARGETS[id] ?? [tune.two, tune.three],
    pace: mirrorPace(k, isFast(o.twist)),
  };
}

export const MIRROR: readonly JourneyStage[] = Array.from({ length: MIRROR_STAGES }, (_, k) => mirrorStage(k));

/*
 * Duet Hall (4.3+): past Mirror Manor. Once M10-5 is cleared your reflection steps out of the glass and plays with
 * you. A Duet is two jars played one after the other, for one score. Every chain (2 pops or more) in the first jar
 * becomes a gift: a loose half of the color of its last pop, which falls into the same column of the second jar just
 * before the same Drop. So the first jar is also a plan for the second. Gifts go by Drop number, never by the clock.
 * Ten Duets, then a finale with three jars. Each stage opens once the one before it is cleared; there are no star
 * gates. Its stars (out of 33) are its own. Keys and labels are both "D-1".."D-11".
 */
export interface DuetJar {
  /** The jar's layout or rule, borrowed from the Journey's twists (null: a plain jar). */
  kind: TwistKind | null;
  /** Jellies, for a jar with no layout of its own. */
  jellies?: number;
  /** This jar is the first jar seen in the mirror (its own Drops). */
  reflects?: boolean;
  /** Upside down and flipped, from its own seed. */
  flip?: boolean;
  seed: number;
  par: number;
}
export interface Duet {
  name: string;
  /** One line on the cards. */
  text: string;
  jars: readonly DuetJar[];
}
type JarPlan = Omit<DuetJar, 'seed' | 'par'>;
const DUET_PLANS: readonly { name: string; text: string; jars: readonly JarPlan[] }[] = [
  { name: 'First Dance', text: 'Two easy jars, to learn the steps.', jars: [{ kind: null, jellies: 28 }, { kind: null, jellies: 32 }] },
  { name: 'Peak to Peak', text: 'Two tall peaks in each jar.', jars: [{ kind: 'towers' }, { kind: 'towers' }] },
  { name: 'Checkmates', text: 'Both jars sit on a checkerboard.', jars: [{ kind: 'checker' }, { kind: 'checker' }] },
  { name: 'Sweethearts', text: 'A heart, then its upside-down half.', jars: [{ kind: 'heart' }, { kind: 'heart', flip: true }] },
  { name: 'Sugar for Two', text: 'Each jar starts with a full Sugar Rush.', jars: [{ kind: 'rushStart', jellies: 44 }, { kind: 'rushStart', jellies: 48 }] },
  { name: 'Costume Change', text: `Jar B's Jellies turn the next flavor every ${CHAMELEON_EVERY} Drops.`, jars: [{ kind: null, jellies: 40 }, { kind: 'chameleon' }] },
  { name: 'Solid Partners', text: 'Every Drop is one flavor, in both jars.', jars: [{ kind: 'solid', jellies: 40 }, { kind: 'solid', jellies: 44 }] },
  { name: 'Rainbow Waltz', text: 'Rainbow stripes, twice around the floor.', jars: [{ kind: 'stripes' }, { kind: 'stripes' }] },
  { name: 'Opposites Attract', text: 'A tall jar, then the same jar in the mirror.', jars: [{ kind: 'tall' }, { kind: 'tall', reflects: true }] },
  { name: 'The Last Dance', text: 'A tall stack, then two peaks with one-flavor Drops.', jars: [{ kind: 'tall' }, { kind: 'peakParade' }] },
  { name: 'The Grand Trio', text: TWISTS.trio.text, jars: [{ kind: 'rushStart', jellies: 44 }, { kind: 'heart' }, { kind: 'finale' }] },
];
export const DUET_STAGES = DUET_PLANS.length;
export const DUET_WORLD = RAINBOW_WORLD + 1;
/** Index of the first Duet stage in ALL_STAGES (after Mirror Manor). */
export const DUET_FIRST = MIRROR_FIRST + MIRROR_STAGES;
/** Journey level whose rules each Duet uses (timings, Jelly counts): 5-3's up to 10-5's. */
const duetLevel = (k: number) => Math.round(13 + ((OLD_STAGES - 1 - 13) * k) / (DUET_STAGES - 1));

export function duetStage(n: number): JourneyStage {
  const k = Math.max(0, Math.min(DUET_STAGES - 1, Math.floor(n)));
  const plan = DUET_PLANS[k];
  const tune = DUET_TUNING[k];
  const level = duetLevel(k);
  const id = `D-${k + 1}`;
  return {
    index: DUET_FIRST + k,
    duet: { name: plan.name, text: plan.text, jars: plan.jars.map((j, i) => ({ ...j, seed: tune.jars[i].seed, par: tune.jars[i].par })) },
    id,
    label: id,
    world: DUET_WORLD,
    stage: k,
    added: false,
    level,
    speed: k < 5 ? 'med' : 'hi',
    seed: tune.jars[0].seed,
    twist: k === DUET_STAGES - 1 ? TWISTS.trio : null,
    toon: toonsFor(level, DUET_FIRST + k),
    par: tune.jars.reduce((a, j) => a + j.par, 0),
    targets: STAR_TARGETS[id] ?? [tune.two, tune.three],
    pace: journeyPace(level, false),
  };
}

export const DUET: readonly JourneyStage[] = Array.from({ length: DUET_STAGES }, (_, k) => duetStage(k));

/** Duet Hall is there to see: Mirror Manor's last stage has been cleared. */
export function duetRevealed(cleared: (id: string) => boolean): boolean {
  return cleared(MIRROR[MIRROR.length - 1].id);
}

/** "A", "B", "C": what players call a Duet's jars. */
export const jarName = (jar: number): string => 'ABC'[jar] ?? '?';

/** Everything to start jar `jar` (0-based) of a Duet, with the gifts the jars before it made. */
export function duetOptions(s: JourneyStage, jar: number, gifts: readonly Gift[] = []): GameOptions {
  const jars = s.duet!.jars;
  const j = jars[jar];
  const asStage = (d: DuetJar): JourneyStage => ({ ...s, duet: undefined, twist: d.kind ? TWISTS[d.kind] : null, jellies: d.jellies, seed: d.seed, par: d.par });
  const base = journeyOptions(asStage(j));
  const from = j.reflects ? jars[0] : j;
  const board = () => {
    const o = journeyOptions(asStage(from));
    return mirrorBoard(o.board ?? generateLevel(s.level, mixSeed(from.seed, s.level)));
  };
  return { ...base, ...(j.reflects || j.flip ? { board: board() } : {}), gifts };
}

/** Index of the first Candy Kitchen stage in ALL_STAGES (4.4+). */
export const KITCHEN_FIRST = DUET_FIRST + DUET_STAGES;
export const KITCHEN: readonly JourneyStage[] = Array.from({ length: KITCHEN_STAGES }, (_, n) => kitchenStage(n, KITCHEN_FIRST, TWISTS));

/** Every stage there is, by index: the Journey's 50, Rainbow Ribbon's 5, Mirror Manor's 50, Duet Hall's 11, then the Candy Kitchen's 50. */
export const ALL_STAGES: readonly JourneyStage[] = [...JOURNEY, ...RAINBOW, ...MIRROR, ...DUET, ...KITCHEN];

/** Mirror Manor is there to see: Rainbow Ribbon's last stage has been cleared (Rainbow Legend). */
export function mirrorRevealed(cleared: (id: string) => boolean): boolean {
  return cleared(RAINBOW[RAINBOW.length - 1].id);
}

/** The red and blue Jellies trade flavors in the mirror (yellow stays yellow). */
const MIRROR_COLOR: readonly Color[] = [1, 0, 2] as Color[];

/**
 * A jar seen in the mirror: every Jelly moved to the other side (x → 7 − x) and turned upside down within the rows
 * the Jellies take up (the lowest stays on the floor, the highest becomes the floor), red and blue swapped.
 */
export function mirrorBoard(b: Board): Board {
  let top = 0;
  b.cells.forEach((c, i) => {
    if (c) top = Math.max(top, Math.floor(i / W));
  });
  const out = new Board();
  for (let y = 0; y <= top; y++)
    for (let x = 0; x < W; x++) {
      const c = b.get(x, y);
      if (c) out.set(W - 1 - x, top - y, { ...c, color: c.kind === 'jelly' ? MIRROR_COLOR[c.color] : c.color });
    }
  return out;
}

/** Rainbow Ribbon is there to see: the Journey's last stage has been cleared. */
export function rainbowRevealed(cleared: (id: string) => boolean): boolean {
  return cleared(JOURNEY[JOURNEY.length - 1].id);
}

/** Rainbow stage k (0–4) can be played: the world is revealed, the star gate is met, and the stage before it is cleared. */
export function rainbowOpen(k: number, journeyStars: number, cleared: (id: string) => boolean): boolean {
  if (!rainbowRevealed(cleared)) return false;
  if (k > 0 && !cleared(RAINBOW[k - 1].id)) return false;
  return journeyStars >= RAINBOW_GATES[k];
}

/** The stage for a stable key like "4-3" or "R-2" (null if there's none). */
export function journeyById(id: string): JourneyStage | null {
  return ALL_STAGES.find((s) => s.id === id) ?? null;
}

/** The stage players know as a label like "4-5" (null if there's none). */
export function journeyByLabel(label: string): JourneyStage | null {
  return ALL_STAGES.find((s) => s.label === label) ?? null;
}

/** What players call the stage with key `id` ("4-3" → "4-5"); the key itself if there's no such stage. */
export const stageLabelOf = (id: string): string => journeyById(id)?.label ?? id;

/**
 * Stars for a finished stage: 0 if it wasn't cleared. In the Candy Kitchen ★★★ takes its score within par Drops (4.7+):
 * on score alone, play that never thought about candy got it on 3 clears in 4.
 */
export function starsFor(s: JourneyStage, won: boolean, score: number, drops = Infinity): 0 | 1 | 2 | 3 {
  if (!won) return 0;
  return score >= s.targets[1] && (!s.kitchen || drops <= s.par) ? 3 : score >= s.targets[0] ? 2 : 1;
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
    case 'stripes':
      // diagonal stripes of the three flavors: never two of a flavor side by side, or one on another
      return { top: 11, count: 60, color: (x, y) => ((x + y) % 3) as Color };
    case 'peakParade':
      return { top: 12, mask: (x) => x === 1 || x === 2 || x === 5 || x === 6 };
    case 'dropBudget':
    case 'chameleon':
      return { top: 11, count: 52 };
    case 'relay':
      return { top: 9, count: 30 };
    case 'checker':
      return { mask: (x, y) => (x + y) % 2 === 0, top: Math.min(13, top + 2) };
    case 'heart': {
      // a heart 8 wide and 10 tall, point down at the bottom
      const rows = ['...##...', '..####..', '.######.', '########', '########', '########', '########', '########', '.##..##.', '........'];
      return { top: 9, mask: (x, y) => rows[y]?.[x] === '#' };
    }
    default:
      return s.jellies !== undefined ? { count: s.jellies } : {};
  }
}

/** One-flavor Drops for the Solid twists: plenty for a whole stage, never the same flavor 4 times running. */
export function solidDrops(seed: number): DropColors[] {
  const rng = new Rng(seed ^ 0x5011d);
  const out: DropColors[] = [];
  for (let n = 0; n < 400; n++) {
    let c = rng.int(3) as Color;
    if (n >= 3 && out.slice(-3).every((d) => d.a === c)) c = ((c + 1 + rng.int(2)) % 3) as Color;
    out.push({ a: c, b: c });
  }
  return out;
}

/** A Ribbon Relay's second and third jars: the same shape, each from its own seed. */
function relayJars(s: JourneyStage, shape: LevelShape): (Cell | null)[][] {
  return Array.from({ length: RELAY_JARS - 1 }, (_, j) => generateLevel(s.level, s.seed + 7919 * (j + 1), shape).cells.slice());
}

/** Everything to start a stage. */
export function journeyOptions(s: JourneyStage): GameOptions {
  if (s.mirrorOf !== undefined) {
    // the Journey stage's own jar, from its own seed, in the mirror; everything else (Drops, pace) is the Mirror stage's
    const o = JOURNEY[s.mirrorOf];
    const base = journeyOptions(o);
    const board = mirrorBoard(base.board ?? generateLevel(o.level, mixSeed(o.seed, o.level)));
    return {
      ...base,
      speed: s.speed,
      seed: s.seed,
      toon: s.toon,
      par: s.par,
      pace: s.pace,
      board,
      ...(isSolid(o.twist?.kind) ? { scripted: solidDrops(s.seed) } : {}),
    };
  }
  const k = s.twist?.kind;
  const shape = shapeFor(s);
  const shaped = shape.mask || shape.top !== undefined || shape.count !== undefined;
  return {
    level: s.level,
    speed: s.speed,
    seed: s.seed,
    rush: true,
    rushMeter: k === 'rushStart' || k === 'finale' || k === 'relay' ? 1 : 0,
    toon: s.toon,
    finale: true,
    mercy: true,
    par: s.par,
    pace: s.pace,
    ...(shaped ? { board: generateLevel(s.level, s.seed, shape) } : {}),
    ...(isSolid(k) ? { scripted: solidDrops(s.seed) } : {}),
    ...(k === 'dropBudget' && s.par ? { dropLimit: s.par } : {}),
    ...(k === 'chameleon' ? { chameleon: CHAMELEON_EVERY } : {}),
    ...(k === 'relay' ? { relay: relayJars(s, shape), relayRush: true } : {}),
  };
}
