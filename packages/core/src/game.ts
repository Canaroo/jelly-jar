import { Board } from './board';
import {
  CLEAR_FRAMES,
  CHAMELEON_FRAMES,
  RELAY_FRAMES,
  FINALE_FRAMES,
  DANGER_ROW,
  FALL_FRAMES,
  FPS,
  H,
  MERCY_JELLIES,
  CLEAN_MAX,
  CLEAN_POINTS,
  PAR_BASE,
  PAR_CAP,
  PAR_PER_JELLY,
  PAR_POINTS,
  MERCY_WINDOW,
  INPUT_BUFFER_FRAMES,
  LOCK_DELAY_FRAMES,
  LOCK_DELAY_MIN_FRAMES,
  LATE_LEVEL,
  HARD_DROP_GRACE_FRAMES,
  MAX_GRAVITY,
  GUIDE_GRAVITY,
  GUIDE_WAIT_FRAMES,
  OVERTIME_GUIDE_WAIT_FRAMES,
  MAX_LOCK_RESETS,
  PIECES_PER_SPEEDUP,
  QUICK_TURN_FRAMES,
  SOFT_DROP_MULT,
  SPAWN_X,
  SPAWN_Y,
  SPEEDS,
  SPEEDUP_FACTOR,
  SPEEDUP_MAX,
  LEVEL_SPEED_MAX,
  LEVEL_SPEED_STEP,
  W,
  OVERTIME_HOVER_FRAMES,
  SPAWN_HOVER_FRAMES,
  HOVER_MIN_SHARE,
  RUSH_COOLDOWN_DROPS,
  JELLY_DOUBLINGS,
  JELLY_POINTS,
  TOON_CELL_POINTS,
  sugarCrashBase,
  SHAKE_FROM_Y,
  SHAKE_MIN_POPS,
  RUSH_FRAMES,
  RUSH_GRAVITY,
  RUSH_POP_LOCK_FRAMES,
  RUSH_PER_CHAIN,
  RUSH_PER_JELLY,
  RUSH_PER_LINE,
  RUSH_RUN,
  RUSH_SCORE_MULT,
  GIFT_MAX_Y,
} from './constants';
import { buildAttack, placeGarbage } from './garbage';
import { generateLevel } from './levelgen';
import { clearCells, findMatches } from './match';
import { stepGravity } from './gravity';
import { hardDropTarget, lockDrop, quickTurn, tryRotate, tryShift } from './piece';
import { DropQueue, type DropColors, type DropQueueSnapshot } from './randomizer';
import { Rng, mixSeed } from './rng';
import type { MatchLine } from './match';
import {
  CANDY_CHAIN_MAX, CANDY_POINTS, bitePoints, feast, ORDER_MULT, REST_FRAMES, SHIP_FRAMES, RATTLE_FRAMES, RATTLE_PER_MATCH, RATTLE_PER_MERGE,
  applyShove, candies, candyCells, candyGravity, flowStep, untie, findRoll, rollOn, slipStep, rollLength, rollTime, findMerge, findOrder, gumdropSpots, sweetLines, putCandy,
  type Candy, type Feel, type KitchenRules, type Merge, type Order, type OrderSize,
} from './kitchen';
import {
  TICK_HOVER_DROPS,
  TICK_HOVER_FRAMES,
  TICK_RUSH_FRAMES,
  TICK_RUSH_METER,
  TOON_AFTER_FRAMES,
  TOON_ENTRY_FRAMES,
  TOON_FALL_FRAMES,
  TOON_FIRE_FRAMES,
  TOON_QUICK_FIRE_FRAMES,
  TOON_MIN_LEVEL,
  TOON_RUN,
  TOON_RUSH_RUN,
  TOON_SKIP_FROM,
  copyCatRepaint,
  findToon,
  pickToonColumn,
  toonPower,
  toonTrigger,
  unlinkAll,
  squishLandings,
} from './toon';
import type { ActiveDrop, Attack, Cell, Cmd, Color, FrameInput, Pos, SpeedSetting, ToonKind, Gift } from './types';

export type Phase = 'falling' | 'clearing' | 'settling' | 'won' | 'lost';

export type GameEvent =
  | { type: 'spawn' }
  | { type: 'move' }
  /** A sideways move was blocked by a wall or the stack (presentation only). */
  | { type: 'bump'; dir: -1 | 1 }
  | { type: 'rotate'; quick: boolean }
  | { type: 'hardDrop'; rows: number }
  | { type: 'lock'; cells: Pos[] }
  /** `points`: what this step scored (already added to the score). */
  | { type: 'clear'; cells: Pos[]; lines: number; chain: number; jellies: number; points: number; finale?: boolean }
  | { type: 'pop'; cells: PoppedCell[] }
  | { type: 'fall' }
  /** Hold to guide: the Drop reached the finger and is waiting there (3.16+). */
  | { type: 'guideWait' }
  | { type: 'settled' }
  | { type: 'attack'; attack: Attack }
  | { type: 'garbageIn'; cells: Pos[] }
  | { type: 'speedUp'; step: number }
  /** Sugar Rush: the meter just filled. */
  | { type: 'rushReady' }
  | { type: 'rushStart' }
  | { type: 'rushEnd' }
  /** The meter finished recharging after a Rush and can fill again (Dizzy-Tick cutting it short says so on tickBoost instead). */
  | { type: 'rushRecharged' }
  /** Sugar Crash: the Rush just ended and its pops were paid out as one bonus (already added to the score). */
  | { type: 'sugarCrash'; pops: number; bonus: number }
  /** Sugar Shake: a big enough Crash earned the run's rescue (Endless). */
  | { type: 'shakeEarned' }
  /** Sugar Shake used: the jar was full, so these loose halves melted away and play goes on. */
  | { type: 'shake'; cells: Pos[] }
  /** Toon Blobs: earned by this cycle's chain; appears at the jar mouth; goes off. */
  | { type: 'toonEarned'; kind: ToonKind }
  | { type: 'toonIn'; kind: ToonKind; x: number; y: number }
  /** The parachuting Toon Blob was steered a column over (2.0+), or sent straight down. */
  | { type: 'toonMove'; x: number; y: number; dir: -1 | 1 }
  | { type: 'toonDrop' }
  /** `repainted`: cells Copy-Cat turned to the trigger color just now (empty for the others). */
  | { type: 'toonFire'; kind: ToonKind; x: number; y: number; color: Color; trigger: Pos[]; cells: Pos[]; repainted: (Pos & { was: Color })[] }
  /** Squish-O's slam: every Drop pair in the jar came apart (`pairs` of them), so loose halves fall into the gaps. */
  | { type: 'squished'; pairs: number }
  /** Squish-O's slam is over: everything that dropped has landed (`cells`, where they landed; `rows`, the longest drop). */
  | { type: 'squishLand'; cells: Pos[]; rows: number }
  /** Dizzy-Tick's boost: Sugar Rush meter added, or seconds added to a running Rush. */
  | { type: 'tickBoost'; meter: number; seconds: number; recharged: boolean }
  /** Efficiency bonus (2.0+), paid just before `won`: Drops under par, and a clean jar. */
  | {
      type: 'levelBonus'; drops: number; par: number; speedBonus: number; clean: boolean; cleanBonus: number; left: number;
      /** 3.5+: this level's Rush ×2 extra, Sugar Crash total, its pops, Rushes ended, and a full meter left unused. */
      rushExtra: number; crashBonus: number; crashPops: number; crashes: number; rushLeft: boolean;
    }
  /** Rainbow Ribbon's Chameleon Jellies: every Jelly just moved to the next flavor (`cells`, where they are). */
  | { type: 'chameleon'; cells: Pos[] }
  /** Rainbow Ribbon's Relay: a jar was cleared and jar `jar` (1-based) of `of` dropped in. */
  | { type: 'relayJar'; jar: number; of: number }
  /** Duet: gifts from an earlier jar just dropped in (`cells`), or found no room in their column (`missed`). */
  | { type: 'giftIn'; cells: Pos[]; missed: Gift[] }
  /** Candy Kitchen: a match left these Gumdrops. */
  | { type: 'candyMade'; candies: Candy[] }
  /** Two candies are merging (`into`: null for a Grand Pop), gobbling `gobbled` (`jellies` of them Jellies). */
  | { type: 'candyMerge'; a: Candy; b: Candy; into: Candy | null; gobbled: Pos[]; jellies: number; chain: number; points: number }
  | { type: 'orderFilled'; candy: Candy | null; order: number; left: number; points: number }
  /** Licorice Lane: a match undid a rope, and these candies are free. */
  | { type: 'untied'; candies: Candy[] }
  /** Chocolate Falls: the candy slid one column along. */
  | { type: 'flow'; dir: -1 | 1 }
  /** Shake the Jar (Candy Kitchen): its meter is full; the jar is being shaken (a `squishLand` follows). */
  | { type: 'rattleReady' }
  /** A Jawbreaker sets off rolling, and comes to a stop at `candy`. */
  | { type: 'roll'; id: number; dir: -1 | 1; columns: number }
  /** It rolled over these (`n` Jellies so far on this roll) entering its `step`th column. */
  | { type: 'flatten'; cells: PoppedCell[]; n: number; step: number }
  | { type: 'rollEnd'; candy: Candy; dir: -1 | 1; jellies: number; points: number }
  | { type: 'rattle' }
  | { type: 'won' }
  /** `outOfDrops`: a Drop Budget stage ran out of Drops (the jar didn't overflow). */
  | { type: 'lost'; outOfDrops?: boolean };

export interface PoppedCell {
  x: number;
  y: number;
  color: Color;
  kind: 'jelly' | 'half';
  toon?: ToonKind;
  /** The Candy Kitchen: it was this Gumdrop (its id). */
  candy?: number;
}

export interface GameOptions {
  level: number;
  speed: SpeedSetting;
  seed: number;
  /** Override the generated layout (tests, puzzles). */
  board?: Board;
  /** Drops served before the seeded sequence (tests, tutorials). */
  scripted?: DropColors[];
  /** Sugar Rush on (solo). Off by default, and in versus. */
  rush?: boolean;
  /** Meter carried over from the previous level of the run, 0→1. */
  rushMeter?: number;
  /** Drops left before the meter can fill again, carried over from the previous level of the run. */
  rushCooldown?: number;
  /**
   * Solo, Level 5+: the Toon Blobs this level deals, in order (null/omitted: none). There's no cap on how many a
   * level earns (3.24+): the list repeats from the start. A repeat of the one before it is skipped (and a last one
   * that matches the first is dropped), so the same blob never comes twice in a row.
   */
  toon?: ToonKind | readonly ToonKind[] | null;
  /** Endless: a big Sugar Crash can earn a Sugar Shake, the run's one rescue. Off in Journey and versus. */
  shake?: boolean;
  /** Endless: a Shake earned on an earlier level of the run and not used yet. */
  shakeHeld?: boolean;
  /** Endless: this run has already used its Shake. */
  shakeUsed?: boolean;
  /**
   * Solo (2.0+): the level's par in Drops for the efficiency bonus (true: Endless's, from the Jelly count;
   * a number: Journey's). Omitted: no bonus (versus).
   */
  par?: number | boolean;
  /** Solo (2.0+): last-Jelly mercy (see Game.mercy). Off in versus, where both players share one Drop sequence. */
  mercy?: boolean;
  /** Solo: the pop that clears the last Jellies is a slow final bow (FINALE_FRAMES). Off in versus, where every frame counts. */
  finale?: boolean;
  /**
   * Journey (3.6+): the stage's own starting gravity (rows/s) and spawn hover (frames), in place of the speed
   * setting's base × the level's factor. The speed setting still sets the score multiplier and the top speed.
   */
  pace?: { rows: number; hover: number };
  /** Rainbow Ribbon's Drop Budget: the stage is lost once this many Drops have set with Jellies left (0/omitted: no limit). */
  dropLimit?: number;
  /** Rainbow Ribbon's Chameleon Jellies: every this many Drops, each Jelly moves to the next flavor (0/omitted: never). */
  chameleon?: number;
  /**
   * Rainbow Ribbon's Relay: the jars that follow this one, as board cells. Clearing a jar drops the next one straight
   * in (the jar is emptied first); the stage is won when the last is cleared. Par and score run over all of them.
   */
  relay?: (Cell | null)[][];
  /** Relay: each new jar starts with a full Sugar Rush meter. */
  relayRush?: boolean;
  /** Duet (4.3+): gifts on their way from the jars played before this one. Each lands just before its Drop comes in. */
  gifts?: readonly Gift[];
  /** The Candy Kitchen (4.4+): matches become candy, and growing candy eats Jellies (see kitchen.ts). */
  kitchen?: KitchenRules;
}

/** Bumped when the saved shape changes; an older save is dropped instead of loaded wrongly. */
export const SNAPSHOT_VERSION = 1;

/**
 * A game frozen mid-level, as plain JSON: board, falling Drop, timers, score, Sugar Rush, Toon Blobs
 * and the random streams' positions, so a restored game carries on exactly (same Drops to come).
 */
export interface GameSnapshot {
  v: number;
  /** Every plain field of the Game (public and private), by name. */
  fields: Record<string, unknown>;
  cells: (Cell | null)[];
  queue: DropQueueSnapshot;
  garbageRng: number;
  toonRng: number;
}

/** Fields not copied as plain data: rebuilt (board, queue, random streams) or per-step scratch (events). */
const SNAPSHOT_SKIP = new Set(['board', 'queue', 'garbageRng', 'toonRng', 'events']);

/** Endless's par for the efficiency bonus: PAR_BASE + PAR_PER_JELLY Drops a Jelly. */
export function endlessPar(jellies: number): number {
  return Math.round(PAR_BASE + PAR_PER_JELLY * jellies);
}

/** How far into the level-scaled timings a level is: 0 on Level 1, 1 from Level 20 on. */
const lateness = (level: number) => Math.min(1, Math.max(0, level) / LATE_LEVEL);

/** Frames a new Drop hovers at the top: evenly shorter each level, down to HOVER_MIN_SHARE of the speed's base by Level 20. */
export function spawnHoverFrames(speed: SpeedSetting, level: number): number {
  const base = SPAWN_HOVER_FRAMES[speed];
  return base - Math.round(base * (1 - HOVER_MIN_SHARE) * lateness(level));
}

/** Frames of landing grace before a Drop sets: 0.8 s on Level 1, evenly down to 0.5 s by Level 20 (1.40+). */
export function lockDelayFrames(level: number): number {
  return LOCK_DELAY_FRAMES - Math.round((LOCK_DELAY_FRAMES - LOCK_DELAY_MIN_FRAMES) * lateness(level));
}

/** Frames a guided Drop waits at the finger (hold to guide, 3.16+): 0.6 s on Level 1, evenly down to 60% by Level 20. */
export function guideWaitFrames(level: number): number {
  return GUIDE_WAIT_FRAMES - Math.round(GUIDE_WAIT_FRAMES * (1 - HOVER_MIN_SHARE) * lateness(level));
}

export function levelSpeedFactor(level: number): number {
  return Math.min(LEVEL_SPEED_MAX, 1 + LEVEL_SPEED_STEP * Math.max(0, level));
}

/**
 * Deterministic single-board simulation. Call step() exactly once per 1/60 s frame.
 * It knows nothing about rendering: the client reads state + the events step() returns.
 */
export class Game {
  readonly level: number;
  readonly speed: SpeedSetting;
  readonly board: Board;
  phase: Phase = 'settling';
  active: ActiveDrop | null = null;
  frame = 0;
  score = 0;
  jellies: number;
  /** Jellies the jar started with (a Relay's current jar, once one has dropped in). */
  startJellies: number;
  piecesLocked = 0;
  speedStep = 0;
  /** Lines (by color) cleared so far in the current Drop cycle. */
  cycleLines: Color[] = [];
  chain = 0;
  clearingCells: Pos[] = [];
  /** Attacks waiting to drop on this board (shown as Warning Droplets). */
  pendingGarbage: Attack[] = [];
  /** Attacks this board produced; a match host drains this and forwards them. */
  outgoing: Attack[] = [];
  /** Versus overtime: gravity is lifted to at least Hi speed so stalemates end. */
  overtime = false;
  /** Sugar Rush is part of this game (solo only). */
  readonly rushEnabled: boolean;
  /** Sugar Rush meter, 0→1; full means a Rush is ready to use. */
  rushMeter = 0;
  /** Drops left before the meter can fill again after a Rush (0 = it can fill). */
  rushCooldown = 0;
  /** Frames left in the current Rush (0 = not rushing). */
  rushFrames = 0;
  /** Cells popped during the current Rush, paid out by the Sugar Crash when it ends. */
  rushPops = 0;
  /** This level's points from Rush and Crash (3.5+, for the result card): what the Rush's ×2 added, the Sugar
   * Crash bonuses, the pops they paid for, and how many Rushes ended. */
  rushExtra = 0;
  crashBonus = 0;
  crashPops = 0;
  crashes = 0;
  /** Sugar Shake is part of this game (Endless). */
  readonly shakeEnabled: boolean;
  /** A Shake is waiting to rescue the next overflow. */
  shakeHeld = false;
  /** The run's Shake has been used. */
  shakeUsed = false;
  /** The Toon Blobs this level can earn, in order (empty: none here). */
  readonly toonKinds: readonly ToonKind[];
  /** How many this level has earned so far (no cap since 3.24). */
  toonsEarned = 0;
  /** A free combo has been let pass since the second blob went off; the next one earns the third (see TOON_SKIP_FROM). */
  toonSkipped = false;
  /** Dizzy-Tick: Drops still to hover until dropped, counting the current one if it is one of them. */
  tickHover = 0;
  /** The current Drop is a Dizzy-Tick hover Drop. */
  tickDrop = false;
  /** Bumped on any visual change, so renderers can skip redundant redraws. */
  version = 0;
  /** Drop Budget: Drops allowed (0 = no limit). */
  dropLimit = 0;
  /** Drop Budget: the stage was lost by running out of Drops. */
  outOfDrops = false;
  /** Chameleon Jellies: shift every this many Drops (0 = never), and the Drop count of the last shift. */
  chameleonEvery = 0;
  private chameleonAt = 0;
  /** Relay: the jars still to come (cells), how many there are in all, and which one (1-based) is in play. */
  relayJars: (Cell | null)[][] = [];
  relayOf = 1;
  relayJar = 1;
  relayRush = false;
  /** Duet: gifts still to come, soonest first; how many landed; and the ones this jar's own chains made, in order. */
  gifts: Gift[] = [];
  giftsGot = 0;
  giftsMade: Gift[] = [];
  /** The Candy Kitchen (4.4+): on, its orders, Shake the Jar's meter (0→1), and how many of each size (and Grand Pops) were made. */
  kitchen = false;
  /** The world's own feel (4.7+), and whether the chocolate has moved since this Drop landed. */
  feel: Feel | null = null;
  private flowed = true;
  orders: Order[] = [];
  rattleOn = false;
  rattleMeter = 0;
  candyMade = [0, 0, 0, 0];
  gobbled = 0;
  rattles = 0;
  private candyId = 1;
  /** The merge or order being shown; its effect on the board comes when its time is up. */
  cooking: { merge: Merge | null; ship: { candy: Candy; order: number } | null } | null = null;
  private landed: Pos[] = [];
  private matchLines: MatchLine[] = [];
  /** Where the Jellies were when the jar was shaken. */
  private rattleFrom: number[] = [];
  /** Something moved since the jar last came to rest. */
  private unsettled = false;
  /** The Jawbreaker rolling now, and the cells of the piece that just landed (it can send one rolling). */
  private rolling: { id: number; dir: -1 | 1 } | null = null;
  private nudge: Pos[] = [];
  /** Columns it has rolled, and the frame it set off. */
  private rolled = 0;
  private rollFrom = 0;
  private flattened = 0;
  /** The Drop that was in play when the jar was tipped: it comes back to the top afterwards. */
  private heldDrop: ActiveDrop | null = null;

  private queue: DropQueue;
  private garbageRng: Rng;
  private toonRng: Rng;
  private toonPending = false;
  /** This Drop's chain already let a combo pass, so its later steps can't earn the blob straight away. */
  private toonSkipChain = false;
  /** The clear in progress is this Toon Blob's blast (the board holds a moment afterwards). */
  private toonBlast: ToonKind | null = null;
  /** The board is holding still after a Toon Blob's blast (TOON_AFTER_FRAMES), so the blast can be seen. */
  toonHold = false;
  /** The blob is on its way down: it falls slower (parachute). */
  toonDropping = false;
  /** The parachuting blob was sent straight down: it falls a row every frame. */
  toonFast = false;
  /** Squish-O's slam: everything floating is dropping, Jellies too, until it all lands on `squishLand`. */
  squishFall = false;
  squishLand: Pos[] = [];
  squishRows = 0;
  private timer = 1;
  private clearTotal = CLEAR_FRAMES;
  /** Slow final bows on (see GameOptions.finale). */
  finale = false;
  /** The clear running now is the final bow: it pops the last Jellies. */
  finaleNow = false;
  private gravityAcc = 0;
  /** Journey's own starting gravity and spawn hover (GameOptions.pace); 0 = from the speed setting and level. */
  paceRows = 0;
  paceHover = 0;
  /** Frames the current Drop still hovers at the top before gravity starts. */
  hoverTimer = 0;
  /** Hold to guide (3.16+): frames the guided Drop still waits at the finger's row (no gravity, no landing timer). */
  guideWait = 0;
  /** This Drop has had its one guided wait. */
  private guideUsed = false;
  private lockTimer = 0;
  private lockResets = 0;
  /** Sugar Rush: whether the active Drop would pop something if it set where it is (see popsIfLocked). */
  private popCheck: { drop: ActiveDrop; pops: boolean } | null = null;
  private cycleJellies = 0;
  private garbageDroppedThisCycle = false;
  private lastRotFail = -1000;
  private buffered: { cmd: Cmd; frame: number }[] = [];
  /**
   * 3.8+: quarter turns (clockwise, mod 4) pressed while the board resolves, for the next Drop. Kept for the whole
   * clear/fall cycle, however long: a rotate tapped during a cascade used to be lost unless it came in the last
   * INPUT_BUFFER_FRAMES, and the Drop came in unturned. Moves still only keep that short window.
   */
  private pendingTurn = 0;
  private events: GameEvent[] = [];

  constructor(opts: GameOptions) {
    this.level = opts.level;
    this.speed = opts.speed;
    this.paceRows = opts.pace?.rows ?? 0;
    this.paceHover = opts.pace?.hover ?? 0;
    this.board = opts.board ?? generateLevel(opts.level, mixSeed(opts.seed, opts.level));
    // Drop sequence depends on the seed only, so versus players on different handicap levels get the same Drops
    this.queue = new DropQueue(mixSeed(opts.seed, 1000), opts.scripted);
    this.garbageRng = new Rng(mixSeed(opts.seed, 2000 + opts.level));
    this.jellies = this.board.countJellies();
    this.startJellies = this.jellies;
    this.rushEnabled = !!opts.rush;
    this.shakeEnabled = this.rushEnabled && !!opts.shake;
    this.shakeHeld = this.shakeEnabled && !!opts.shakeHeld && !opts.shakeUsed;
    this.shakeUsed = this.shakeEnabled && !!opts.shakeUsed;
    this.finale = !!opts.finale && !opts.kitchen;
    this.mercyOn = !!opts.mercy;
    this.par = opts.par === true ? endlessPar(this.jellies) : typeof opts.par === 'number' ? Math.max(0, Math.round(opts.par)) : 0;
    this.rushMeter = this.rushEnabled ? Math.max(0, Math.min(1, opts.rushMeter ?? 0)) : 0;
    this.rushCooldown = this.rushEnabled ? Math.max(0, Math.min(RUSH_COOLDOWN_DROPS, Math.round(opts.rushCooldown ?? 0))) : 0;
    const kinds: ToonKind[] = [];
    for (const k of opts.level >= TOON_MIN_LEVEL ? [opts.toon ?? []].flat() : []) {
      if (k !== kinds[kinds.length - 1]) kinds.push(k);
    }
    // the list repeats, so its last can't be its first either
    if (kinds.length > 1 && kinds[kinds.length - 1] === kinds[0]) kinds.pop();
    this.toonKinds = kinds;
    this.toonRng = new Rng(mixSeed(opts.seed, 3000 + opts.level));
    this.dropLimit = Math.max(0, Math.round(opts.dropLimit ?? 0));
    this.chameleonEvery = Math.max(0, Math.round(opts.chameleon ?? 0));
    this.relayJars = (opts.relay ?? []).map((cells) => cells.map((c) => (c ? { ...c } : null)));
    this.relayOf = 1 + this.relayJars.length;
    this.relayRush = this.rushEnabled && !!opts.relayRush;
    if (opts.kitchen) {
      this.kitchen = true;
      this.orders = opts.kitchen.orders.map((o) => ({ ...o, done: 0 }));
      this.feel = opts.kitchen.feel ?? null;
      this.rattleOn = opts.kitchen.shake;
      this.rattleMeter = opts.kitchen.shakeFull ? 1 : 0;
      this.candyId = 1 + Math.max(0, ...candies(this.board).map((c) => c.id));
    }
    // the first Drop is already in when a stage starts, so the soonest a gift can land is before the second
    this.gifts = (opts.gifts ?? []).map((g) => ({ ...g, drop: Math.max(2, g.drop) })).sort((a, b) => a.drop - b.drop);
  }

  /** Drop Budget: Drops still allowed (null when there's no limit). */
  get dropsLeft(): number | null {
    return this.dropLimit ? Math.max(0, this.dropLimit - this.drops) : null;
  }

  /** Chameleon Jellies: Drops to set before the next shift (null when the stage has none). */
  get chameleonIn(): number | null {
    return this.chameleonEvery ? this.chameleonEvery - (this.drops % this.chameleonEvery) : null;
  }

  /** The n-th Toon Blob this level earns (0-based; the dealt list repeats), or undefined if it deals none. */
  toonKindAt(n: number): ToonKind | undefined {
    const k = this.toonKinds;
    return k.length && n >= 0 ? k[n % k.length] : undefined;
  }

  /**
   * Duet (4.3+): every chain of 2 or more makes one gift, in the color of its last pop, at the middle of that pop. A
   * chain that keeps going updates its gift, so the longer chain decides what is sent.
   */
  private noteGift(color: Color, x: number): void {
    if (this.chain < 2) return;
    const g = { drop: Math.max(1, this.drops), color, x };
    if (this.chain === 2) this.giftsMade.push(g);
    else this.giftsMade[this.giftsMade.length - 1] = g;
  }

  /** Duet: drop in the gifts due before the next Drop. Returns false if none are due. */
  private landGifts(): boolean {
    if (!this.gifts.length || this.gifts[0].drop > this.drops + 1) return false;
    const cells: Pos[] = [];
    const missed: Gift[] = [];
    while (this.gifts.length && this.gifts[0].drop <= this.drops + 1) {
      const g = this.gifts.shift()!;
      const y = this.board.get(g.x, H - 2) ? H - 1 : H - 2;
      if (this.board.get(g.x, GIFT_MAX_Y) || this.board.get(g.x, y)) missed.push(g);
      else {
        this.board.set(g.x, y, { kind: 'half', color: g.color, link: null, gift: true });
        cells.push({ x: g.x, y });
      }
    }
    this.giftsGot += cells.length;
    this.chain = 0; // whatever a gift sets off is a chain of its own
    this.toonSkipChain = false;
    this.phase = 'settling';
    this.timer = FALL_FRAMES;
    this.version++;
    this.emit({ type: 'giftIn', cells, missed });
    return true;
  }

  /** Freeze the game as JSON-safe data (see GameSnapshot). Best taken between steps. */
  snapshot(): GameSnapshot {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(this)) if (!SNAPSHOT_SKIP.has(k)) fields[k] = v;
    return JSON.parse(
      JSON.stringify({
        v: SNAPSHOT_VERSION,
        fields,
        cells: this.board.cells,
        queue: this.queue.snapshot(),
        garbageRng: this.garbageRng.state,
        toonRng: this.toonRng.state,
      }),
    ) as GameSnapshot;
  }

  /** Rebuild a game from snapshot(). Returns null for a save this version can't read. */
  static restore(snap: GameSnapshot): Game | null {
    try {
      const f = snap?.fields;
      if (snap?.v !== SNAPSHOT_VERSION || !f || !Array.isArray(snap.cells) || snap.cells.length !== W * H) return null;
      const g = new Game({
        level: f.level as number,
        speed: f.speed as SpeedSetting,
        seed: 0,
        board: new Board(snap.cells.map((c) => (c ? { ...c } : null))),
        rush: !!f.rushEnabled,
        shake: !!f.shakeEnabled,
        toon: f.toonKinds as ToonKind[],
      });
      const copy = JSON.parse(JSON.stringify(f)) as Record<string, unknown>;
      for (const k of Object.keys(copy)) if (!(k in g) || SNAPSHOT_SKIP.has(k)) delete copy[k];
      Object.assign(g, copy);
      g.queue.restore(snap.queue);
      g.garbageRng.state = snap.garbageRng;
      g.toonRng.state = snap.toonRng;
      return g;
    } catch {
      return null;
    }
  }

  get rushing(): boolean {
    return this.rushFrames > 0;
  }

  /**
   * The Sugar Rush clock is running (3.21+): only while the player can move something, a Drop or a parachuting Toon
   * Blob. Pops, cascades and Toon Blob blasts used to eat about a third of a Rush with nothing to steer; now its
   * 30 seconds are all playing time.
   */
  get rushClockRunning(): boolean {
    return this.rushing && (this.phase === 'falling' || (this.phase === 'settling' && this.toonDropping));
  }

  get rushReady(): boolean {
    return this.rushEnabled && this.rushMeter >= 1 && !this.rushing;
  }

  /** Spend a full meter: for RUSH_FRAMES of playing time (see rushClockRunning), 3 in a row pops, gravity eases off and pops score double. */
  private startRush(): void {
    if (!this.rushReady || this.phase === 'won' || this.phase === 'lost') return;
    this.rushMeter = 0;
    this.rushFrames = RUSH_FRAMES;
    this.version++;
    this.emit({ type: 'rushStart' });
  }

  /** The Rush is over: pay its pops out as one bonus, and maybe earn the Sugar Shake. */
  private sugarCrash(): void {
    const pops = this.rushPops;
    this.rushPops = 0;
    const bonus = sugarCrashBase(pops) * SPEEDS[this.speed].scoreMult;
    this.score += bonus;
    this.crashBonus += bonus;
    this.crashPops += pops;
    this.crashes++;
    this.emit({ type: 'sugarCrash', pops, bonus });
    if (this.shakeEnabled && !this.shakeHeld && !this.shakeUsed && pops >= SHAKE_MIN_POPS) {
      this.shakeHeld = true;
      this.emit({ type: 'shakeEarned' });
    }
  }

  private fillRush(amount: number): void {
    if (!this.rushEnabled || this.rushing || this.rushCooldown > 0 || this.rushMeter >= 1) return;
    this.rushMeter = Math.min(1, this.rushMeter + amount);
    if (this.rushMeter >= 1) this.emit({ type: 'rushReady' });
  }

  get nextDrop(): DropColors {
    return this.queue.peek();
  }

  /** The Drop after the next one (the second preview). */
  get afterNextDrop(): DropColors {
    return this.queue.peekAt(1);
  }

  /** Level's multiplier on base gravity (before the in-level speed-ups). */
  get levelSpeed(): number {
    return levelSpeedFactor(this.level);
  }

  get rowsPerSec(): number {
    const s = SPEEDS[this.speed];
    const base = this.overtime ? Math.max(s.base, SPEEDS.hi.base) : s.base;
    const max = this.overtime ? Math.max(s.max, SPEEDS.hi.max) : s.max;
    const start = this.paceRows && !this.overtime ? this.paceRows : base * this.levelSpeed;
    return Math.min(max, start * Math.min(SPEEDUP_MAX, SPEEDUP_FACTOR ** this.speedStep)) * (this.rushing ? RUSH_GRAVITY : 1);
  }

  get dangerous(): boolean {
    for (let y = DANGER_ROW; y < 16; y++)
      for (let x = 0; x < W; x++) if (this.board.get(x, y)) return true;
    return false;
  }

  /** 0→1 across the clear animation (renderer uses it for the swell). */
  get clearProgress(): number {
    return this.phase === 'clearing' ? 1 - this.timer / this.clearTotal : 0;
  }

  /** Where the active Drop would land (for the optional ghost). */
  get ghost(): ActiveDrop | null {
    return this.active ? hardDropTarget(this.board, this.active) : null;
  }

  /** Jellies remaining per color [R, B, Y]. */
  jelliesByColor(): [number, number, number] {
    const n: [number, number, number] = [0, 0, 0];
    for (const c of this.board.cells) if (c?.kind === 'jelly') n[c.color]++;
    return n;
  }

  /** A Dizzy-Tick Drop with its frozen time still running: it can be moved up and down as well (free grip). */
  get frozen(): boolean {
    return this.tickDrop && this.hoverTimer > 0 && this.active !== null;
  }

  get grounded(): boolean {
    return !!this.active && !tryShift(this.board, this.active, 0, -1);
  }

  receiveGarbage(attack: Attack): void {
    this.pendingGarbage.push(attack);
    this.version++;
  }

  step(input: FrameInput = { cmds: [], soft: false }): GameEvent[] {
    this.events = [];
    this.frame++;
    if (input.cmds.includes('rush')) {
      if (this.kitchen) this.rattleJar();
      else this.startRush();
      input = { ...input, cmds: input.cmds.filter((c) => c !== 'rush') };
    }
    if (this.rushClockRunning && --this.rushFrames === 0) {
      this.rushCooldown = RUSH_COOLDOWN_DROPS;
      this.version++;
      this.emit({ type: 'rushEnd' });
      this.sugarCrash();
    }
    switch (this.phase) {
      case 'falling':
        this.stepFalling(input);
        break;
      case 'clearing':
        this.bufferCmds(input.cmds);
        if (--this.timer <= 0) this.finishClear();
        this.version++;
        break;
      case 'settling':
        if (this.toonDropping) {
          this.steerToon(input);
          // soft drop speeds the fall (not the arrival hold: its line gets said); hard drop skips both
          if (((input.soft || input.guide != null) && this.timer <= TOON_FALL_FRAMES) || this.toonFast) this.timer = Math.min(this.timer, 1);
        } else this.bufferCmds(input.cmds);
        if (--this.timer <= 0) this.stepSettle();
        break;
      default:
        break;
    }
    return this.events;
  }

  // ---------------------------------------------------------------- falling

  private stepFalling(input: FrameInput): void {
    for (const cmd of input.cmds) {
      if (this.applyCmd(cmd)) return; // hard drop locked the piece
    }

    // Dizzy-Tick free grip: time stands still; the Drop goes wherever there's room (soft drop doesn't end it)
    if (this.frozen) {
      this.hoverTimer--;
      this.lockTimer = 0;
      this.gravityAcc = 0;
      return;
    }

    // hold to guide: a finger held below the Drop sends it down to just above the finger, fast
    const guide = input.guide ?? null;
    const guiding = guide !== null && guide < this.active!.y;

    // spawn hover: the Drop waits at the top (it can still be moved and turned); soft drop (or a guide) ends it early
    if (this.hoverTimer > 0) {
      if (input.soft || guiding) this.hoverTimer = 0;
      else {
        this.hoverTimer--;
        this.lockTimer = 0;
        return;
      }
    }

    // a guided Drop that reached the finger waits there once, to be slid and turned (moves above still apply)
    if (this.guideWait > 0) {
      this.guideWait--;
      this.lockTimer = 0;
      this.gravityAcc = 0;
      return;
    }

    const soft = this.rowsPerSec * (input.soft || guiding ? SOFT_DROP_MULT : 1);
    const rate = Math.min(MAX_GRAVITY, guiding ? Math.max(GUIDE_GRAVITY, soft) : soft);
    this.gravityAcc += rate / FPS;
    while (this.gravityAcc >= 1) {
      this.gravityAcc -= 1;
      const n = tryShift(this.board, this.active!, 0, -1);
      if (!n) {
        this.gravityAcc = 0;
        break;
      }
      this.active = n;
      this.lockTimer = 0;
      this.version++;
      if (guiding && n.y <= guide) {
        // arrived: stop here; the first arrival of each Drop waits (not if it's already resting on something)
        this.gravityAcc = 0;
        if (!this.guideUsed && tryShift(this.board, n, 0, -1)) {
          this.guideUsed = true;
          this.guideWait = this.overtime ? OVERTIME_GUIDE_WAIT_FRAMES : guideWaitFrames(this.level);
          this.emit({ type: 'guideWait' });
        }
        break;
      }
    }

    if (this.grounded) {
      if (++this.lockTimer >= this.lockDelayNow()) this.lock();
    } else {
      this.lockTimer = 0;
    }
  }

  /** Returns true if the command locked the Drop (hard drop only locks on a second press; see HARD_DROP_GRACE_FRAMES). */
  private applyCmd(cmd: Cmd): boolean {
    const d = this.active!;
    switch (cmd) {
      case 'left':
      case 'right': {
        const n = tryShift(this.board, d, cmd === 'left' ? -1 : 1, 0);
        if (n) {
          this.active = n;
          this.onMoved();
          this.emit({ type: 'move' });
        } else this.emit({ type: 'bump', dir: cmd === 'left' ? -1 : 1 });
        return false;
      }
      case 'cw':
      case 'ccw': {
        const r = tryRotate(this.board, d, cmd === 'cw' ? 1 : -1);
        if (r) {
          this.active = r;
          this.lastRotFail = -1000;
          this.onMoved();
          this.emit({ type: 'rotate', quick: false });
          return false;
        }
        if (this.frame - this.lastRotFail <= QUICK_TURN_FRAMES) {
          const q = quickTurn(this.board, d);
          if (q) {
            this.active = q;
            this.lastRotFail = -1000;
            this.onMoved();
            this.emit({ type: 'rotate', quick: true });
            return false;
          }
        }
        this.lastRotFail = this.frame;
        return false;
      }
      case 'rush':
        return false; // handled in step()
      case 'up':
      case 'down': {
        if (!this.frozen) return false;
        const dy = cmd === 'up' ? 1 : -1;
        const n = d.y + dy <= SPAWN_Y ? tryShift(this.board, d, 0, dy) : null;
        if (n) {
          this.active = n;
          this.version++;
          this.emit({ type: 'move' });
        }
        return false;
      }
      case 'hard': {
        const t = hardDropTarget(this.board, d);
        if (t.y === d.y) {
          // already resting: a second press confirms and locks it now
          this.lock();
          return true;
        }
        this.emit({ type: 'hardDrop', rows: d.y - t.y });
        this.active = t;
        this.version++;
        // slam down, then a short grace to turn it before it sets
        this.hoverTimer = 0;
        this.guideWait = 0;
        this.gravityAcc = 0;
        this.lockTimer = Math.max(1, lockDelayFrames(this.level) - HARD_DROP_GRACE_FRAMES);
        return false;
      }
    }
  }

  /** The landing grace for the resting Drop: short in a Rush when setting it here would pop something (3.25+). */
  private lockDelayNow(): number {
    const full = lockDelayFrames(this.level);
    return this.rushing && this.popsIfLocked() ? Math.min(full, RUSH_POP_LOCK_FRAMES) : full;
  }

  /** Would the active Drop, set where it is, pop something (a Rush run of 3, or setting off a Toon Blob)? */
  private popsIfLocked(): boolean {
    // the board only changes when a Drop sets, and each move makes a new ActiveDrop: check each resting spot once
    if (this.popCheck?.drop !== this.active) this.popCheck = { drop: this.active!, pops: this.checkPops(this.active!) };
    return this.popCheck.pops;
  }

  private checkPops(d: ActiveDrop): boolean {
    const b = this.board.clone();
    lockDrop(b, d);
    // a grounded Drop has a half resting on something, so nothing falls once it's set: the board is as it will be
    if (findMatches(b, RUSH_RUN).lines.length > 0) return true;
    const t = this.toonKinds.length ? findToon(b) : null;
    return !!t && !!toonTrigger(b, t.x, t.y, TOON_RUSH_RUN);
  }

  /** A successful move/rotation while resting refreshes lock delay — at most MAX_LOCK_RESETS times. */
  private onMoved(): void {
    this.version++;
    if (this.lockTimer > 0 && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      this.lockResets++;
    }
  }

  private lock(): void {
    const halves = lockDrop(this.board, this.active!);
    this.landed = halves.map(({ x, y }) => ({ x, y }));
    this.nudge = this.landed;
    this.flowed = false;
    this.active = null;
    this.piecesLocked++;
    this.drops++;
    if (this.tickDrop) {
      this.tickDrop = false;
      this.tickHover = Math.max(0, this.tickHover - 1);
    }
    this.emit({ type: 'lock', cells: halves.map(({ x, y }) => ({ x, y })) });
    if (this.rushCooldown > 0 && !this.rushing && --this.rushCooldown === 0) this.emit({ type: 'rushRecharged' });
    if (this.piecesLocked % PIECES_PER_SPEEDUP === 0 && SPEEDUP_FACTOR ** this.speedStep < SPEEDUP_MAX) {
      this.speedStep++;
      this.emit({ type: 'speedUp', step: this.speedStep });
    }
    this.cycleLines = [];
    this.cycleJellies = 0;
    this.chain = 0;
    this.toonSkipChain = false;
    this.garbageDroppedThisCycle = false;
    this.phase = 'settling';
    this.timer = 1;
    this.version++;
  }

  // ---------------------------------------------------------------- resolve loop

  /** Shake the Jar has a full meter. */
  get rattleReady(): boolean {
    return this.rattleOn && this.rattleMeter >= 1;
  }

  /** Is any Jelly up in the air? If not, a shake would do nothing, so it isn't spent. */
  get canRattle(): boolean {
    return this.rattleReady && this.board.cells.some((c, i) => c?.kind === 'jelly' && i >= W && !this.board.cells[i - W]);
  }

  /** Spend a full meter: every Jelly comes loose and the whole jar drops and settles. The Drop goes back to the top. */
  private rattleJar(): void {
    if (!this.canRattle || this.phase !== 'falling' || !this.active) return;
    this.rattleMeter = 0;
    this.rattles++;
    this.heldDrop = { ...this.active, x: SPAWN_X, y: SPAWN_Y, rot: 0 };
    this.active = null;
    this.landed = [];
    this.nudge = [];
    this.chain = 0;
    this.cycleJellies = 0;
    this.squishFall = true;
    this.rattleFrom = this.jellyKeys();
    this.phase = 'settling';
    this.timer = RATTLE_FRAMES;
    this.version++;
    this.emit({ type: 'rattle' });
  }

  private jellyKeys(): number[] {
    return this.board.cells.flatMap((c, i) => (c?.kind === 'jelly' ? [i] : []));
  }

  /** The shake is over: which Jellies dropped, and how far. They never pass each other, so a column keeps its order. */
  private rattleLanded(): void {
    const now = this.jellyKeys();
    this.squishRows = 0;
    this.squishLand = [];
    for (let x = 0; x < W; x++) {
      const was = this.rattleFrom.filter((i) => i % W === x);
      now.filter((i) => i % W === x).forEach((i, n) => {
        if (i === was[n]) return;
        this.squishLand.push({ x, y: Math.floor(i / W) });
        this.squishRows = Math.max(this.squishRows, (was[n] - i) / W);
      });
    }
    this.rattleFrom = [];
  }

  private fillRattle(amount: number): void {
    if (!this.rattleOn || this.rattleMeter >= 1) return;
    this.rattleMeter = Math.min(1, this.rattleMeter + amount);
    if (this.rattleMeter >= 1) this.emit({ type: 'rattleReady' });
  }

  /** Candy points: more for each step of the chain it's part of. */
  private candyPoints(base: number): number {
    const pts = base * Math.min(CANDY_CHAIN_MAX, Math.max(1, this.chain)) * SPEEDS[this.speed].scoreMult;
    this.score += pts;
    return pts;
  }

  /** The jar is still and nothing matches: fill an order, or merge two candies. Returns false if there's neither. */
  private cook(): boolean {
    const ship = findOrder(this.board, this.orders);
    const merge = ship ? null : findMerge(this.board, this.candyId, this.feel);
    if (!ship && !merge) return false;
    this.cooking = { merge, ship };
    this.phase = 'clearing';
    if (ship) {
      const o = this.orders[ship.order];
      o.done++;
      this.timer = this.clearTotal = SHIP_FRAMES;
      const points = this.candyPoints(CANDY_POINTS[ship.candy.size] * ORDER_MULT);
      this.emit({ type: 'orderFilled', candy: ship.candy, order: ship.order, left: this.orders.reduce((n, q) => n + q.need - q.done, 0), points });
    } else if (merge) {
      this.candyId++;
      this.chain++;
      const size = merge.into?.size ?? 4;
      this.candyMade[size - 1]++;
      applyShove(this.board, merge);
      this.unsettled = true;
      const jellies = merge.gobbled.filter((p) => this.board.get(p.x, p.y)?.kind === 'jelly').length;
      this.gobbled += jellies;
      this.timer = this.clearTotal = feast(merge).total;
      const points = this.candyPoints(bitePoints(jellies, merge.into?.size ?? 4));
      this.fillRattle(RATTLE_PER_MERGE * (size - 1));
      this.emit({ type: 'candyMerge', ...merge, jellies, chain: this.chain, points });
      // a Jawbreaker's order, or a Grand Pop's, counts as it's made
      const open = size < 3 ? [] : this.orders.filter((o) => o.size === size && o.done < o.need);
      const made = open.find((o) => o.color === merge.into?.color) ?? open.find((o) => o.color === null);
      if (made) {
        made.done++;
        this.emit({ type: 'orderFilled', candy: null, order: this.orders.indexOf(made), left: this.orders.reduce((n, q) => n + q.need - q.done, 0), points: this.candyPoints(CANDY_POINTS[size as OrderSize] * ORDER_MULT) });
      }
    }
    this.version++;
    return true;
  }

  /** A merge's or order's time is up: change the board. */
  private finishCook(): void {
    const { merge, ship } = this.cooking!;
    this.cooking = null;
    if (ship) for (const p of candyCells(ship.candy)) this.board.set(p.x, p.y, null);
    if (merge) {
      this.jellies -= clearCells(this.board, merge.gobbled);
      if (merge.into) putCandy(this.board, merge.into);
    }
    // the last Jelly is gone: an order that's ready still gets filled first
    if (this.jellies === 0 && !(merge?.into && findOrder(this.board, this.orders))) {
      this.levelBonus();
      this.phase = 'won';
      this.emit({ type: 'won' });
      return;
    }
    this.phase = 'settling';
    this.timer = FALL_FRAMES;
  }

  private stepSettle(): void {
    this.toonHold = false;
    const fell = this.kitchen && candyGravity(this.board, this.feel);
    if (stepGravity(this.board, this.squishFall) || fell) {
      this.timer = this.toonDropping ? TOON_FALL_FRAMES : FALL_FRAMES;
      this.unsettled = this.kitchen;
      this.version++;
      this.emit({ type: 'fall' });
      return;
    }
    if (this.rolling) {
      const { id, dir } = this.rolling;
      const flat = rollOn(this.board, id, dir, this.feel);
      if (flat) {
        this.jellies -= flat.jellies;
        this.flattened += flat.jellies;
        // its clock runs on while it drops off an edge, so it arrives when a ball with that much speed would
        const due = Math.round(rollTime(++this.rolled) * FPS);
        if (flat.cells.length) this.emit({ type: 'flatten', cells: flat.cells, n: this.flattened, step: this.rolled });
        this.timer = Math.max(1, due - (this.frame - this.rollFrom));
        this.version++;
        return;
      }
      this.rolling = null;
      this.unsettled = true;
      const c = candies(this.board).find((q) => q.id === id);
      const points = this.flattened ? this.candyPoints(bitePoints(this.flattened, 2)) : 0;
      if (c) this.emit({ type: 'rollEnd', candy: c, dir, jellies: this.flattened, points });
      this.flattened = 0;
      if (this.jellies === 0) {
        this.levelBonus();
        this.phase = 'won';
        this.emit({ type: 'won' });
        return;
      }
    }
    if (this.squishFall) {
      // landed: the Jellies are anchored again; any matches it made pop as the next step of the chain
      this.squishFall = false;
      if (this.kitchen) this.rattleLanded();
      this.emit({ type: 'squishLand', cells: this.squishLand, rows: this.squishRows });
      this.squishLand = [];
    }
    if (this.unsettled) {
      this.unsettled = false;
      this.timer = REST_FRAMES;
      return;
    }
    this.toonDropping = false;
    this.toonFast = false;
    const m = findMatches(this.board, this.rushing ? RUSH_RUN : undefined);
    if (m.lines.length > 0) {
      this.chain++;
      // One blob at a time: the next can only be earned once the last has gone off
      const next = this.toonKindAt(this.toonsEarned);
      // From the third on, the first free combo is let pass and the one after it earns the blob
      if (next && this.chain >= 2 && !this.toonPending && !this.toonSkipChain && !findToon(this.board)) {
        if (this.toonsEarned >= TOON_SKIP_FROM && !this.toonSkipped) {
          this.toonSkipped = true;
          this.toonSkipChain = true;
        } else {
          this.toonsEarned++;
          this.toonSkipped = false;
          this.toonPending = true;
          this.emit({ type: 'toonEarned', kind: next });
        }
      }
      this.cycleLines.push(...m.lines.map((l) => l.color));
      if (this.kitchen) {
        this.matchLines = m.lines;
        this.fillRattle(RATTLE_PER_MATCH * m.lines.length);
      }
      const last = m.lines[m.lines.length - 1];
      this.noteGift(last.color, last.cells[Math.floor(last.cells.length / 2)].x);
      if (this.rushing) this.rushPops += m.cells.length;
      const scoreWas = this.score;
      let jellies = 0;
      for (const p of m.cells) {
        if (this.board.get(p.x, p.y)?.kind === 'jelly') {
          jellies++;
          this.cycleJellies++;
          const pts = JELLY_POINTS * SPEEDS[this.speed].scoreMult * 2 ** Math.min(this.cycleJellies - 1, JELLY_DOUBLINGS);
          this.score += pts * (this.rushing ? RUSH_SCORE_MULT : 1);
          if (this.rushing) this.rushExtra += pts * (RUSH_SCORE_MULT - 1);
        }
      }
      this.fillRush(m.lines.length * RUSH_PER_LINE + jellies * RUSH_PER_JELLY + (this.chain - 1) * RUSH_PER_CHAIN);
      this.clearingCells = m.cells;
      this.phase = 'clearing';
      this.finaleNow = this.finale && jellies >= this.jellies && this.relayJars.length === 0;
      this.timer = this.clearTotal = this.finaleNow ? FINALE_FRAMES : CLEAR_FRAMES;
      this.version++;
      this.emit({ type: 'clear', cells: m.cells, lines: m.lines.length, chain: this.chain, jellies, points: this.score - scoreWas, ...(this.finaleNow ? { finale: true } : {}) });
      return;
    }
    if (this.kitchen && this.cook()) return;
    if (this.kitchen && slipStep(this.board, this.feel)) {
      this.unsettled = true;
      this.timer = FALL_FRAMES;
      this.version++;
      return;
    }
    if (this.kitchen) {
      this.rolling = findRoll(this.board, this.nudge, this.feel);
      this.nudge = [];
      if (this.rolling) {
        this.rolled = 0;
        this.rollFrom = this.frame + 1;
        this.emit({ type: 'roll', ...this.rolling, columns: rollLength(this.board, this.rolling.id, this.rolling.dir, this.feel) });
        this.timer = 1;
        return;
      }
      // the chocolate carries the candy along once a Drop, when everything else is still
      if (!this.flowed) {
        this.flowed = true;
        if (flowStep(this.board, this.feel)) {
          this.unsettled = true;
          this.timer = FALL_FRAMES;
          this.version++;
          this.emit({ type: 'flow', dir: this.feel!.dir ?? 1 });
          return;
        }
      }
    }
    if (this.fireToon()) return;
    this.endCycle();
  }

  /**
   * After the board has settled with no matches: 2 Jellies of a color in a line with the Toon Blob (it counts as
   * the third), or a run of 3 (2 in a Rush) touching it, sets it off.
   * The run, the blob and whatever its power reaches pop together, as one more chain step.
   */
  private fireToon(): boolean {
    const t = this.toonKinds.length ? findToon(this.board) : null;
    if (!t) return false;
    const trig = toonTrigger(this.board, t.x, t.y, this.rushing ? TOON_RUSH_RUN : TOON_RUN);
    if (!trig) return false;
    const seen = new Set<number>();
    const cells: Pos[] = [];
    const repainted = t.kind === 'copy' ? copyCatRepaint(this.board, t.x, t.y, trig.color) : [];
    for (const p of [{ x: t.x, y: t.y }, ...trig.cells, ...toonPower(this.board, t.kind, t.x, t.y, trig.color)]) {
      const k = p.y * W + p.x;
      if (!seen.has(k)) {
        seen.add(k);
        cells.push(p);
      }
    }
    this.chain++;
    this.cycleLines.push(trig.color);
    this.noteGift(trig.color, t.x);
    if (this.rushing) this.rushPops += cells.length;
    const scoreWas = this.score;
    let jellies = 0;
    for (const p of cells) {
      const c = this.board.get(p.x, p.y);
      if (!c || c.toon) continue;
      const pts = TOON_CELL_POINTS * SPEEDS[this.speed].scoreMult;
      this.score += pts * (this.rushing ? RUSH_SCORE_MULT : 1);
      if (this.rushing) this.rushExtra += pts * (RUSH_SCORE_MULT - 1);
      if (c.kind === 'jelly') {
        jellies++;
        this.cycleJellies++;
      }
    }
    this.fillRush(RUSH_PER_LINE + jellies * RUSH_PER_JELLY + (this.chain - 1) * RUSH_PER_CHAIN);
    this.clearingCells = cells;
    this.phase = 'clearing';
    this.timer = this.clearTotal = TOON_FIRE_FRAMES;
    this.toonBlast = t.kind;
    this.version++;
    this.emit({ type: 'toonFire', kind: t.kind, x: t.x, y: t.y, color: trig.color, trigger: trig.cells, cells, repainted });
    if (t.kind === 'tick') this.tickBoost();
    this.emit({ type: 'clear', cells, lines: 1, chain: this.chain, jellies, points: this.score - scoreWas });
    return true;
  }

  /** Dizzy-Tick: a Sugar Rush boost (meter, or more time on a running Rush), and the next Drops hover until dropped. */
  private tickBoost(): void {
    this.tickHover = TICK_HOVER_DROPS;
    let meter = 0;
    let seconds = 0;
    let recharged = false;
    if (this.rushEnabled) {
      // it cuts a recharge short: the meter can fill again right away
      if (this.rushCooldown > 0 && !this.rushing) {
        this.rushCooldown = 0;
        recharged = true; // said by the tickBoost event (no separate rushRecharged)
      }
      if (this.rushing) {
        const was = this.rushFrames;
        this.rushFrames = Math.min(RUSH_FRAMES, this.rushFrames + TICK_RUSH_FRAMES);
        seconds = (this.rushFrames - was) / FPS;
      } else {
        const was = this.rushMeter;
        this.fillRush(TICK_RUSH_METER);
        meter = this.rushMeter - was;
      }
    }
    this.emit({ type: 'tickBoost', meter, seconds, recharged });
  }

  private finishClear(): void {
    if (this.cooking) return this.finishCook();
    const popped: PoppedCell[] = [];
    for (const p of this.clearingCells) {
      const c = this.board.get(p.x, p.y);
      if (c) popped.push({ x: p.x, y: p.y, color: c.color, kind: c.kind, ...(c.toon ? { toon: c.toon } : {}), ...(c.candy ? { candy: c.candy } : {}) });
    }
    this.emit({ type: 'pop', cells: popped });
    const sweet = this.kitchen ? sweetLines(this.board, this.matchLines) : [];
    this.jellies -= clearCells(this.board, this.clearingCells);
    if (this.kitchen && this.feel?.kind === 'licorice') {
      const freed = untie(this.board, this.clearingCells);
      if (freed.length) this.emit({ type: 'untied', candies: freed });
    }
    this.clearingCells = [];
    if (this.kitchen) {
      const made = gumdropSpots(sweet, this.landed).map((s): Candy => ({ id: this.candyId++, x: s.x, y: s.y, size: 1, color: s.color }));
      for (const c of made) {
        putCandy(this.board, c);
        this.candyMade[0]++;
      }
      this.matchLines = [];
      this.landed = [];
      if (made.length) this.emit({ type: 'candyMade', candies: made });
      if (this.jellies === 0) {
        this.levelBonus();
        this.phase = 'won';
        this.emit({ type: 'won' });
        return;
      }
      this.phase = 'settling';
      this.timer = FALL_FRAMES;
      return;
    }
    if (this.jellies === 0 && this.relayJars.length > 0) {
      this.nextRelayJar();
      return;
    }
    if (this.jellies === 0) {
      if (this.rushing) {
        // the level is cleared mid-Rush: it ends here, and its pops are paid out before the win
        this.rushFrames = 0;
        this.rushCooldown = RUSH_COOLDOWN_DROPS;
        this.emit({ type: 'rushEnd' });
        this.sugarCrash();
      }
      this.levelBonus();
      this.phase = 'won';
      this.emit({ type: 'won' });
      return;
    }
    if (this.toonBlast === 'squish') {
      // the slam: every pair splits, and everything with room under it (Jellies too) drops to the first thing below
      this.emit({ type: 'squished', pairs: unlinkAll(this.board) });
      const land = squishLandings(this.board);
      this.squishFall = land.cells.length > 0;
      this.squishLand = land.cells;
      this.squishRows = land.rows;
    }
    this.phase = 'settling';
    this.timer = this.toonBlast ? TOON_AFTER_FRAMES : FALL_FRAMES;
    this.toonHold = !!this.toonBlast;
    this.toonBlast = null;
  }

  /** Relay: the jar is cleared, so it's emptied and the next one drops in; play goes on at the same speed. */
  private nextRelayJar(): void {
    if (this.rushing) {
      this.rushFrames = 0;
      this.rushCooldown = RUSH_COOLDOWN_DROPS;
      this.emit({ type: 'rushEnd' });
      this.sugarCrash();
    }
    const cells = this.relayJars.shift()!;
    for (let i = 0; i < this.board.cells.length; i++) this.board.cells[i] = cells[i] ? { ...cells[i]! } : null;
    this.jellies = this.board.countJellies();
    this.startJellies = this.jellies;
    this.relayJar++;
    this.toonDropping = false;
    this.toonFast = false;
    this.squishFall = false;
    this.squishLand = [];
    this.toonBlast = null;
    if (this.relayRush) {
      this.rushMeter = 1;
      this.rushCooldown = 0;
      this.emit({ type: 'rushReady' });
    }
    this.chain = 0;
    this.phase = 'settling';
    this.timer = RELAY_FRAMES;
    this.version++;
    this.emit({ type: 'relayJar', jar: this.relayJar, of: this.relayOf });
  }

  /** Chameleon Jellies: every Jelly moves to the next flavor (red → blue → yellow → red). Toon Blobs and halves stay. */
  private chameleonShift(): void {
    const cells: Pos[] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = this.board.get(x, y);
        if (c?.kind === 'jelly' && !c.toon) {
          this.board.set(x, y, { ...c, color: ((c.color + 1) % 3) as Color });
          cells.push({ x, y });
        }
      }
    }
    this.chameleonAt = this.drops;
    this.phase = 'settling';
    this.timer = CHAMELEON_FRAMES;
    this.version++;
    this.emit({ type: 'chameleon', cells });
  }

  private endCycle(): void {
    this.emit({ type: 'settled' });
    const attack = buildAttack(this.cycleLines, this.garbageRng, this.cycleJellies);
    this.cycleLines = [];
    this.cycleJellies = 0;
    if (attack) {
      this.outgoing.push(attack);
      this.emit({ type: 'attack', attack });
    }

    // An earned Toon Blob parachutes in after the chain that earned it, before the next Drop
    const toonKind = this.toonKindAt(this.toonsEarned - 1);
    if (this.toonPending && toonKind) {
      this.toonPending = false;
      const x = pickToonColumn(this.board, this.toonRng);
      if (x !== null) {
        const y = H - 2;
        this.board.set(x, y, { kind: 'half', color: 0, link: null, toon: toonKind });
        this.toonDropping = true;
        this.phase = 'settling';
        this.timer = TOON_ENTRY_FRAMES;
        this.version++;
        this.emit({ type: 'toonIn', kind: toonKind, x, y });
        return;
      }
    }

    // Incoming garbage lands after our own cascades, before the next Drop — max one attack per Drop.
    if (!this.garbageDroppedThisCycle && this.pendingGarbage.length > 0) {
      const g = this.pendingGarbage.shift()!;
      const cells = placeGarbage(this.board, g);
      this.garbageDroppedThisCycle = true;
      this.chain = 0;
      this.phase = 'settling';
      this.timer = FALL_FRAMES;
      this.version++;
      this.emit({ type: 'garbageIn', cells });
      return;
    }
    if (this.landGifts()) return;
    // Chameleon Jellies shift once the board is still, before the next Drop (a match it makes pops as a chain step)
    if (this.chameleonEvery && this.drops > 0 && this.drops % this.chameleonEvery === 0 && this.chameleonAt !== this.drops) {
      this.chameleonShift();
      return;
    }
    this.spawn();
  }

  /**
   * Sugar Shake: the jar is full, so every loose half from SHAKE_FROM_Y up melts away (Jellies and Toon Blobs
   * stay), and whatever was resting on them falls. Returns false if there was nothing to melt.
   */
  private sugarShake(): boolean {
    const cells: Pos[] = [];
    for (let y = SHAKE_FROM_Y; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const c = this.board.get(x, y);
        if (c && c.kind === 'half' && !c.toon) cells.push({ x, y });
      }
    }
    if (!cells.length) return false;
    this.shakeHeld = false;
    this.shakeUsed = true;
    this.chain = 0;
    clearCells(this.board, cells);
    this.phase = 'settling';
    this.timer = FALL_FRAMES;
    this.version++;
    this.emit({ type: 'shake', cells });
    return true;
  }

  /** Skip the rest of the final bow (solo, a tap once it's been seen): the last pop lands on the next frame. */
  skipFinale(): boolean {
    if (!this.finaleNow || this.phase !== 'clearing' || this.timer <= 1) return false;
    this.timer = 1;
    return true;
  }

  /**
   * Play this Toon Blob's show short (3.27+): call right after its toonFire event, before the next step. The blast
   * itself is the same; only the build-up before it is cut (TOON_QUICK_FIRE_FRAMES). Presentation only, like
   * skipToonHold.
   */
  quickToonFire(): boolean {
    if (this.phase !== 'clearing' || !this.toonBlast || this.timer !== this.clearTotal || this.clearTotal <= TOON_QUICK_FIRE_FRAMES) return false;
    this.timer = this.clearTotal = TOON_QUICK_FIRE_FRAMES;
    return true;
  }

  /** Frames the clear in progress takes in all (a Toon Blob's show: TOON_FIRE_FRAMES, or TOON_QUICK_FIRE_FRAMES). */
  get clearFrames(): number {
    return this.clearTotal;
  }

  /** The Toon Blob on its way (3.27+): earned by this chain and about to parachute in, or coming down now. Null if none. */
  get toonIncoming(): ToonKind | null {
    if (this.toonPending) return this.toonKindAt(this.toonsEarned - 1) ?? null;
    if (this.toonDropping && this.phase === 'settling') return findToon(this.board)?.kind ?? null;
    return null;
  }

  /**
   * Skip the rest of the hold after a Toon Blob's blast (solo, a tap once that blob has been seen; 3.8+): the board
   * moves on next frame. Presentation only: nothing about the board or the score changes.
   */
  skipToonHold(): boolean {
    if (!this.toonHold || this.phase !== 'settling' || this.timer <= 1) return false;
    this.timer = 1;
    return true;
  }

  /** The efficiency bonus, when a level is cleared: Drops under par, and a clean jar. */
  private levelBonus(): void {
    if (!this.par) return;
    const mult = SPEEDS[this.speed].scoreMult;
    const speedBonus = Math.min(PAR_CAP, Math.max(0, this.par - this.drops) * PAR_POINTS) * mult;
    let left = 0;
    for (const c of this.board.cells) if (c && c.kind !== 'jelly' && !c.toon) left++;
    const clean = left <= CLEAN_MAX;
    const cleanBonus = clean ? CLEAN_POINTS * mult : 0;
    this.score += speedBonus + cleanBonus;
    this.emit({
      type: 'levelBonus', drops: this.drops, par: this.par, speedBonus, clean, cleanBonus, left,
      rushExtra: this.rushExtra, crashBonus: this.crashBonus, crashPops: this.crashPops, crashes: this.crashes, rushLeft: this.rushReady,
    });
  }

  /** The last Drops dealt (for last-Jelly mercy), oldest first. */
  recentDrops: DropColors[] = [];
  /** How many times mercy stepped in this level (tests, tuning). */
  mercies = 0;
  /** Last-Jelly mercy is on (solo). */
  mercyOn = false;
  /** Efficiency bonus par in Drops (0: no bonus). */
  par = 0;
  /** Drops placed this level (the Drop count the par is measured against). */
  drops = 0;

  /**
   * Last-Jelly mercy: near the end of a level, a long run of Drops without the color you need is the genre's dull
   * spot. If none of the last MERCY_WINDOW Drops (just dealt and showing next) has a remaining Jelly's color, the Drop
   * now coming into view (after next) gets one in its first half. Invisible, and the same for everyone on a seed.
   */
  private mercy(): void {
    if (!this.mercyOn || this.jellies <= 0 || this.jellies > MERCY_JELLIES) return;
    const left = this.jelliesByColor();
    const window = [...this.recentDrops, this.queue.peek()];
    if (window.some((d) => left[d.a] > 0 || left[d.b] > 0)) return;
    // the color of the highest Jelly: the one easiest to reach
    let want: Color | null = null;
    for (let y = H - 1; y >= 0 && want === null; y--) for (let x = 0; x < W && want === null; x++) {
      const cell = this.board.get(x, y);
      if (cell?.kind === 'jelly') want = cell.color;
    }
    if (want === null) return;
    const d = this.queue.peekAt(1);
    this.queue.replace(1, { a: want, b: d.b });
    this.mercies++;
  }

  private spawn(): void {
    if (this.dropLimit && this.drops >= this.dropLimit) {
      this.outOfDrops = true;
      this.phase = 'lost';
      this.version++;
      this.emit({ type: 'lost', outOfDrops: true });
      return;
    }
    if (this.board.get(SPAWN_X, SPAWN_Y) || this.board.get(SPAWN_X + 1, SPAWN_Y)) {
      if (this.shakeHeld && this.sugarShake()) return;
      this.phase = 'lost';
      this.version++;
      this.emit({ type: 'lost' });
      return;
    }
    if (this.heldDrop) {
      this.active = this.heldDrop;
      this.heldDrop = null;
    } else {
      const c = this.queue.next();
      this.recentDrops = [...this.recentDrops, { a: c.a, b: c.b }].slice(-(MERCY_WINDOW - 1));
      this.mercy();
      this.active = { x: SPAWN_X, y: SPAWN_Y, rot: 0, a: c.a, b: c.b };
    }
    this.phase = 'falling';
    this.lockTimer = 0;
    this.lockResets = 0;
    this.gravityAcc = 0;
    this.guideWait = 0;
    this.guideUsed = false;
    this.hoverTimer = this.overtime ? OVERTIME_HOVER_FRAMES : this.paceHover || spawnHoverFrames(this.speed, this.level);
    // Dizzy-Tick: this Drop waits at the top until you drop it (soft or hard), up to a safety cap
    this.tickDrop = this.tickHover > 0;
    if (this.tickDrop) this.hoverTimer = TICK_HOVER_FRAMES;
    this.lastRotFail = -1000;
    this.version++;
    this.emit({ type: 'spawn' });

    const turn = this.pendingTurn;
    this.pendingTurn = 0;
    if (turn === 3) this.applyCmd('ccw');
    else for (let i = 0; i < turn; i++) this.applyCmd('cw');
    const buffered = this.buffered.filter((b) => this.frame - b.frame <= INPUT_BUFFER_FRAMES);
    this.buffered = [];
    for (const b of buffered) this.applyCmd(b.cmd);
  }

  /** Where the parachuting Toon Blob is, while it can still be steered (null otherwise). */
  get toonSteer(): Pos | null {
    if (!this.toonDropping || this.phase !== 'settling') return null;
    const t = findToon(this.board);
    return t ? { x: t.x, y: t.y } : null;
  }

  /** Steering the parachuting blob: left/right a column at a time where there's room, hard drop sends it down. */
  private steerToon(input: FrameInput): void {
    const t = findToon(this.board);
    if (!t) return;
    let x = t.x;
    for (const cmd of input.cmds) {
      if (cmd === 'hard') {
        if (!this.toonFast) this.emit({ type: 'toonDrop' });
        this.toonFast = true;
      } else if (cmd === 'left' || cmd === 'right') {
        const dir = cmd === 'left' ? -1 : 1;
        const nx = x + dir;
        if (nx < 0 || nx >= W || this.board.get(nx, t.y)) {
          this.emit({ type: 'bump', dir });
          continue;
        }
        this.board.set(nx, t.y, this.board.get(x, t.y));
        this.board.set(x, t.y, null);
        x = nx;
        this.version++;
        this.emit({ type: 'toonMove', x, y: t.y, dir });
      }
    }
  }

  private bufferCmds(cmds: Cmd[]): void {
    for (const cmd of cmds) {
      if (cmd === 'cw' || cmd === 'ccw') this.pendingTurn = (this.pendingTurn + (cmd === 'cw' ? 1 : 3)) % 4;
      else if (cmd !== 'hard' && cmd !== 'rush') this.buffered.push({ cmd, frame: this.frame });
    }
    if (this.buffered.length > 4) this.buffered.splice(0, this.buffered.length - 4);
  }

  private emit(e: GameEvent): void {
    this.events.push(e);
  }
}
