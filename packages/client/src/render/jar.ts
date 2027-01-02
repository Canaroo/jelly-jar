import { Container, Graphics, Text } from 'pixi.js';
import { DANGER_ROW, FINALE_FRAMES, FPS, RUSH_FRAMES, TOON_AFTER_FRAMES, TOON_FALL_FRAMES, TOON_FIRE_FRAMES, TOON_RUN, TOON_RUSH_RUN, SPAWN_X, TICK_HOVER_FRAMES, VISIBLE_H, W, FALL_FRAMES, dropCells, findToon, toonPreview, type Attack, type Cell, type Color, type Game, type GameEvent, type Pos, type ToonKind, CANDY_NAMES, candies, feast, previewDrop, rollTime, MERGE_FRAMES, RATTLE_FRAMES, type Candy, touching, type DropPreview, type Feast } from '@jelly/core';
import { SpeechBubble, TOON_ARRIVAL, pickFarewell, pickGreetings, pickLastWords, pickLine } from './bubble';
import type { GhostStyle } from './fx';
import { TOON_DOES, TOON_NAME, TOON_TINT, drawParachute, drawToon } from './toon';
import { scoreTier, Fx } from './fx';
import { Trio } from './trio';
import { OppView } from './opp';
import { Bodies, type Body, type Rest } from './bodies';
import { EchoView } from './echo';
import { LICORICE, drawFeel, drawRopes, drawTaffy } from './feels';
import { MergeLadder, OrdersView, drawCandy } from './candy';
import { hitstopFor, popPose } from './pop';
import { renderRes } from './resolution';
import { INK, OUTLINE, OUTLINE_W, PALETTE, drawHalf, drawJelly, easeOutBack, mix, pillShape, placeUnit, santaHat, star, type Look, type Mood } from './jelly';
import { T, reducedMotion } from '../tuning';
import { CARD, DISPLAY_FONT, candyCard } from './theme';

export { PALETTE };

type Mat = [number, number, number, number, number, number];
/** translate(tx, ty) · rotate(rot) · scale(sx, sy), as [a, b, c, d, tx, ty]. */
function mat(sx: number, sy: number, rot: number, tx: number, ty: number): Mat {
  const cs = Math.cos(rot);
  const sn = Math.sin(rot);
  return [cs * sx, sn * sx, -sn * sy, cs * sy, tx, ty];
}
function mul(A: Mat, B: Mat): Mat {
  return [
    A[0] * B[0] + A[2] * B[1],
    A[1] * B[0] + A[3] * B[1],
    A[0] * B[2] + A[2] * B[3],
    A[1] * B[2] + A[3] * B[3],
    A[0] * B[4] + A[2] * B[5] + A[4],
    A[1] * B[4] + A[3] * B[5] + A[5],
  ];
}

/** Bright candy color around the hue wheel (h in 0..1). */
function hue(h: number): number {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (1 - 0.55 * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return (f(5) << 16) | (f(3) << 8) | f(1);
}
/** Seconds the first Drop takes to hop from the Next box into the jar at a level start. */
export const FIRST_FLY = 0.42;

const GLASS = 0x161e2e;
const DANGER = 0xff2a55;
/** A Toon Blob's show, in seconds: the whole build-up before the blast, and its opening startled crouch. */
const FIRE_S = TOON_FIRE_FRAMES / FPS;
const CROUCH_S = 0.35;
/** The blob says its catchphrase first, standing in its spotlight, before its act starts (1.41). */
const TALK_S = 0.5;
/** The short show's line (3.27+): said while it springs into its act. */
const QUICK_TALK_S = 0.25;
/** Seconds without moving or turning the Drop before the Jellies get bored. */
const IDLE_S = 5;
/** Sugar Rush: each Jelly does one small happy hop about this often (staggered). */
const ZOOM_HOP_S = 2.6;
/** Sugar Rush: twinkling stars scattered over the jar, behind the pieces. */
const GLITTER_N = 56;
const GLITTER_COLORS = [0xff9fe0, 0xffe27a, 0xffffff, 0xffc4ef];
const GUM = 0xff8fd0;
/** Rainbow Ribbon's words (3.33+): the six ribbon colors and white. */
const RAINBOW_WORD = [0xff5a7a, 0xff9f43, 0xffd84d, 0x5fe08a, 0x4cc3ff, 0x9b7bff, 0xffffff];
/** Portrait top strip, in cells: height, gap above the jar (room for garbage droplets), Next box width. */
const BAR_H = 2.0;
const BAR_GAP = 0.85;
const NEXT_W = 2.1;
/** Portrait strip slots, in cells: Next | Jelly trio | level/score (+ pause), with small gaps. */
const TOP_NEXT_W = 2.4;
const TOP_STATS_W = 2.2;
/** Versus: the stats box becomes the opponents' mini-jars, so it gets wider (by opponent count). */
const TOP_OPP_W = [0, 3.2, 3.5, 4.3];
const TOP_GAP = 0.15;
/** Duet Hall: each tiny replay jar in the strip. */
const TOP_ECHO_W = 1.1;
/** Duet Hall: a gift hangs over its column from this many Drops before it lands. */
const GIFT_SEEN = 5;
/** Portrait: cells may stretch sideways (up to this) so the jar reaches the screen edges. */
const MAX_STRETCH = 1.35;
/** The falling Drop (3.9+): drawn this much larger than the stack, with a shadow this far below it (in cells) and this dark, and a light edge. */
const DROP_LIFT = 1.03;
const DROP_SHADOW_Y = 0.08;
const DROP_SHADOW_ALPHA = 0.3;
const DROP_EDGE_ALPHA = 0.35;
/** Rows over which the contact shadow under a falling Drop grows to full size. */
const CONTACT_RANGE = 8;
/** Incoming garbage: line opacity queued and armed, base wobble (Hz, doubled when armed), how fast it arms (1/s), let-go (s). */
const GARBAGE_LINE = 0.12;
const GARBAGE_LINE_ARMED = 0.22;
const GARBAGE_WOBBLE_HZ = 7 / (Math.PI * 2);
const GARBAGE_ARM_RATE = 10;
const GARBAGE_LET_GO = 0.12;
/** Who owns the jar's rim (3.12+), most important first; the next one on shows as a halo at RIM_HALO_ALPHA. */
type RimState = 'danger' | 'toon' | 'rush' | 'chain' | 'streak';
const RIM_ORDER: readonly RimState[] = ['danger', 'toon', 'rush', 'chain', 'streak'];
const RIM_HALO_ALPHA = 0.4;
/** The Sugar Rush stripe draws itself on round the rim over this long, and unwinds over this long when it ends. */
const RUSH_DRAW_S = 0.3;
const RUSH_UNWIND_S = 0.4;
const easeOutCubic = (x: number): number => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;

/**
 * The streak badge's flame (3.12+): an upright two-tone flame with an ink edge, centred at (x, y), `size` tall;
 * `flick` stretches it as it flickers, `heat` (0..1) makes it bigger and yellower inside.
 */
function flameIcon(g: Graphics, x: number, y: number, size: number, flick: number, heat: number): void {
  const shape = (s2: number, dy: number): Graphics => {
    const X = (u: number) => x + u * size * s2;
    const Y = (v: number) => y + dy * size + v * size * s2 * flick;
    return g
      .moveTo(X(0.08), Y(-0.55))
      .bezierCurveTo(X(0.42), Y(-0.2), X(0.48), Y(0.12), X(0.34), Y(0.36))
      .quadraticCurveTo(X(0), Y(0.58), X(-0.34), Y(0.36))
      .bezierCurveTo(X(-0.5), Y(0.12), X(-0.32), Y(-0.08), X(-0.12), Y(-0.24))
      .quadraticCurveTo(X(0.02), Y(-0.34), X(0.08), Y(-0.55))
      .closePath();
  };
  shape(1, 0).stroke({ width: Math.max(2, size * 0.12), color: OUTLINE, join: 'round' });
  shape(1, 0).fill({ color: 0xff6a2a });
  shape(0.5 + 0.1 * heat, 0.12).fill({ color: 0xffd34d });
}
const EDGE = 18; // px kept clear at each screen edge (3.2+: room for the jar's die-cut edge)

/**
 * Chain cheers by size (2, 3, 4, 5+), bigger words for bigger chains (3.30+: a few of each, dealt like the level
 * cheers, so a 2-chain isn't always "Nice!"). The first of each tier is the one it said before 3.30.
 */
const CHAIN_WORDS: string[][] = [
  [],
  [],
  ['Nice!', 'Sweet!', 'Squishy!', 'Wobbly!'],
  ['Jiggly!', 'Wiggle-wow!', 'Splat-tastic!', 'Goo-tiful!'],
  ['Gelicious!', 'Jam-azing!', 'Sugar-rific!', 'Goo-nomenal!'],
  ['Jam-tastic!', 'Jelly jackpot!', 'Jam-boree!', 'Gel-ebration!'],
];
const chainBags: string[][] = CHAIN_WORDS.map(() => []);
const chainLast: string[] = CHAIN_WORDS.map(() => '');
/** The next cheer for a chain of this size: a shuffled bag per size, never the same word twice in a row. */
function nextChainWord(big: number): string {
  const words = CHAIN_WORDS[big];
  if (!words?.length) return '';
  let bag = chainBags[big];
  if (!bag.length) {
    bag = chainBags[big] = [...words];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[bag.length - 1] === chainLast[big]) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
  }
  chainLast[big] = bag.pop()!;
  return chainLast[big];
}
/** Level-clear cheers: dealt from a shuffled bag, never the same one twice in a row. */
const WIN_WORDS = [
  'Jar-velous!', 'Un-jelly-ievable!', 'Wobble-tastic!', 'That was sweet!', 'Jam-packed!', 'Pure jelly genius!',
  'Pop goes the jar!', 'Smooth as jam!', 'Jelly good!', 'Spread-tacular!', 'Pop-tastic!', 'Sweet as pie!',
];
let winBag: string[] = [];
let lastWin = '';
function nextWinWord(): string {
  if (!winBag.length) {
    winBag = [...WIN_WORDS];
    for (let i = winBag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [winBag[i], winBag[j]] = [winBag[j], winBag[i]];
    }
    if (winBag[winBag.length - 1] === lastWin) [winBag[0], winBag[winBag.length - 1]] = [winBag[winBag.length - 1], winBag[0]];
  }
  lastWin = winBag.pop()!;
  return lastWin;
}

/** Dashes along a closed path (the caller strokes them). */
function dashes(g: Graphics, path: readonly [number, number][], on: number, off: number): void {
  let left = on;
  let drawing = true;
  g.moveTo(...path[0]);
  for (let i = 0; i < path.length; i++) {
    let [x, y] = path[i];
    const [tx, ty] = path[(i + 1) % path.length];
    for (let d = Math.hypot(tx - x, ty - y); d > 1e-6; d = Math.hypot(tx - x, ty - y)) {
      const s = Math.min(d, left);
      x += ((tx - x) / d) * s;
      y += ((ty - y) / d) * s;
      if (drawing) g.lineTo(x, y);
      else g.moveTo(x, y);
      left -= s;
      if (left > 1e-6) continue;
      drawing = !drawing;
      left = drawing ? on : off;
    }
  }
}

export interface RenderOpts {
  ghost: boolean;
  /** 0→1 phase within the current music beat (0 when silent). */
  beat: number;
  /** A finger is holding the Drop (touch drag): show the grab reticle. */
  grab?: boolean;
  /** Hold to guide (3.16+): the row a held finger is guiding the Drop's bottom to (null: none). */
  guide?: number | null;
  /** Where the player's best run put this Drop (4.7+). */
  best?: { cells: { x: number; y: number; color: Color }[]; same: boolean } | null;
}

export interface EventSummary {
  /** Colors whose last Jelly was just popped. */
  wiped: Color[];
}

/** Renders one Game: the jar and its inhabitants, the Drop, juice, Next preview and the Jelly trio. */
export class JarView extends Container {
  cell = 32;
  private rimColor = 0x9fb4e0;
  /** The Rainbow Legend's jar (3.33+): when nothing else owns the rim, it slowly shifts through the rainbow. */
  rainbowRim = false;
  /** Mirror Manor (4.0+): a silver looking-glass rim, with a glint sweeping across the glass now and then. */
  mirrorRim = false;
  /** Toon Blob: where it's drawn (eases down under its parachute), when it arrived, and its big moment. */
  private toonVis: { x: number; y: number; kind: ToonKind } | null = null;
  private toonInAt = -9;
  /** The blast preview for the steered blob (3.27+), worked out again only when the board or the blob moves. */
  private toonPrev: { key: string; spots: { x: number; y: number; hot: boolean }[]; hit: Pos[] } | null = null;
  /** Eased 0→1 grab brackets on the parachuting blob. */
  private toonGrabAmt = 0;
  /** The blob being steered a column over: where from, when, and which way (for the glide and swing). */
  private toonSlide: { from: number; at: number; dir: number } | null = null;
  /** The blob's one-liner (arrival and catchphrase), and where its speaker's head is, in jar pixels. */
  private readonly bubble = new SpeechBubble();
  private bubbleAt = { x: 0, y: 0, h: 0 };
  private toonLandAt = -9;
  /** `dur`: seconds of its show (3.27+: shorter for a repeat); `quick`: the short show (no crouch, a quick line). */
  private toonFire: { at: number; dur: number; quick: boolean; kind: ToonKind; x: number; y: number; color: Color; trigger: Pos[]; cells: Pos[]; repainted: (Pos & { was: Color })[] } | null = null;
  /** The blob just went off here: everyone stares in awe as the shockwave rolls through (or, per blob, its own aftermath). */
  private toonAwe: { at: number; x: number; y: number; kind: ToonKind } | null = null;
  /** The last Jelly's final bow (1.41): where it stands, when it started, and when it popped (-1: not yet). */
  private finale: { at: number; x: number; y: number; color: Color; popAt: number } | null = null;
  private readonly finaleG = new Graphics();
  /** Ghosts that pop together hold hands: each pop of 2+ Jellies gets its own group id. */
  private ghostGroup = 0;
  /** The last Jelly says its last words (for its voice). */
  onLastWords?: (color: Color, text: string, seconds: number) => void;
  /** Dizzy-Tick: the pocket-watch pill above the jar mouth (×3, ×2, ×1 hovering Drops left). */
  private readonly tickPill = new Container();
  private readonly tickPillBg = new Graphics();
  private readonly tickPillText = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 14, fill: INK } });
  private tickPillShown = -1;
  /** Rainbow Ribbon's twist pill (3.33+), top right of the jar: Drops to the next Chameleon shift, or the Relay's jar. */
  private readonly twistPill = new Container();
  private readonly twistPillBg = new Graphics();
  private readonly twistPillText = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 14, fill: INK } });
  private twistPillShown = '';
  /** The seconds left on the frozen Drop, as a ring that runs down around the pocket watch. */
  private readonly tickPillRing = new Graphics();
  private tickPillWatch = { x: 0, r: 0, fs: 0 };
  private glassTint = GLASS;
  private size = { w: 0, h: 0 };
  /** Portrait phones: Next + Jelly trio sit in a strip above the jar so the jar can use the full width. */
  private topBar = false;
  /** The jar's top lip (3.33+, portrait only): the middle (y, jar px) and height of the strip above the jar where the status pills go. */
  private lip: { y: number; h: number } | null = null;
  /** Horizontal stretch of the jar layer (1 = square cells). */
  stretch = 1;
  /** Drop pair visual: centre and angle (grid coords, y up) of the vector from half 0 to half 1. */
  private visC: Pos = { x: 0, y: 0 };
  private visAng = 0;
  private visAngT = 0;
  private rotPulseAt = -9;
  private lastRotDir = 0;
  /** Portrait: where the DOM level/score/pause box goes, in this view's local coords. */
  statsRect: { x: number; y: number; w: number; h: number } | null = null;
  /** Where the par meter goes (under the Jelly counts), when the level has a par; null for none. */
  parRect: { x: number; y: number; w: number; h: number } | null = null;
  /**
   * 3.32+ "Buttons under the jar" setting: the height (px) of the button dock (Sugar Rush and Drop) to keep under the
   * jar in portrait, below its die-cut edge. The jar is drawn a little smaller to make the room (the grid, and so
   * scoring, is the same). 0 = no dock. Set with `setDockRoom`.
   */
  private dockRoom = 0;
  /** This layout has the dock: its height in px; 0 for none. */
  dock = 0;
  /** Where the dock starts, in px from the top of the jar's grid (clear of the jar's die-cut edge and shadow). */
  dockTop = 0;
  setDockRoom(px: number): void {
    if (px === this.dockRoom) return;
    this.dockRoom = px;
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }
  /** The level has a par: keep room for its meter. Set with `setParRoom`. */
  private parRoom = false;
  setParRoom(on: boolean): void {
    if (on === this.parRoom) return;
    this.parRoom = on;
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }
  /** Called as each Jelly pops into existence during the level intro. */
  onPlip?: (index: number, total: number) => void;
  /** A Toon Blob says a line in its bubble (the sound babbles along): its kind, the text, and how long it may talk (s). */
  /** A blob talks; returns how long its babble lasts (0 when sound is off), to type the bubble in step. */
  onToonSay?: (kind: ToonKind, text: string, seconds: number) => number;
  /** Is this the blob's first appearance in the run? (It then wears a name tag saying what it does.) */
  firstMeet?: (kind: ToonKind) => boolean;
  /** The falling Drop just touched down (for a splat sound). */
  onLand?: () => void;
  /** Incoming garbage just armed: it falls once this Drop locks (3.11+, for its creak). */
  onGarbageArmed?: () => void;
  /** A Drop just landed on a Jelly's head (3.10+: for its "hmph"); once per lock, with the first such Jelly's colour. */
  onOof?: (color: Color) => void;

  private jarLayer = new Container();
  private glass = new Graphics();
  private tintG = new Graphics();
  readonly fx = new Fx();
  private cells = new Graphics();
  private ghostG = new Graphics();
  private activeG = new Graphics();
  private rim = new Graphics();
  private side = new Graphics();
  /** The first Drop hopping out of the Next box: drawn above the strip. */
  private flyG = new Graphics();
  /** "NEXT" caption: the preview is the one box in the strip players should find instantly. */
  private nextLabel = new Text({
    text: 'NEXT',
    style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 12, fill: 0xffffff, letterSpacing: 1.5 },
  });
  private trio = new Trio();
  /** Versus only: the opponent's live mini-jar. */
  readonly opp = new OppView();
  private versus = 0;
  /** Called after every layout, so DOM overlays (level/score, floating buttons) always follow the jar. */
  onLayout: (() => void) | null = null;

  private now = 0;
  /** The wall clock (seconds) the shake runs on: it keeps going through a hitstop, which only stops the jar's own clock. */
  private realNow = 0;
  /**
   * Camera shake (3.30+): how hard (px), when it started and how long it lasts, in seconds. It eases out and wobbles
   * smoothly, so it feels like a thump that settles. Before 3.30 it counted frames (half as long on a 120 Hz phone)
   * and jumped to a fresh random spot every frame at full strength until it stopped dead.
   */
  private shakeMag = 0;
  private shakeAt = -9;
  private shakeDur = 0;
  private jigAmp = 0;
  private rattleAt = -9;
  private jarX = 0;
  private jigAt = -9;
  /** Santa hats to draw once every cell is down: x, y, sx, sy, rot, ay, key, side, squashed. */
  private hats: number[][] = [];
  private squash = new Map<number, number>();
  /** Hitstop: seconds of freeze still to come, and the total so far (the jar's clock runs that far behind). */
  private freezeLeft = 0;
  private frozenFor = 0;
  /** Squish-O's slam: cells that dropped, by when they landed (a big, slow, heavy bounce). */
  private slam = new Map<number, number>();
  private startle = new Map<number, number>();
  private lastPop: { x: number; y: number; t: number } = { x: 0, y: 0, t: -9 };
  private tintColor = 0xffffff;
  private tintLife = 0;
  private nextBounce = -9;
  private sideVersion = -1;

  // drop tween
  private vis: Pos[] | null = null;
  /** Eased 0→1 grab reticle visibility. */
  private grabAmt = 0;
  /** Hold to guide: eased 0→1 target-line visibility, the last row it marked, and the current wait's full length. */
  private guideAmt = 0;
  private guideAt = 0;
  private guideFull = 0;
  private snapNext = true;
  private spawnAt = -9;
  /** Chain step of the current cascade (1 = plain clear); juices up pops and the rim. */
  private chainNow = 1;
  // goo feel (1.7): lean into moves, squish on walls, splat on landing, shine on lock, ripples, curtain call
  private moveLag = 0;
  private trackX: number | null = null;
  private moveAt = -9;
  private moveDir = 0;
  private bumpAt = -9;
  private bumpDir = 0;
  private landAt = -9;
  private wasGrounded = false;
  private shine = new Map<number, number>();
  private ripple = new Map<number, { at: number; amp: number }>();
  private curtainAt = -99;
  private lastOneAt = -1;
  // 1.11 reactions: goodbye wave, "oof", sigh of relief
  private farewell = new Map<number, { at: number; x: number; y: number }>();
  private oof = new Map<number, number>();
  /**
   * Cascades (3.30+): where each piece is drawn while it falls after a pop, by the piece itself (the game moves the
   * same cell a whole row every 50 ms; before 3.30 that's how it was drawn, a row at a time, and it landed without
   * a bounce). `row`: its row in the game; `y`: the row it's drawn at; `from`: where this fall began; `land`/`k`:
   * when it landed and how big its plop is.
   */
  private fallVis = new WeakMap<Cell, { row: number; y: number; from: number; land: number; k: number }>();
  /** Pieces that landed this frame: the plop sound plays once a frame for all of them. */
  private landed = { n: 0, rows: 0, color: 0 };
  /** Cascade pieces landed (once a frame): the colour of the one that fell furthest, how far, how many. */
  onSettle?: (color: number, rows: number, count: number) => void;
  private wasDangerR = false;
  private reliefAt = -9;
  private rushSparkAt = 0;
  /** Bored Jellies: nobody has moved or turned the Drop since then. Acts that already made their sound are in idleDone. */
  private idlePiece: { x: number; y: number; rot: number } | null = null;
  private idleSince = 0;
  private idleDone = new Set<string>();
  /** Where the Jellies are this frame (Sugar Rush sparkles fly off them). */
  private zoomSpots: { x: number; y: number }[] = [];
  /** A Jelly says "hi!" in the level's roll call. */
  onHi?: (color: number, word: string) => void;
  /** A bored Jelly yawned, popped its gum or played peekaboo. */
  onBored?: (act: 'yawn' | 'gum' | 'peek', color: number) => void;
  private rushWarned = false;
  private spotG = new Graphics();
  /** Glow behind the last Jelly of the level. */
  private glowG = new Graphics();
  private chainGlowAt = -9;
  private chainGlowLevel = 0;
  /** This cycle's chain: its points so far and how many steps (2.3+: a running total, then one big total). */
  private chainSum = 0;
  private chainSteps = 0;
  /** Streak (2.3+, looks only): Drops in a row that popped something; the rim warms up, then flames. */
  streak = 0;
  private streakAt = -9;
  private dropLocked = false;
  private dropPopped = false;
  private fizzAt = -9;
  /** Incoming garbage (renderIncoming): how armed the next attack looks (0..1), which attack that is, the wobble's phase. */
  private garbArm = 0;
  private garbArmedFor: Attack | null = null;
  private garbPhase = 0;
  private letGo: { at: number; drops: { x: number; color: Color }[] } | null = null;
  private readonly garbBadge = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '900', fontSize: 16, fill: 0xffffff, stroke: { color: INK, width: 4, join: 'round' } } });
  /** The streak badge's flame (3.12+), drawn next to its number. */
  private readonly streakFlame = new Graphics();
  /** When the Sugar Rush stripe started drawing on (0: no Rush), and when the last one ended (for the unwind). */
  private rushOnAt = 0;
  private rushOffAt = -9;
  private readonly streakBadge = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '900', fontSize: 18, fill: 0xffd34d, stroke: { color: 0x5a1a00, width: 4, join: 'round' } } });
  /** Jar party (2.3+): on a big chain the other Jellies hop to the beat for a moment. */
  private partyAt = -9;
  private partyLen = 0;
  /** The streak changed (n: the new count; 0 after a miss). */
  onStreak?: (n: number, broke: number) => void;
  /** A big chain: the page's backdrop pulses with it (level 3–5). */
  onParty?: (level: number) => void;
  /** Level start: the first Drop waits in the Next box until releaseFirst(), then hops in. */
  private firstHeld = false;
  private firstFlyAt = -99;
  private nextGeom = { px: 0, py: 0, pc: 1 };

  // intro
  private introStart = -99;
  private introDelay = new Map<number, number>();
  private introCount = 0;
  private plipped = 0;
  private scheduled: { at: number; fn: () => void }[] = [];

  constructor() {
    super();
    this.jarLayer.addChild(this.glass, this.tintG, this.fx.under, this.glowG, this.cells, this.finaleG, this.spotG, this.ghostG, this.activeG, this.fx.over, this.rim);
    this.nextLabel.anchor.set(0.5, 0);
    this.worldTab.addChild(this.worldTabG, this.worldTabText);
    this.worldTabText.anchor.set(0.5, 0.5);
    this.addChild(this.jarLayer, this.worldTab, this.side, this.nextLabel, this.trio, this.orders, this.ladder, this.opp, this.echo, this.flyG, this.fx.popups, this.streakFlame, this.streakBadge, this.garbBadge, this.tickPill, this.twistPill, this.giftPill, this.bubble);
    this.echo.visible = this.giftPill.visible = false;
    this.giftPillText.anchor.set(0, 0.5);
    this.giftPill.addChild(this.giftPillBg, this.giftPillText);
    this.twistPillText.anchor.set(0, 0.5);
    this.twistPill.addChild(this.twistPillBg, this.twistPillText);
    this.twistPill.visible = false;
    this.streakBadge.anchor.set(0, 0.5);
    this.streakBadge.visible = false;
    this.garbBadge.visible = false;
    this.tickPillText.anchor.set(0, 0.5);
    this.tickPill.addChild(this.tickPillBg, this.tickPillRing, this.tickPillText);
    this.tickPill.visible = false;
  }

  /**
   * Per-stage look: the rim (accent) colour; the glass, tinted with the world's own deep colour (3.2+: it was one
   * navy for every world); and the world's number and name on the collar's tab.
   */
  setAccent(color: number, deep = GLASS, world: { n: number | string; name: string } | null = null): void {
    this.rimColor = color;
    this.glassTint = mix(mix(GLASS, deep, 0.55), color, 0.06);
    this.world = world;
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }
  private world: { n: number | string; name: string } | null = null;
  /** The cream tab on the jar's collar: the world's number and name (3.2+). */
  private worldTab = new Container();
  private worldTabG = new Graphics();
  private worldTabText = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 13, fill: OUTLINE } });

  /** The Candy Kitchen: its orders, in place of the Jelly counts. */
  readonly orders = new OrdersView();
  /** What merges into what, on the jar's lid (beside the jar in landscape) the whole time. */
  private ladder = new MergeLadder();
  private ladderOn = false;
  private setLadder(on: boolean): void {
    if (on === this.ladderOn) return;
    this.ladderOn = this.ladder.visible = on;
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }

  /** The Candy Kitchen's merge guide is on the jar's lid (portrait). */
  get guideOnLid(): boolean {
    return this.ladderOn && !!this.lip;
  }

  private layoutOrders(): void {
    this.orders.layout(...this.trio.box);
  }

  /** Jellies and pill halves a Jawbreaker is rolling over (until `at` they're still waiting for it). */
  private pancakes: { x: number; y: number; color: Color; at: number; jelly: boolean }[] = [];
  /** How far round each Jawbreaker has turned: with the ground it covers, and then it rocks back face up. */
  private spin = new Map<number, { x: number; a: number; v: number; t: number }>();
  private spinOf(id: number, b: Body, t: number): number {
    let s = this.spin.get(id);
    if (!s) this.spin.set(id, (s = { x: b.x, a: 0, v: 0, t }));
    const dt = Math.min(0.05, t - s.t);
    s.a += (b.x - s.x) / 1.5;
    if (Math.abs(b.vx) < 1.5) {
      const up = Math.round(s.a / (Math.PI * 2)) * Math.PI * 2;
      s.v += ((up - s.a) * 60 - s.v * 7) * dt;
      s.a += s.v * dt;
    } else s.v = 0;
    s.x = b.x;
    s.t = t;
    return s.a;
  }

  /** How big a merge's new candy is, `k` of the way through (0 at first, 1 at the end, when it pops into place). */
  private swellAt(k: number): number {
    const u = (k - 0.3) / 0.7;
    return u <= 0 ? 0 : 0.5 + 0.54 * u * (2 - u);
  }

  /** How far through its growing the merge is (0-1); the eating comes after. */
  private growOf(game: Game): number {
    const m = game.cooking?.merge;
    return m?.into ? Math.min(1, (game.clearProgress * feast(m).total) / MERGE_FRAMES) : game.clearProgress;
  }

  /** Bite `i` of a feast: how far the tongue is out, and how far it has pulled its Jelly in (1: swallowed). */
  private biteAt(f: Feast, i: number, frame: number): { out: number; pull: number } {
    const u = (frame - f.first - f.step * i) / f.reach;
    const pull = Math.max(0, Math.min(1, (u - 0.4) / 0.6));
    return { out: Math.max(0, Math.min(1, u / 0.32)), pull: pull * pull };
  }

  /** What the Drop would set off where it is now: worked out again only when it moves (or the jar changes). */
  private ahead: DropPreview = { lean: [], popped: [], rolls: [], eaten: [] };
  private aheadKey = '';
  private aheadAt = -9;
  private lookAhead(game: Game, t: number): void {
    const a = game.phase === 'falling' ? game.active : null;
    const key = a ? `${game.drops},${game.version},${a.x},${a.rot}` : '';
    if (key === this.aheadKey) return;
    this.aheadKey = key;
    const was = this.ahead.eaten.length;
    this.ahead = a ? previewDrop(game) : { lean: [], popped: [], rolls: [], eaten: [] };
    if (!was) this.aheadAt = t;
  }

  /** The Candy Kitchen's loose pieces as bodies with weight (bodies.ts). */
  private bodies = new Bodies();
  private moveBodies(game: Game, t: number, dt: number): void {
    // loose pieces rattle about while the jar is shaken
    const ra = t - this.rattleAt;
    if (ra >= 0 && ra < RATTLE_FRAMES / FPS) this.bodies.rattle(Math.cos(ra * 44) * 60 * dt);
    const rests: Rest[] = [];
    const walls: { x: number; y: number }[] = [];
    for (const q of candies(game.board)) rests.push({ key: q.id, x: q.x + q.size / 2, y: q.y + q.size / 2, w: q.size, h: q.size, round: true });
    game.board.cells.forEach((cell, i) => {
      if (!cell || cell.candy) return;
      const x = i % W;
      const y = Math.floor(i / W);
      if (cell.kind === 'jelly') walls.push({ x: x + 0.5, y: y + 0.5 });
      else if (cell.link === 'R') rests.push({ key: cell, x: x + 1, y: y + 0.5, w: 2, h: 1, round: false });
      else if (cell.link === 'U') rests.push({ key: cell, x: x + 0.5, y: y + 1, w: 1, h: 2, round: false });
      else if (!cell.link) rests.push({ key: cell, x: x + 0.5, y: y + 0.5, w: 1, h: 1, round: false });
    });
    const m = game.cooking?.merge;
    const r = m?.into ? this.swellAt(this.growOf(game)) : 0;
    const swell = m?.into && r > 0 ? { x: m.into.x + m.into.size / 2, y: m.into.y + m.into.size / 2, r: (m.into.size / 2) * r } : null;
    this.bodies.onHit = (x, y, power, round) => this.rippleFrom([{ x: x - 0.5, y: y - 0.5 }], new Set(), (round ? 0.1 : 0.05) * power);
    this.bodies.update(rests, walls, swell, m ? [m.a.id, m.b.id] : [], t, dt);
  }

  /** The Candy Kitchen's candies: falling, merging (the two rush together and the new one swells up) and leaving for the orders. */
  private renderCandy(g: Graphics, game: Game, t: number): void {
    const c = this.cell;
    const k = this.growOf(game);
    const cook = game.cooking;
    const all = candies(game.board);
    const matched = new Set(cook ? [] : game.clearingCells.map((p) => p.y * W + p.x));
    const middle = (q: { x: number; y: number; size: number }) => ({ x: (q.x + q.size / 2) * c, y: (VISIBLE_H - q.y - q.size / 2) * c });
    /** Where a candy's body is now, px. */
    const where = (q: Candy) => {
      const b = this.bodies.get(q.id);
      return b ? { x: b.x * c, y: (VISIBLE_H - b.y) * c } : middle(q);
    };
    // where a Jawbreaker would roll to, and the way it would go
    for (const r of this.ahead.rolls) {
      const from = all.find((q) => q.id === r.id);
      if (!from) continue;
      const end = middle({ x: r.x, y: r.y, size: 3 });
      const own = mix(PALETTE[r.color], 0xffffff, 0.35);
      g.circle(end.x, end.y, c * 1.42).fill({ color: own, alpha: 0.16 }).stroke({ width: Math.max(2, c * 0.07), color: own, alpha: 0.75 });
      for (let i = 0; i < 3; i++) {
        const u = (t * 1.3 + i / 3) % 1;
        const ax = where(from).x + r.dir * c * (1.55 + u * 0.9);
        const s = c * 0.2;
        g.poly([ax - r.dir * s * 0.6, where(from).y - s, ax + r.dir * s * 0.7, where(from).y, ax - r.dir * s * 0.6, where(from).y + s])
          .fill({ color: 0xffffff, alpha: Math.sin(u * Math.PI) })
          .stroke({ width: 2, color: OUTLINE, alpha: Math.sin(u * Math.PI), join: 'round' });
      }
    }
    // flattened by a rolling Jawbreaker: a pancake, then a puff
    this.pancakes = this.pancakes.filter((p) => t - p.at < 0.55);
    for (const p of this.pancakes) {
      const a = Math.max(0, t - p.at);
      const sq = Math.min(1, a / 0.07);
      const gone = Math.max(0, (a - 0.35) / 0.2);
      placeUnit(g, p.x * c, (VISIBLE_H - p.y - 1) * c, c, 1 + 0.45 * sq, 1 - 0.8 * sq, 0, 0.5, 1);
      if (p.jelly) drawJelly(g, p.color, c, t, gone, 'terror', p.x, undefined, 1 - gone);
      else drawHalf(g, p.color, null, c, 1 - gone, 0, false, 'rest');
      g.resetTransform();
    }
    for (const id of this.spin.keys()) if (!all.some((q) => q.id === id)) this.spin.delete(id);
    for (const q of all) {
      const b = this.bodies.get(q.id);
      if (!b || cook?.ship?.candy.id === q.id) continue;
      const m = where(q);
      // it's about to merge: it leans and strains toward where it would grow
      const lean = this.ahead.lean.find((l) => l.id === q.id);
      if (lean) {
        const tug = (0.5 + 0.5 * Math.sin(t * 9)) * 0.12 + 0.05;
        const ux = lean.x - b.x;
        const uy = lean.y - b.y;
        const d = Math.max(0.5, Math.hypot(ux, uy));
        m.x += (ux / d) * tug * c;
        m.y -= (uy / d) * tug * c;
        g.circle(m.x, m.y, q.size * c * (0.56 + 0.03 * Math.sin(t * 9))).fill({ color: 0xffbe00, alpha: 0.55 });
      }
      // it's about to be popped by a match: it trembles, like a Jelly about to be eaten
      const doomed = this.ahead.popped.includes(q.id);
      if (doomed) m.x += Math.sin(t * 46 + q.id) * c * 0.035;
      const age = t - b.born;
      const pop = age < 0.6 ? 1 + 0.26 * Math.exp(-age * 7) * Math.cos(age * 24) : 1;
      // a Gumdrop caught up in a match swells with the pills beside it
      const hit = matched.has(q.y * W + q.x);
      const s = q.size * c * pop * (hit ? 1 + 0.18 * k : 1);
      const rot = hit ? Math.sin(t * 50 + q.id) * 0.07 * k : q.size === 3 ? this.spinOf(q.id, b, t) : b.rot;
      const moving = Math.abs(b.vx) + Math.abs(b.vy) > 1.2;
      // a Gumdrop rocks on its foot; the round ones turn about their middle
      placeUnit(g, m.x - s / 2, m.y - s / 2 + (b.sq * s) / 2, s, 1 + b.sq * 0.75, 1 - b.sq, rot, 0.5, q.size === 1 ? 0.85 : 0.5);
      drawCandy(g, q.size, q.color, s / 2, s / 2, s, { t, seed: q.id, happy: !!lean, scared: doomed || hit, worried: !lean && moving });
      g.resetTransform();
    }
    drawRopes(g, all.filter((q) => q.tied).map((q) => ({ rope: q.tied!, size: q.size, ...where(q) })), c, t);
    if (cook?.merge) {
      const { a, b, into } = cook.merge;
      const pa = where(a);
      const pb = where(b);
      const to = into ? middle(into) : { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
      const e = k * k * (3 - 2 * k);
      const shake = into ? 0 : Math.sin(t * 70) * c * 0.06 * k;
      if (into && game.feel?.kind === 'taffy' && !touching(a, b)) {
        // across a gap: a strand of taffy reels them in
        const go = Math.min(1, e * 2.2);
        const at = (m: { x: number; y: number }) => ({ x: m.x + (to.x - m.x) * go, y: m.y + (to.y - m.y) * go });
        if (go < 1) drawTaffy(g, at(pa), at(pb), PALETTE[a.color], PALETTE[b.color], c * a.size, 1 - go);
      }
      for (const [q, m] of [[a, pa], [b, pb]] as const) {
        const go = into ? Math.min(1, e * 2.2) : e * 0.35;
        if (into && go >= 1) continue;
        drawCandy(g, q.size, q.color, m.x + (to.x - m.x) * go + shake, m.y + (to.y - m.y) * go, q.size * c * (into ? 1 - 0.12 * go : 1 + 0.14 * k), { t, seed: q.id, gulp: into ? 0.3 : k, happy: !into && k > 0.5 });
      }
      const r = this.swellAt(k);
      if (into && r > 0) {
        const f = feast(cook.merge);
        const now = game.clearProgress * f.total;
        const own = PALETTE[into.color];
        let fed = 0;
        let bump = 0;
        let open = 0;
        // its tongue, in its own color, out to each Jelly in turn and back with it
        f.ring.forEach((p, i) => {
          const b = this.biteAt(f, i, now);
          if (b.pull >= 1) {
            fed++;
            bump += Math.exp(-(now - f.first - f.step * i - f.reach) / 4);
            return;
          }
          if (!b.out) return;
          open = Math.max(open, b.out);
          // it sticks to the near side of the Jelly, so the face stays in view
          const jx = (p.x + 0.5) * c - to.x;
          const jy = (VISIBLE_H - p.y - 0.5) * c - to.y;
          const far = Math.max(0, b.out * (1 - b.pull) - (c * 0.42 * (1 - b.pull)) / Math.hypot(jx, jy));
          const tx = to.x + jx * far;
          const ty = to.y + jy * far;
          const mx = (to.x + tx) / 2 + (ty - to.y) * 0.12 * Math.sin(now * 0.6 + i);
          const my = (to.y + ty) / 2 - (tx - to.x) * 0.12 * Math.sin(now * 0.6 + i);
          g.moveTo(to.x, to.y).quadraticCurveTo(mx, my, tx, ty).stroke({ width: c * 0.34, color: OUTLINE, cap: 'round' });
          g.circle(tx, ty, c * 0.29).fill({ color: OUTLINE });
          g.moveTo(to.x, to.y).quadraticCurveTo(mx, my, tx, ty).stroke({ width: c * 0.22, color: mix(own, 0xffffff, 0.25), cap: 'round' });
          g.circle(tx, ty, c * 0.22).fill({ color: mix(own, 0xffffff, 0.25) });
        });
        // fatter with every one it swallows
        const fat = 1 + Math.min(0.3, 0.045 * fed) + Math.min(0.14, 0.12 * bump);
        const full = f.ring.length > 0 && now >= f.done;
        drawCandy(g, into.size, into.color, to.x, to.y, into.size * c * r * fat, {
          t, seed: into.id, gulp: open || (k < 1 && cook.merge.gobbled.length ? Math.sin(k * Math.PI) : Math.min(0.5, bump * 0.5)), happy: full || (k > 0.8 && !f.ring.length),
        });
      }
    }
    if (cook?.ship) {
      // up and out of the jar to its place on the card
      const { candy, order } = cook.ship;
      const m = middle(candy);
      const to = this.orders.spot(order, game.orders.length);
      const u = Math.max(0, (k - 0.25) / 0.75);
      const e = u * u;
      const hop = Math.sin(Math.min(1, k / 0.25) * Math.PI) * c * 0.35;
      drawCandy(g, candy.size, candy.color, m.x + (to.x - m.x) * e, m.y + (to.y - m.y) * e - hop, candy.size * c * (1 - 0.72 * e), { t, seed: candy.id, happy: true });
    }
  }

  /** Duet Hall (4.3+): the jars played before this one, replaying tiny beside the Jelly counts. */
  readonly echo = new EchoView();
  private echoN = 0;
  setEcho(jars: number): void {
    if (jars === this.echoN) return;
    this.echoN = jars;
    this.echo.visible = jars > 0;
    if (!jars) this.echo.boards = [];
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }

  /** Versus mode: show the opponent view (in the strip's stats box in portrait, under the trio otherwise). */
  setVersus(opponents: number): void {
    const n = Math.max(0, Math.min(3, opponents));
    if (n === this.versus) return;
    this.versus = n;
    this.opp.visible = n > 0;
    if (!n) this.opp.states = [];
    if (this.size.w) this.layout(this.size.w, this.size.h, this.topBar);
  }

  /** Big centred word over the jar (e.g. "Overtime!"). */
  /** A small celebration high in the jar (2.3+: a star target reached, a new best): a line and a puff of confetti. */
  celebrate(word: string | null, colors: number[], big = false): void {
    const c = this.cell;
    const y = VISIBLE_H * c * 0.46; // below the cheer spot and clear of the falling Drop
    if (word) this.fx.wordPopup(word, (W * c) / 2, y, c * (big ? 0.8 : 0.62), colors, 1.6, 'celebrate', big ? 0.6 : 0.3);
    this.fx.burstConfetti((W * c) / 2, y, big ? 40 : 18, [...colors, 0xff7ad9, 0x7cf0ff], big ? 1.2 : 0.8);
  }

  announce(word: string, colors?: number[], life = 1.5): void {
    const c = this.cell;
    this.fx.wordPopup(word, (W * c) / 2, VISIBLE_H * c * 0.4, c * 1.05, colors, life, 'announce');
  }

  /** The jar's glass on screen, relative to this view's position (the floating Drop button sits in its corner). */
  get jarSize(): { w: number; h: number } {
    return { w: W * this.cell * this.stretch, h: VISIBLE_H * this.cell };
  }

  layout(w: number, h: number, topBar = h > w * 1.25): void {
    this.size = { w, h };
    this.topBar = topBar;
    let c: number;
    if (this.topBar) {
      // strip (BAR_H) + gap for the garbage droplets (BAR_GAP) above the jar
      // the dock (when it's on) takes its height plus about 22 px for the jar's die-cut edge above it
      const dockH = this.dockRoom ? this.dockRoom + 22 : 0;
      c = this.cell = Math.floor(Math.min((h - 14 - dockH) / (VISIBLE_H + BAR_H + BAR_GAP + 0.2), (w - 2 * EDGE) / W));
      this.stretch = Math.min(MAX_STRETCH, Math.max(1, (w - 2 * EDGE) / (W * c)));
      const total = (VISIBLE_H + BAR_H + BAR_GAP) * c;
      this.dock = this.dockRoom;
      // under the die-cut edge and its hard shadow (see dieCut and the glass), plus a little air
      this.dockTop = this.dock ? VISIBLE_H * c + Math.ceil(this.dieCut().e + Math.max(4, c * 0.14)) + 2 : 0;
      const below = this.dock ? this.dockTop - VISIBLE_H * c + this.dock : 0;
      this.position.set(Math.round((w - W * c * this.stretch) / 2), Math.round((h - total - below) / 2 + (BAR_H + BAR_GAP) * c));
    } else {
      this.dock = this.dockTop = 0;
      this.stretch = 1;
      const sideCols = 2.6;
      c = this.cell = Math.floor(Math.min((h - 24) / (VISIBLE_H + 0.8), (w - 32) / (W + sideCols)));
      const total = W * c + sideCols * c;
      this.position.set(Math.round((w - total) / 2), Math.round((h - VISIBLE_H * c) / 2 + c * 0.3));
    }
    const jarW = W * c;
    const jarH = VISIBLE_H * c;
    /** Visual width of the jar on screen (after stretch) — the strip above lines up with this. */
    const viewW = jarW * this.stretch;
    this.sideVersion = -1;
    this.fx.resize(jarW, jarH, c);
    this.fx.xScale = this.stretch;
    // 3.33+: in portrait, the status pills sit on the jar's top lip (between the top strip and the jar), off the play area
    if (this.topBar) {
      const e = this.dieCut().e;
      this.lip = { y: -(BAR_GAP * c + e) / 2 + 1, h: BAR_GAP * c - e + 4 };
      if (this.ladderOn) this.ladder.layout(0, this.lip.y - this.lip.h / 2 - 1, viewW, this.lip.h + 2);
    } else this.lip = null;
    if (this.topBar) {
      const y0 = -(BAR_H + BAR_GAP) * c;
      const tx = (TOP_NEXT_W + TOP_GAP) * c;
      const sw = this.versus ? TOP_OPP_W[this.versus] : TOP_STATS_W;
      const ew = this.echoN && !this.versus ? (this.echoN * TOP_ECHO_W + TOP_GAP) * c : 0;
      const tw = viewW - tx - (TOP_GAP + sw) * c - ew;
      if (ew) this.echo.layout(tx + tw + TOP_GAP * c, y0, ew - TOP_GAP * c, BAR_H * c);
      const room = this.parRoom && !this.versus;
      const parH = room ? Math.round(Math.max(22, BAR_H * c * 0.3)) : 0;
      this.trio.layout(tx, y0, tw, c, BAR_H * c, parH);
      this.layoutOrders();
      this.parRect = room ? { x: tx + 6, y: y0 + BAR_H * c - parH - 4, w: tw - 12, h: parH } : null;
      this.statsRect = { x: viewW - sw * c, y: y0, w: sw * c, h: BAR_H * c };
      this.opp.layout(this.statsRect.x, y0, this.statsRect.w, this.statsRect.h, false);
    } else {
      this.trio.layout(jarW + c * 0.5, c * 2.75, c * 2.1, c);
      this.layoutOrders();
      this.statsRect = null;
      this.parRect = this.parRoom && !this.versus ? { x: jarW + c * 0.5, y: c * 2.75 + this.trio.panelH + c * 0.2, w: c * 2.1, h: Math.max(40, c * 1.1) } : null;
      if (this.echoN) {
        const ey = this.parRect ? this.parRect.y + this.parRect.h + c * 0.25 : c * 2.75 + this.trio.panelH + c * 0.4;
        this.echo.layout(jarW + c * 0.5, ey, c * 2.1, Math.max(c * 2, Math.min(c * (this.echoN > 1 ? 2.4 : 4.2), jarH - ey)));
      }
      if (this.ladderOn) {
        const ly = (this.parRect ? this.parRect.y + this.parRect.h : c * 2.75 + this.trio.panelH) + c * 0.25;
        this.ladder.layout(jarW + c * 0.5, ly, c * 2.1, jarH - ly);
      }
      const oy = c * 2.75 + this.trio.panelH + c * 0.4;
      this.opp.layout(jarW + c * 0.5, oy, c * 2.1, Math.min(c * (this.versus > 1 ? 8.5 : 6.2), jarH - oy), true);
    }
    // jiggle pivots around the jar's bottom-center
    this.jarLayer.pivot.set(jarW / 2, jarH);
    this.jarX = viewW / 2;
    this.jarLayer.position.set(this.jarX, jarH);
    this.onLayout?.();

    // the jar as a die-cut sticker (3.2+), like every card and button: a hard ink shadow, ink, a white margin, ink
    const g = this.glass.clear();
    const { ink, white, e } = this.dieCut();
    const R = 18;
    g.roundRect(-e, -e + Math.max(4, c * 0.14), jarW + e * 2, jarH + e * 2, R - 6 + e).fill({ color: OUTLINE });
    g.roundRect(-e, -e, jarW + e * 2, jarH + e * 2, R - 6 + e).fill({ color: OUTLINE });
    g.roundRect(-6 - ink - white, -6 - ink - white, jarW + 12 + (ink + white) * 2, jarH + 12 + (ink + white) * 2, R + ink + white).fill({ color: 0xffffff });
    g.roundRect(-6 - ink, -6 - ink, jarW + 12 + ink * 2, jarH + 12 + ink * 2, R + ink).fill({ color: OUTLINE });
    // world-tinted glass, a little lighter towards the top
    g.roundRect(-6, -6, jarW + 12, jarH + 12, R).fill({ color: this.glassTint });
    g.roundRect(-6, -6, jarW + 12, jarH * 0.45, R).fill({ color: 0xffffff, alpha: 0.025 });
    // warm backlight: a soft glow from behind the middle of the jar
    for (let i = 0; i < 7; i++) {
      const k = 1 - i / 7;
      g.ellipse(jarW / 2, jarH * 0.56, jarW * (0.2 + 0.42 * k), jarH * (0.14 + 0.36 * k)).fill({ color: mix(0x6366f1, this.rimColor, 0.45), alpha: 0.026 });
    }
    // dots where the grid lines cross, instead of graph-paper lines
    const dot = Math.max(1.2, c * 0.035);
    for (let x = 1; x < W; x++) for (let y = 1; y < VISIBLE_H; y++) g.circle(x * c, y * c, dot);
    g.fill({ color: 0xffffff, alpha: 0.15 });
    // glass: a soft band down the left wall, a crisp gloss line round the top-left corner (like the buttons' shine),
    // and a thin band on the right
    g.roundRect(c * 0.22, c * 1.1, c * 0.26, jarH * 0.5, c * 0.13).fill({ color: 0xffffff, alpha: 0.06 });
    const gl = Math.max(2.5, c * 0.075);
    g.moveTo(-6 + gl * 1.4, c * 1.7)
      .lineTo(-6 + gl * 1.4, -6 + R)
      .arcTo(-6 + gl * 1.4, -6 + gl * 1.4, -6 + R, -6 + gl * 1.4, R - gl * 1.4)
      .lineTo(c * 1.9, -6 + gl * 1.4)
      .stroke({ width: gl, color: 0xffffff, alpha: 0.4, cap: 'round' });
    g.roundRect(jarW - c * 0.42, c * 2.6, c * 0.13, jarH * 0.28, c * 0.065).fill({ color: 0xffffff, alpha: 0.06 });
    // the glass only changes on layout or a new world, so it's baked into one texture: a dozen jar-sized layers
    // would otherwise be filled again every frame, and slower phones run short of fill rate. Baked a little
    // sharper than the screen, since the jar is stretched sideways (and jiggles) after.
    this.glass.cacheAsTexture({ resolution: Math.min(3, renderRes() * this.stretch), antialias: true });
    this.glass.updateCacheTexture();
    this.drawWorldTab(viewW, c);
  }

  /** The die-cut edge's widths: inner ink, white margin, and how far the whole edge reaches outside the glass. */
  /**
   * Mirror Manor's glint (4.0+): a soft slanted streak of light that sweeps across the glass every few seconds, as on
   * a looking-glass, kept inside the jar's walls.
   */
  private mirrorGlint(g: Graphics, t: number): void {
    const jarW = W * this.cell;
    const jarH = VISIBLE_H * this.cell;
    const period = 5.5;
    const k = (t % period) / 1.6; // the sweep takes 1.6 s, then the glass rests
    if (k > 1) return;
    const slant = jarH * 0.35;
    const x = -slant + (jarW + slant * 2) * k;
    const clamp = (v: number) => Math.max(0, Math.min(jarW, v));
    for (const [w, a] of [[this.cell * 1.1, 0.07], [this.cell * 0.35, 0.1]] as const) {
      g.poly([clamp(x + slant), 0, clamp(x + slant + w), 0, clamp(x + w), jarH, clamp(x), jarH]).fill({ color: 0xffffff, alpha: a * Math.sin(Math.PI * k) });
    }
  }

  private dieCut(): { ink: number; white: number; e: number } {
    const c = this.cell;
    const ink = Math.max(2.5, c * 0.06);
    const white = Math.max(3, c * 0.075);
    return { ink, white, e: 6 + ink * 2 + white };
  }

  /** The world's tab on the collar: a cream sticker with the world number in a little badge. */
  private drawWorldTab(viewW: number, c: number): void {
    // on a phone there's no room above the jar (the strip sits right over the collar): laptops and tablets only
    const w = this.topBar ? null : this.world;
    this.worldTab.visible = !!w;
    if (!w) return;
    const fs = Math.max(12, Math.round(c * 0.3));
    this.worldTabText.style.fontSize = fs;
    this.worldTabText.text = w.name;
    const tw = this.worldTabText.width;
    const bw = fs * 1.35;
    const padX = fs * 0.55;
    const h = fs * 1.75;
    const wd = padX + bw + fs * 0.4 + tw + padX;
    const g = this.worldTabG.clear();
    const x0 = -wd / 2;
    const y0 = -h / 2;
    const ink = Math.max(2.5, c * 0.06);
    g.roundRect(x0 - ink - 2.5, y0 - ink - 2.5, wd + (ink + 2.5) * 2, h + (ink + 2.5) * 2, 8 + ink + 2.5).fill({ color: OUTLINE });
    g.roundRect(x0 - ink, y0 - ink, wd + ink * 2, h + ink * 2, 8 + ink).fill({ color: 0xffffff });
    g.roundRect(x0, y0, wd, h, 8).fill({ color: 0xfff3dc }).stroke({ width: ink, color: OUTLINE, alignment: 1 });
    // the world number, in a badge of the world's own colour
    const bx = x0 + padX;
    g.roundRect(bx, -fs * 0.62, bw, fs * 1.24, fs * 0.3).fill({ color: this.rimColor }).stroke({ width: 2, color: OUTLINE });
    let num = this.worldTab.getChildByLabel('num') as Text | null;
    if (!num) {
      num = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 12, fill: OUTLINE } });
      num.label = 'num';
      num.anchor.set(0.5, 0.5);
      this.worldTab.addChild(num);
    }
    num.style.fontSize = Math.round(fs * 0.85);
    num.text = String(w.n);
    num.position.set(bx + bw / 2, 0);
    this.worldTabText.position.set(bx + bw + fs * 0.4 + tw / 2, 0);
    // on the collar's rolled lip, a little tilted
    const lipY = -this.dieCut().e - c * 0.8 * 0.55 - Math.max(9, c * 0.3) * 0.1;
    this.worldTab.position.set(viewW / 2, lipY);
    this.worldTab.rotation = -0.035;
  }

  /** New round. With `intro`, Jellies pop in one by one; returns how long to hold the simulation (s). */
  reset(game: Game, intro: boolean, minHold = 0): number {
    this.fx.clear();
    this.streak = 0;
    this.streakAt = this.fizzAt = this.partyAt = -9;
    this.chainSum = this.chainSteps = 0;
    this.dropLocked = this.dropPopped = false;
    this.bubble.hush();
    this.finale = null;
    this.squash.clear();
    this.fallVis = new WeakMap();
    this.shine.clear();
    this.ripple.clear();
    this.curtainAt = -99;
    this.bumpAt = -9;
    this.landAt = -9;
    this.startle.clear();
    this.tintLife = 0;
    this.shakeMag = 0;
    this.shakeDur = 0;
    this.jigAmp = 0;
    this.rattleAt = -9;
    this.sideVersion = -1;
    this.vis = null;
    this.snapNext = true;
    this.scheduled = [];
    this.trio.reset(game);
    this.trio.visible = !game.kitchen;
    this.orders.visible = game.kitchen;
    this.bodies.clear();
    this.spin.clear();
    this.pancakes = [];
    this.setLadder(game.kitchen);
    if (game.kitchen) this.layoutOrders();
    this.introDelay.clear();
    this.plipped = 0;
    this.idleSince = this.now;
    this.idlePiece = null;
    this.idleDone.clear();
    this.firstHeld = intro;
    this.firstFlyAt = -99;
    if (!intro) {
      this.introStart = -99;
      this.introCount = 0;
      return 0;
    }
    // shuffle the Jellies into a pop-in order
    const keys: number[] = [];
    game.board.cells.forEach((cell, k) => cell?.kind === 'jelly' && keys.push(k));
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    const step = Math.min(0.045, 1.1 / Math.max(1, keys.length)) / T.introSpeed;
    keys.forEach((k, i) => this.introDelay.set(k, 0.35 / T.introSpeed + i * step));
    // roll call: every Jelly waves as it pops in, and a few of them (spread through the line-up) say "hi!"
    const his = Math.min(5, keys.length);
    let hiAt = -1;
    const words = pickGreetings(his);
    for (let j = 0; j < his; j++) {
      const word = words[j];
      const k = keys[Math.floor(((j + 0.5) * keys.length) / his)];
      const cell = game.board.cells[k];
      if (!cell) continue;
      hiAt = Math.max(hiAt + 0.24, this.introDelay.get(k)! + 0.2);
      const x = k % W;
      const y = Math.floor(k / W);
      this.later(hiAt, () => {
        const c2 = this.cell;
        this.fx.popup(word, this.px(x) + c2 / 2, this.py(y) - c2 * 0.05, mix(PALETTE[cell.color], 0xffffff, 0.45), c2 * 0.42);
        this.onHi?.(cell.color, word);
      });
    }
    this.introCount = keys.length;
    this.introStart = this.now;
    const popDone = Math.max(minHold, 0.35 / T.introSpeed + keys.length * step + 0.25);
    const c = this.cell;
    const mid = (W * c) / 2;
    this.scheduled.push({
      at: this.now + popDone,
      fn: () => {
        this.fx.wordPopup('Go!', mid, VISIBLE_H * c * 0.45, c * 1.4, [0xffffff, 0xffbe00, 0xff2a55], 0.7);
        this.jiggle(0.05);
      },
    });
    return popDone + 0.1;
  }

  /** End of the stage card: the first Drop hops from the Next box to its spawn spot. */
  /** Skip the Jellies' pop-in (a tap, once it's been seen): everyone's in place at once. */
  skipIntro(): void {
    if (this.introStart < 0) return;
    this.introStart = this.now - 10;
    this.plipped = this.introCount;
  }

  releaseFirst(): void {
    if (!this.firstHeld) return;
    this.firstHeld = false;
    this.firstFlyAt = this.now;
    this.snapNext = true;
    this.sideVersion = -1;
    this.nextBounce = this.now; // the box "pops" as the next one slides in
  }

  /** Sympathetic wobble that spreads out from some cells through the stack. */
  private rippleFrom(cells: Pos[], skip: Set<number>, amp: number): void {
    const game = this.lastGame;
    if (!game) return;
    for (let y = 0; y < VISIBLE_H; y++)
      for (let x = 0; x < W; x++) {
        const k = y * W + x;
        if (skip.has(k) || !game.board.get(x, y)) continue;
        let d = 99;
        for (const p of cells) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
        if (d > 3.2) continue;
        this.ripple.set(k, { at: this.now + d * 0.05, amp: amp * (1 - d / 3.6) });
      }
  }

  /** A bored Jelly's bubble-gum bubble (unit space, over its face): it swells, wobbles and pops into a splat. */
  private drawGum(g: Graphics, c: number, age: number): void {
    const cx = c * 0.5;
    if (age < 1.5) {
      const k = (age / 1.5) ** 1.6;
      const r = c * (0.05 + 0.38 * k) * (1 + Math.sin(age * 19) * 0.03 * k);
      const cy = c * 0.7 + r * 0.45;
      g.circle(cx, cy, r).fill({ color: GUM, alpha: 0.88 }).stroke({ width: c * 0.02, color: mix(GUM, INK, 0.25), alpha: 0.8 });
      g.ellipse(cx - r * 0.38, cy - r * 0.4, r * 0.22, r * 0.13).fill({ color: 0xffffff, alpha: 0.7 });
    } else if (age < 1.8) {
      // splat: pink bits fly out and fade
      const a = (age - 1.5) / 0.3;
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + 0.4;
        const d = c * (0.2 + a * 0.25);
        g.circle(cx + Math.cos(ang) * d, c * 0.72 + Math.sin(ang) * d * 0.8, c * 0.05 * (1 - a * 0.6)).fill({ color: GUM, alpha: 1 - a });
      }
      g.ellipse(cx, c * 0.72, c * 0.14 * (1 - a * 0.5), c * 0.06).fill({ color: GUM, alpha: 0.8 * (1 - a) });
    }
  }

  /** Run `fn` `seconds` from now (render time). */
  private later(seconds: number, fn: () => void): void {
    this.scheduled.push({ at: this.now + seconds, fn });
  }

  /** Shake the jar: `magnitude` px at the start, easing out over `frames` sixtieths of a second (on any screen). */
  kick(magnitude: number, frames: number): void {
    magnitude *= reducedMotion?.matches ? 0 : T.shake;
    if (magnitude <= 0) return;
    // a new kick never weakens or shortens one still going: it takes over from what's left of it
    const left = this.shakeLeft();
    const dur = frames / 60;
    const age = this.realNow - this.shakeAt;
    const rest = Math.max(0, this.shakeDur - age);
    this.shakeMag = Math.max(magnitude, left);
    this.shakeDur = Math.max(dur, rest);
    this.shakeAt = this.realNow;
  }

  /** How strong the shake is right now (px), after its ease-out. */
  private shakeLeft(): number {
    if (this.shakeDur <= 0) return 0;
    const u = (this.realNow - this.shakeAt) / this.shakeDur;
    if (u >= 1) return 0;
    return this.shakeMag * (1 - u) * (1 - u);
  }

  /** Back from a pause (3.30+): "Ready…" while the Drop holds, then "Go!" as it lets go (small; see-through over the Drop). */
  ready(go: boolean): void {
    const c = this.cell;
    const mid = (W * c) / 2;
    if (go) this.fx.wordPopup('Go!', mid, VISIBLE_H * c * 0.3, c * 0.75, [0x6be08a, 0xffffff], 0.7, 'ready', 0.4);
    else this.fx.wordPopup('Ready…', mid, VISIBLE_H * c * 0.3, c * 0.6, [0xffffff, 0xbfc8e6], 0.75, 'ready');
  }

  /** The whole jar wobbles like a jelly. */
  jiggle(amount: number): void {
    const a = amount * T.jarJiggle * (reducedMotion?.matches ? 0.3 : 1);
    if (a <= 0) return;
    const age = this.now - this.jigAt;
    const remaining = this.jigAmp * Math.exp(-age * 7);
    this.jigAmp = Math.max(a, remaining);
    this.jigAt = this.now;
  }

  /** A point at fraction f (0→1) round the jar's outer rim, clockwise from the top-left. */
  private rimPoint(f: number, jarW: number, jarH: number): { x: number; y: number } {
    const w = jarW + 18;
    const h = jarH + 18;
    let d = f * 2 * (w + h);
    if (d < w) return { x: -9 + d, y: -9 };
    d -= w;
    if (d < h) return { x: -9 + w, y: -9 + d };
    d -= h;
    if (d < w) return { x: -9 + w - d, y: -9 + h };
    d -= w;
    return { x: -9, y: -9 + h - d };
  }

  private px(x: number): number {
    return x * this.cell;
  }

  private py(y: number): number {
    return (VISIBLE_H - 1 - y) * this.cell;
  }

  /** Turn simulation events into juice. Call after game.step(). */
  private lastGame: Game | null = null;

  onEvents(events: GameEvent[], game: Game): EventSummary {
    this.lastGame = game;
    const ax = game.active?.x ?? null;
    if (ax !== null && this.trackX !== null && ax !== this.trackX && events.some((e) => e.type === 'move') && !events.some((e) => e.type === 'spawn')) {
      this.moveAt = this.now;
      this.moveDir = Math.sign(ax - this.trackX);
    }
    this.trackX = ax;
    const c = this.cell;
    const mid = (W * c) / 2;
    const wiped: Color[] = [];
    for (const e of events) {
      switch (e.type) {
        case 'spawn':
          this.chainNow = 1;
          this.snapNext = true;
          this.spawnAt = this.now;
          this.nextBounce = this.now;
          break;
        case 'rotate':
          this.rotPulseAt = this.now;
          this.lastRotDir = e.quick ? this.lastRotDir || 1 : 1;
          break;
        case 'hardDrop':
          // slam: speed streaks and a squash on landing; it then waits a moment before it sets
          this.jiggle(0.015 + Math.min(e.rows, 14) * 0.002);
          this.snapNext = true;
          if (game.active) {
            for (const p of dropCells(game.active)) {
              const top = Math.min(VISIBLE_H - 1, p.y + e.rows);
              this.fx.trail(this.px(p.x) + c / 2, this.py(top), this.py(p.y) + c, c * 0.7, 0xffffff);
            }
          }
          this.rotPulseAt = this.now;
          break;
        case 'lock': {
          this.dropLocked = true;
          this.dropPopped = false;
          const locked = new Set(e.cells.map((p) => p.y * W + p.x));
          for (const p of e.cells) {
            this.squash.set(p.y * W + p.x, this.now);
            this.shine.set(p.y * W + p.x, this.now + 0.06);
          }
          this.rippleFrom(e.cells, locked, 0.085);
          if (game.kitchen) this.bodies.kick(e.cells.reduce((n, p) => n + p.x + 0.5, 0) / e.cells.length, Math.min(...e.cells.map((p) => p.y)), 2.4);
          // B: "oof" for a Jelly that a Drop just landed on
          let oofColor: Color | null = null;
          for (const p of e.cells) {
            const below = game.board.get(p.x, p.y - 1);
            if (below?.kind === 'jelly' && !locked.has((p.y - 1) * W + p.x)) {
              this.oof.set((p.y - 1) * W + p.x, this.now);
              oofColor ??= below.color;
            }
          }
          if (oofColor !== null) this.onOof?.(oofColor);
          break;
        }
        case 'squishLand': {
          // everything that dropped lands with a heavy bounce, a puff of dust and an "oof"; the jar wobbles
          const c = this.cell;
          for (const p of e.cells) {
            const k = p.y * W + p.x;
            this.slam.set(k, this.now);
            if (game.board.get(p.x, p.y)?.kind === 'jelly') this.oof.set(k, this.now);
            const below = game.board.get(p.x, p.y - 1);
            if (p.y === 0 || below) this.fx.burst((p.x + 0.5) * c, (VISIBLE_H - p.y) * c - c * 0.1, 0xd8d0c0, c, 3, 0.6);
          }
          this.jiggle(0.06 + Math.min(e.rows, 10) * 0.008);
          this.kick(4 + Math.min(e.rows, 10), 10);
          break;
        }
        case 'bump':
          // a blocked move: squish against the wall (rate-limited: held moves retry every frame)
          if (this.now - this.bumpAt > 0.3) {
            this.bumpAt = this.now;
            this.bumpDir = e.dir;
          }
          break;
        case 'clear': {
          if (e.finale) {
            // the last Jelly's final bow: a spotlight, its last words, a slow trembling swell, then the pop
            const last = e.cells.find((p) => game.board.get(p.x, p.y)?.kind === 'jelly') ?? e.cells[0];
            this.finale = { at: this.now, x: last.x, y: last.y, color: game.board.get(last.x, last.y)?.color ?? 0, popAt: -1 };
            const words = pickLastWords();
            const color = this.finale.color;
            this.later(0.3, () => {
              this.bubble.say(words, 1.1);
              this.onLastWords?.(color, words, 0.8);
            });
            break;
          }
          const ch = e.chain;
          const big = Math.min(ch, 5);
          this.chainNow = ch;
          this.freezeLeft = Math.max(this.freezeLeft, hitstopFor(ch));
          if (ch >= 4) this.kick(8, 14);
          else if (ch === 3) this.kick(6, 10);
          else if (ch === 2 || e.lines >= 2) this.kick(3, 6);
          else this.kick(1, 3);
          if (ch >= 2) this.jiggle(0.03 + ch * 0.016);
          const cx = e.cells.reduce((s, p) => s + this.px(p.x), 0) / e.cells.length + c / 2;
          const cy = e.cells.reduce((s, p) => s + this.py(p.y), 0) / e.cells.length + c / 2;
          const cols = [...new Set(e.cells.map((p) => game.board.get(p.x, p.y)?.color).filter((x): x is Color => x !== undefined))].map((x) => PALETTE[x]);
          // the count pops where it happened; the cheer word owns a fixed callout spot
          const callY = VISIBLE_H * c * 0.3;
          // what this pop was worth rises from it, bigger for bigger pops; a Rush says why it's doubled
          if (e.points > 0) {
            this.dropPopped = true;
            this.fx.scorePop(e.points, cx, cy - (ch >= 2 ? c * 1.0 : c * 0.2), game.rushing);
            // the chain's running total, under the cheer
            if (ch === 1 || this.chainSteps === 0) {
              this.chainSum = 0;
              this.chainSteps = 0;
            }
            this.chainSum += e.points;
            this.chainSteps++;
            if (this.chainSteps >= 2) this.fx.popup(`Chain +${this.chainSum.toLocaleString('en-US')}`, mid, callY + c * 1.25, 0xffffff, c * 0.48, 'chainTotal');
          }
          if (ch >= 3 && !this.versus) {
            // jar party: everyone else hops to the beat, the backdrop pulses
            this.partyAt = this.now;
            this.partyLen = 0.9 + big * 0.25;
            this.onParty?.(big);
          }
          if (ch >= 2) {
            // shockwave rings, a confetti cannon, a flash and a rainbow rim: bigger every step
            this.fx.ring(cx, cy, 0xffffff, c * 0.3, c * (2 + big * 0.8), c * 0.22, 0.42);
            this.fx.ring(cx, cy, cols[0] ?? 0xffbe00, c * 0.2, c * (1.4 + big * 0.6), c * 0.14, 0.6);
            if (ch >= 3) this.fx.ring(cx, cy, 0xffbe00, c * 0.5, c * (3 + big), c * 0.1, 0.8);
            this.fx.burstConfetti(cx, cy, 10 + big * 9, [...cols, 0xffffff, 0xffbe00, 0xff7ad9, 0x7cf0ff], 0.8 + big * 0.12);
            this.fx.flash(ch >= 3 ? 0xfff3c4 : 0xffffff, 0.08 + big * 0.045, 0.22 + big * 0.04);
            this.chainGlowAt = this.now;
            this.trio.cheer(this.now, ch);
            this.chainGlowLevel = big;
            const color = ch >= 4 ? [0xff2a55, 0xffffff] : ch === 3 ? [0xffbe00, 0xffffff] : [0xffffff, 0x7cf0ff];
            this.fx.wordPopup(`${ch}× CHAIN${'!'.repeat(Math.min(ch - 1, 3))}`, cx, cy, c * (0.62 + big * 0.1), color, 1.0, 'chainCount', 0.9 + big * 0.25);
            this.fx.wordPopup(nextChainWord(big), mid, callY, c * (0.85 + big * 0.12), undefined, 1.25, 'cheer', ch >= 3 ? 0.6 + big * 0.15 : 0);
          } else if (e.lines >= 2) {
            this.fx.wordPopup('Double!', mid, callY, c * 0.85, undefined, 1.1, 'cheer');
          }
          break;
        }
        case 'pop': {
          const hit = new Set<Color>();
          let sx = 0;
          let sy = 0;
          // the final bow's pop: a much bigger burst, and its ghost takes a bow of its own
          const bow = this.finale && this.finale.popAt < 0 ? this.finale : null;
          if (bow) {
            bow.popAt = this.now;
            const bx = this.px(bow.x) + c / 2;
            const by = this.py(bow.y) + c / 2;
            this.fx.burstConfetti(bx, by, 60, [PALETTE[bow.color], 0xffffff, 0xffd34d, 0xff7ad9, 0x7cf0ff], 1.6);
            this.later(0.12, () => this.fx.burstConfetti(bx, by, 36, [PALETTE[bow.color], 0xffffff, 0xffd34d], 1.25));
            for (let i = 0; i < 3; i++) this.later(i * 0.1, () => this.fx.ring(bx, by, i % 2 ? 0xffd34d : 0xffffff, c * 0.3, c * (3 + i * 1.5), c * 0.16, 0.6));
            this.fx.flash(0xfff3c4, 0.4, 0.35);
            this.kick(7, 12);
          }
          const jellyCells = e.cells.filter((p) => p.kind === 'jelly');
          const group = jellyCells.length >= 2 && !bow ? ++this.ghostGroup : 0;
          const groupSeed = Math.random() * 6;
          // ghosts that popped together line up side by side (left to right as they were), centred where they popped
          const lineup = [...jellyCells].sort((a, b) => a.x - b.x || b.y - a.y);
          const gap = c * 0.85;
          const midX = lineup.reduce((s, p) => s + this.px(p.x), 0) / Math.max(1, lineup.length) + c / 2;
          const lineX0 = Math.min(Math.max(midX - ((lineup.length - 1) * gap) / 2, c * 0.5), W * c - c * 0.5 - (lineup.length - 1) * gap);
          const lineY = Math.min(...lineup.map((p) => this.py(p.y))) + c / 2;
          for (const p of e.cells) {
            const cx = this.px(p.x) + c / 2;
            const cy = this.py(p.y) + c / 2;
            if (p.toon) {
              // the blob's grand finale
              const k = p.toon;
              const big = k === 'boom' || k === 'squish' ? 3.2 : 2.2;
              this.fx.ring(cx, cy, TOON_TINT[k], c * 0.3, c * big * 1.6, c * 0.3, 0.55);
              this.fx.ring(cx, cy, 0xffffff, c * 0.2, c * big, c * 0.18, 0.4);
              this.fx.burstConfetti(cx, cy, 28, [TOON_TINT[k], 0xffffff, 0xffd34d, 0xff7ad9], 1.3);
              // keep the whole word inside the jar, even for a blob in an edge column or the bottom row
              const word = { boom: 'BOOM!', zap: 'ZAP!', slick: 'POOF!', squish: 'SQUISH!', tick: 'BRRRING!', copy: 'SPLAT!' }[k];
              const half = word.length * c * 0.55 + c * 0.5;
              const wx = Math.min(Math.max(cx, half), W * c - half);
              this.fx.wordPopup(word, wx, Math.min(cy - c * 1.2, (VISIBLE_H - 1.5) * c), c * 1.1, [TOON_TINT[k], 0xffffff, 0xffd34d], 1.2, 'toonWord', 0.9);
              const heavy = k === 'boom' || k === 'squish';
              this.jiggle(heavy ? 0.14 : 0.09);
              this.kick(heavy ? 12 : 7, heavy ? 16 : 9);
              if (k === 'squish') {
                // ten tons land: a dust ring along the floor of the jar
                for (let i = 0; i < 18; i++) this.fx.burst(((i + 0.5) / 18) * W * c, VISIBLE_H * c - c * 0.2, 0xd8d0c0, c, 2, 0.8);
                this.fx.ring(cx, VISIBLE_H * c, 0xffffff, c * 0.5, W * c, c * 0.15, 0.5);
              } else if (k === 'tick') {
                // a golden-cyan time ripple washes over the jar
                for (let i = 0; i < 3; i++) this.later(i * 0.12, () => this.fx.ring(cx, cy, i % 2 ? 0xffd34d : 0x9ff3e0, c * 0.4, c * 12, c * 0.18, 0.9));
              } else if (k === 'copy') {
                this.fx.burstConfetti(cx, cy, 24, [PALETTE[this.toonFire?.color ?? 0], 0xffffff], 1.2);
              }
              this.fx.flash(0xffffff, 0.35, 0.25);
              this.fx.ring(cx, cy, 0xffd34d, c * 0.5, c * big * 2.4, c * 0.12, 0.8);
              this.toonVis = null;
              this.toonAwe = { at: this.now, x: p.x, y: p.y, kind: k };
              continue;
            }
            const col = PALETTE[p.color];
            if (p.candy) {
              // a Gumdrop bursts in a puff of sugar
              this.fx.ring(cx, cy, 0xffffff, c * 0.3, c * 1.5, c * 0.14, 0.4);
              this.fx.burstConfetti(cx, cy, 14, [col, 0xffffff, mix(col, 0xffffff, 0.5)], 0.7);
            }
            const boost = 1 + Math.min(this.chainNow - 1, 4) * 0.18;
            this.fx.burst(cx, cy, col, c, Math.round((p.kind === 'jelly' ? 9 : 6) * boost), (p.kind === 'jelly' ? 1.2 : 1) * boost);
            if (this.chainNow >= 2) this.fx.ring(cx, cy, col, c * 0.15, c * 0.9, c * 0.08, 0.3);
            this.fx.stain(cx, cy, col, c);
            this.tintColor = col;
            if (p.kind === 'jelly') {
              hit.add(p.color);
              // now and then a ghost leaves in style; ghosts that popped together hold hands (and sway in step)
              const roll = Math.random();
              const forced = import.meta.env.DEV ? (window as unknown as { __ghostStyle?: GhostStyle }).__ghostStyle : undefined; // dev previews
              const style: GhostStyle = bow && p.x === bow.x && p.y === bow.y ? 'finale' : group ? 'plain' : (forced ?? (roll < 0.1 ? 'halo' : roll < 0.2 ? 'hat' : roll < 0.3 ? 'bonk' : 'plain'));
              const slot = lineup.findIndex((q) => q.x === p.x && q.y === p.y);
              this.fx.ghost(cx, cy, col, style, group, group ? groupSeed : undefined, group ? { x: lineX0 + slot * gap, y: lineY, slot } : undefined);
            }
            sx += p.x;
            sy += p.y;
            // neighbours jump out of their skin
            for (let dy = -2; dy <= 2; dy++)
              for (let dx = -2; dx <= 2; dx++) {
                const n = game.board.get(p.x + dx, p.y + dy);
                if (n?.kind === 'jelly') {
                  const nk = (p.y + dy) * W + p.x + dx;
                  this.startle.set(nk, this.now + Math.random() * 0.08);
                  // A: once the fright passes, it turns to watch the ghost float off and waves goodbye
                  if (p.kind === 'jelly') this.farewell.set(nk, { at: this.now + 0.45 + Math.random() * 0.1, x: p.x, y: p.y });
                }
              }
          }
          this.lastPop = { x: sx / e.cells.length, y: sy / e.cells.length, t: this.now };
          this.tintLife = 0.8;
          const counts = game.jelliesByColor();
          for (const col of hit) if (counts[col] === 0) wiped.push(col);
          this.trio.onPop(hit, counts, this.now);
          for (const col of wiped) {
            const word = pickFarewell(['Ruby', 'Cobalt', 'Amber'][col]);
            // longer goodbyes shrink a little so they still fit across the jar
            this.fx.wordPopup(word, mid, VISIBLE_H * c * 0.18, c * 0.7 * Math.min(1, 11 / word.length), [PALETTE[col], 0xffffff], 1.4, 'bye');
          }
          break;
        }
        case 'garbageIn':
          this.letGo = { at: this.now, drops: e.cells.map((p) => ({ x: p.x, color: game.board.get(p.x, p.y)?.color ?? 0 })) };
          this.rippleFrom(e.cells, new Set(), 0.07);
          this.jiggle(0.045);
          break;
        case 'candyMade':
          this.ladder.hop(0, this.now);
          for (const q of e.candies) {
            this.fx.ring(this.px(q.x) + c / 2, this.py(q.y) + c / 2, PALETTE[q.color], c * 0.2, c * 1.1, c * 0.1, 0.35);
            this.fx.burst(this.px(q.x) + c / 2, this.py(q.y) + c / 2, 0xffffff, c, 6, 0.7);
          }
          break;
        case 'candyMerge': {
          this.ladder.hop(e.a.size, this.now);
          const spot = e.into ?? { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, size: 3, color: e.b.color };
          const cx = (spot.x + spot.size / 2) * c;
          const cy = (VISIBLE_H - spot.y - spot.size / 2) * c;
          const cols = [PALETTE[e.a.color], PALETTE[e.b.color], 0xffffff, 0xffe27a];
          const size = e.into?.size ?? 4;
          const own = PALETTE[spot.color];
          const f = feast(e);
          // everything it has to say is said at the candy itself
          const sayY = Math.max(c * 1.3, cy - c * (size * 0.5 + 0.45));
          this.later(e.into ? 0.28 : 0.72, () => {
            this.fx.ring(cx, cy, own, c * 0.5, c * (size + 0.8), c * 0.14, 0.4);
            this.kick(size * 1.5, size * 3);
            this.bodies.kick(spot.x + spot.size / 2, spot.y + spot.size / 2, e.into ? 1.6 + size * 1.3 : 12, e.into ? size + 1.6 : 7);
            this.jiggle(0.02 * size);
            if (!e.into || size === 3) this.fx.wordPopup(e.into ? `${CANDY_NAMES[e.into.size]}!` : 'GRAND POP!', mid, VISIBLE_H * c * 0.3, c * (e.into ? 0.98 : 1.15), [own, 0xffffff], 1.2, 'cheer', e.into ? 0 : 1);
            if (!e.into) {
              this.fx.flash(0xfff3c4, 0.4, 0.4);
              this.fx.ring(cx, cy, 0xffffff, c, c * 9, c * 0.3, 0.7);
            }
          });
          const under = e.jellies - f.ring.length;
          f.ring.forEach((p, i) => {
            const col = PALETTE[game.board.get(p.x, p.y)?.color ?? 0];
            this.later((f.first + f.step * i + f.reach) / FPS, () => {
              this.fx.burst(cx, cy, col, c, 5, 0.7);
              if (i < f.ring.length - 1) this.fx.popup(String(under + i + 1), cx, sayY, 0xffffff, c * (0.8 + 0.03 * i), 'bite');
            });
          });
          this.later(e.into ? f.done / FPS : 0.72, () => {
            if (e.into && e.jellies) {
              this.fx.popup(`Ate ${e.jellies}!`, Math.max(c * 1.4, Math.min((W - 1.4) * c, cx)), sayY, 0xffffff, c * Math.min(1.15, 0.85 + 0.03 * e.jellies), 'bite');
              this.fx.ring(cx, cy, own, c * size * 0.5, c * (size + 2), c * 0.2, 0.45);
              this.kick(2 + e.jellies, 4 + e.jellies);
              this.jiggle(Math.min(0.09, 0.03 + 0.008 * e.jellies));
              this.bodies.kick(cx / c, VISIBLE_H - cy / c, 2 + e.jellies * 0.5, size + 2);
            }
            this.fx.burstConfetti(cx, cy, 8 + size * 5 + e.jellies * 3, cols, 0.8 + size * 0.14);
            if (e.points) this.fx.scorePop(e.points, cx, Math.max(c * 0.6, sayY - c * 0.85), false);
          });
          break;
        }
        case 'untied': {
          for (const q of e.candies) {
            const x = (q.x + q.size / 2) * c;
            const y = (VISIBLE_H - q.y - q.size / 2) * c;
            this.fx.burst(x, y, LICORICE, c, 12, 1.1);
            this.fx.ring(x, y, 0xffffff, c * 0.4, c * 1.7, c * 0.12, 0.35);
            this.bodies.kick(x / c, VISIBLE_H - y / c, 3, 3);
          }
          this.fx.popup('Untied!', mid, VISIBLE_H * c * 0.3, 0xffffff, c * 0.8, 'bite');
          break;
        }
        case 'roll':
          this.bodies.roll(e.id, e.dir, e.columns);
          this.fx.popup('Roll!', mid, VISIBLE_H * c * 0.3, 0xffffff, c * 0.8, 'bite');
          break;
        case 'flatten': {
          // squashed as the ball's edge comes down on them, not when the rules take them
          const wait = rollTime(e.step - 0.55) - rollTime(e.step - 1);
          for (const p of e.cells) {
            const px = (p.x + 0.5) * c;
            const py = (VISIBLE_H - p.y - 0.3) * c;
            this.pancakes.push({ x: p.x, y: p.y, color: p.color, at: this.now + wait, jelly: p.kind === 'jelly' });
            this.later(wait + 0.03, () => this.fx.burst(px, py, PALETTE[p.color], c, 6, 0.8));
          }
          this.later(wait, () => this.kick(3, 4));
          break;
        }
        case 'rollEnd': {
          const q = e.candy;
          const ex = (q.x + 1.5) * c;
          const ey = (VISIBLE_H - q.y - 1.5) * c;
          this.later(0.01, () => {
            // bonk: whatever it ran into feels it
            this.kick(7, 9);
            this.jiggle(0.05);
            this.bodies.kick(q.x + 1.5, q.y + 1.5, 5, 4);
            this.fx.ring(ex + e.dir * c * 1.4, ey, 0xffffff, c * 0.2, c * 1.4, c * 0.14, 0.3);
            if (!e.jellies) return;
            const sayY = Math.max(c * 1.3, ey - c * 1.95);
            this.fx.popup(`Flattened ${e.jellies}!`, Math.max(c * 2.2, Math.min((W - 2.2) * c, ex)), sayY, 0xffffff, c * 0.8, 'bite');
            this.fx.scorePop(e.points, ex, Math.max(c * 0.6, sayY - c * 0.85), false);
          });
          break;
        }
        case 'orderFilled': {
          this.later(0.5, () => {
            this.orders.filled(e.order, this.now);
            this.fx.wordPopup(e.left ? 'Order up!' : 'All done!', mid, VISIBLE_H * c * 0.22, c * 0.85, [0xffe27a, 0xffffff], 1.1, 'cheer', 0.5);
          });
          break;
        }
        case 'rattle':
          this.rattleAt = this.now;
          this.fx.wordPopup('Shake it!', mid, VISIBLE_H * c * 0.3, c * 0.95, [0xff7ad9, 0xffffff, 0x7cf0ff], 1, 'cheer');
          break;
        case 'giftIn':
          this.rippleFrom(e.cells, new Set(), 0.07);
          for (const p of e.cells) this.fx.burst(this.px(p.x) + c / 2, c * 0.6, [PALETTE[game.board.get(p.x, p.y)?.color ?? 0], 0xffe27a, 0xffffff][p.x % 3], c, 7, 0.9);
          if (e.cells.length) this.fx.wordPopup(e.cells.length > 1 ? 'Gifts from you!' : 'A gift from you!', mid, VISIBLE_H * c * 0.24, c * 0.56, [0xffe27a, 0xffffff], 1.2, 'gift');
          else this.fx.wordPopup('No room for your gift!', mid, VISIBLE_H * c * 0.24, c * 0.5, [0xffffff, 0xffb3c8], 1.2, 'gift');
          break;
        case 'rushReady':
          this.fx.wordPopup('Sugar Rush ready!', mid, VISIBLE_H * c * 0.22, c * 0.66, [0xff7ad9, 0xffffff], 1.5, 'rush');
          break;
        case 'rushStart':
          this.fx.wordPopup('SUGAR RUSH!', mid, VISIBLE_H * c * 0.36, c * 1.0, [0xff7ad9, 0xffffff, 0x7cf0ff], 1.5, 'announce', 0.8);
          this.fx.wordPopup('3 in a row pops!', mid, VISIBLE_H * c * 0.47, c * 0.6, [0xffffff, 0xff9fe0], 1.9, 'rush');
          this.fx.flash(0xffffff, 0.25, 0.12); // 3.12+: a quick white flash on the glass, then the stripe draws on (was pink, 0.3 s)
          this.jiggle(0.06);
          for (let i = 0; i < 24; i++) this.fx.burst(Math.random() * W * c, Math.random() * VISIBLE_H * c, [0xff7ad9, 0xffffff, 0x7cf0ff][i % 3], c, 3, 1.1);
          break;
        case 'toonIn':
          this.toonInAt = this.now;
          this.toonLandAt = -9;
          this.toonVis = { x: e.x, y: VISIBLE_H - 0.75, kind: e.kind };
          this.bubbleAt = { x: this.px(e.x) + c / 2, y: this.py(VISIBLE_H - 0.75), h: c };
          {
            // the jar holds while it says its line (typed out in step with its babble), then it parachutes down
            const said = this.onToonSay?.(e.kind, TOON_ARRIVAL[e.kind], 1.5) || TOON_ARRIVAL[e.kind].length * 0.05;
            const tag = this.firstMeet?.(e.kind) ? { text: `${TOON_NAME[e.kind]} · ${TOON_DOES[e.kind]}`, color: TOON_TINT[e.kind] } : undefined;
            this.bubble.say(TOON_ARRIVAL[e.kind], tag ? 3.2 : 2.6, { typeSeconds: said * 0.9, tag });
          }
          break;
        case 'toonFire':
          this.toonFire = { at: this.now, dur: game.clearFrames / FPS, quick: game.clearFrames < TOON_FIRE_FRAMES, kind: e.kind, x: e.x, y: e.y, color: e.color, trigger: e.trigger, cells: e.cells, repainted: e.repainted };
          this.fx.flash(TOON_TINT[e.kind], 0.12, 0.3);
          // its catchphrase, in a bubble by its head: up for the build-up, gone before the bang
          const line = pickLine(e.kind);
          {
            const said = this.onToonSay?.(e.kind, line, this.toonFire.quick ? 0.7 : 1.05) || line.length * 0.045; // done talking before the Jellies start to eep
            this.bubble.say(line, Math.min(1.8, this.toonFire.dur - 0.3), { typeSeconds: said * 0.9 });
          }
          break;
        case 'tickBoost':
          // shown once the alarm goes off, so it doesn't step on the catchphrase
          if (e.meter > 0 || e.seconds > 0 || e.recharged) {
            const word = e.seconds > 0 ? `Rush +${Math.round(e.seconds)} s!` : e.recharged ? 'Rush recharged!' : 'Rush boost!';
            this.later((this.toonFire?.dur ?? FIRE_S) + 0.25, () => this.fx.wordPopup(word, mid, VISIBLE_H * c * 0.22, c * 0.6, [0xff7ad9, 0xffffff, 0x9ff3e0], 1.4, 'rush'));
          }
          break;
        case 'rushEnd':
          break;
        case 'sugarCrash':
          if (e.pops <= 0) {
            this.fx.wordPopup('Rush over', mid, VISIBLE_H * c * 0.3, c * 0.6, [0xffffff, 0xbfc8e6], 1.1, 'rush');
            break;
          }
          // the cash-out: the Rush's pops counted, then paid in one big number
          this.fx.wordPopup('SUGAR CRASH!', mid, VISIBLE_H * c * 0.36, c * 0.95, [0xff7ad9, 0xffffff, 0xffd34d], 1.6, 'announce', 0.7);
          this.fx.wordPopup(`${e.pops} pops`, mid, VISIBLE_H * c * 0.46, c * 0.6, [0xffffff, 0xff9fe0], 1.6, 'rush');
          this.later(0.45, () => {
            this.fx.scorePop(e.bonus, mid, VISIBLE_H * c * 0.56, false);
            this.fx.burstConfetti(mid, VISIBLE_H * c * 0.56, 40, [0xff7ad9, 0xffd34d, 0xffffff, 0x7cf0ff], 1.1);
            this.jiggle(0.05);
          });
          break;
        case 'levelBonus': {
          // the efficiency bonus, tallied under the cleared jar: Drops under par, then a clean jar
          const lines: [string, number][] = [];
          if (e.speedBonus > 0) lines.push([`${e.par - e.drops} ${e.par - e.drops === 1 ? 'Drop' : 'Drops'} to spare  +${e.speedBonus.toLocaleString('en-US')}`, 0x9ff3e0]);
          if (e.clean) lines.push([`Clean jar!  +${e.cleanBonus.toLocaleString('en-US')}`, 0xffd34d]);
          lines.forEach(([text, color], i) =>
            this.later(0.5 + i * 0.45, () => {
              this.fx.wordPopup(text, mid, VISIBLE_H * c * (0.62 + i * 0.09), c * 0.55, [0xffffff, color], 1.8, 'rush');
              this.fx.burstConfetti(mid, VISIBLE_H * c * (0.62 + i * 0.09), 14, [color, 0xffffff], 0.8);
            }),
          );
          break;
        }
        case 'shakeEarned':
          this.later(1.3, () => this.fx.wordPopup('Sugar Shake earned!', mid, VISIBLE_H * c * 0.24, c * 0.6, [0xff9fe0, 0xffffff, 0x9ff3e0], 2.0, 'rush'));
          break;
        case 'shake':
          // the rescue: the jar shakes, and the melted halves fizz away
          this.fx.wordPopup('SUGAR SHAKE!', mid, VISIBLE_H * c * 0.36, c * 1.0, [0xff7ad9, 0xffffff, 0x7cf0ff], 1.8, 'announce', 0.9);
          this.fx.wordPopup('Saved! Once a run', mid, VISIBLE_H * c * 0.47, c * 0.55, [0xffffff, 0xff9fe0], 2.0, 'rush');
          this.fx.flash(0xffd6f2, 0.3, 0.4);
          this.kick(10, 16);
          this.jiggle(0.12);
          for (const p of e.cells) this.fx.burst(this.px(p.x) + c / 2, this.py(p.y) + c / 2, 0xff9fe0, c, 4, 0.9);
          break;
        case 'rushRecharged':
          this.fx.wordPopup('Rush recharged', mid, VISIBLE_H * c * 0.3, c * 0.5, [0xff9fe0, 0xffffff], 1.1, 'rush');
          break;
        case 'speedUp':
          this.fx.wordPopup('Speed up!', mid, VISIBLE_H * c * 0.35, c * 0.75, [0x8fd3ff, 0xffffff]);
          break;
        case 'settled': {
          // the chain is over: its total lands as one big number
          if (this.chainSteps >= 2) {
            const sum = this.chainSum;
            const tier = scoreTier(sum);
            const cols = tier === 3 ? [0xff2a55, 0xff8f4a, 0xffd34d, 0x6be08a, 0x4ab8ff, 0xb57cff] : tier === 2 ? [0xff8f4a, 0xff7ad9, 0xffffff] : [0xffd34d, 0xffffff];
            this.fx.wordPopup(`Chain total +${sum.toLocaleString('en-US')}`, mid, VISIBLE_H * c * 0.3 + c * 1.3, c * (0.5 + tier * 0.08), cols, 1.3, 'chainTotal', 0.5 + tier * 0.2);
            if (tier >= 2) this.fx.burstConfetti(mid, VISIBLE_H * c * 0.3 + c * 1.3, 12 + tier * 8, cols, 0.7);
          }
          this.chainSum = 0;
          this.chainSteps = 0;
          // the streak: a Drop that popped something keeps it going, one that didn't ends it
          if (this.dropLocked && !this.versus) {
            this.dropLocked = false;
            if (this.dropPopped) {
              this.streak++;
              this.streakAt = this.now;
              this.onStreak?.(this.streak, 0);
            } else if (this.streak > 0) {
              const was = this.streak;
              this.streak = 0;
              if (was >= 3) this.fizzAt = this.now;
              this.onStreak?.(0, was);
            }
          }
          break;
        }
        case 'won':
          this.curtainAt = this.now + 0.25;
          for (let i = 0; i < 30; i++) {
            const color = PALETTE[(i % 3) as Color];
            this.fx.burst(Math.random() * W * c, VISIBLE_H * c * (0.3 + Math.random() * 0.6), color, c, 5, 1.4);
          }
          {
            const word = nextWinWord();
            // long cheers shrink so they always fit across the jar
            this.fx.wordPopup(word, mid, VISIBLE_H * c * 0.4, c * 1.05 * Math.min(1, 11 / word.length), undefined, 1.6);
          }
          this.jiggle(0.09);
          break;
        case 'lost':
          this.kick(5, 14);
          this.jiggle(0.07);
          this.fx.wordPopup(e.outOfDrops ? 'Out of Drops!' : 'Overflow!', mid, VISIBLE_H * c * 0.4, c * (e.outOfDrops ? 0.85 : 1.0), [0xff2a55, 0xffffff], 1.6);
          break;
        case 'chameleon':
          // the Jellies shift flavor: a rainbow ripple through them, and a word over the jar
          this.rippleFrom(e.cells, new Set(), 0.05);
          this.jiggle(0.04);
          for (const p of e.cells.slice(0, 24)) this.fx.burst(this.px(p.x) + c / 2, this.py(p.y) + c / 2, PALETTE[(game.board.get(p.x, p.y)?.color ?? 0) as Color], c, 3, 0.6);
          this.fx.wordPopup('Color shift!', mid, VISIBLE_H * c * 0.3, c * 0.75, RAINBOW_WORD, 1.2, 'rush');
          break;
        case 'relayJar':
          this.jiggle(0.08);
          this.fx.burstConfetti(mid, VISIBLE_H * c * 0.35, 30, RAINBOW_WORD, 0.9);
          this.fx.wordPopup(e.jar === e.of ? 'Last jar!' : `Jar ${e.jar} of ${e.of}!`, mid, VISIBLE_H * c * 0.38, c * 0.95, RAINBOW_WORD, 1.4, 'announce', 0.6);
          break;
      }
    }
    return { wiped };
  }

  /** Dims the jar away from the blob (soft rings, darker further out) and lights the spot it stands in. */
  private spotlight(g: Graphics, bx: number, by: number, k: number, tint: number, t: number): void {
    if (k <= 0) return;
    const c = this.cell;
    const jarW = W * c;
    const jarH = VISIBLE_H * c;
    const far = Math.hypot(Math.max(bx, jarW - bx), Math.max(by, jarH - by)) + c;
    const r0 = c * 1.6;
    const steps = 7;
    const w = (far - r0) / steps;
    for (let i = 0; i < steps; i++) {
      const r = r0 + w * (i + 0.5);
      g.circle(bx, by, r).stroke({ width: w + 1, color: 0x0b0716, alpha: k * (0.08 + 0.3 * (i / (steps - 1))) });
    }
    const p = 0.85 + 0.15 * Math.sin(t * 9);
    g.circle(bx, by, c * 1.5).fill({ color: tint, alpha: 0.1 * k * p });
    g.circle(bx, by, c * 0.95).fill({ color: 0xffffff, alpha: 0.07 * k * p });
  }

  /**
   * A finger has the parachuting blob (3.26+): the same corner brackets a gripped Drop gets, and a lane down to where
   * it would land in its column, so it's plain the grab took and where the blob is headed.
   */
  private renderToonGrab(g: Graphics, game: Game, px: number, py: number, t: number, dt: number, grab: boolean): void {
    const target = grab ? 1 : 0;
    this.toonGrabAmt += (target - this.toonGrabAmt) * Math.min(1, dt * (target ? 22 : 12));
    const k = this.toonGrabAmt;
    const at = game.toonSteer;
    if (k < 0.02 || !at) return;
    const c = this.cell;
    const left = px;
    const right = px + c;
    const top = py;
    const bottom = py + c;
    let floor = 0;
    for (let y = at.y - 1; y >= 0; y--)
      if (game.board.get(at.x, y)) {
        floor = y + 1;
        break;
      }
    const land = this.py(floor) + c;
    if (land > bottom + 2) {
      g.rect(left, bottom, c, land - bottom).fill({ color: 0xffffff, alpha: 0.06 * k });
      g.rect(left, bottom, 1.5, land - bottom).fill({ color: 0xffffff, alpha: 0.16 * k });
      g.rect(right - 1.5, bottom, 1.5, land - bottom).fill({ color: 0xffffff, alpha: 0.16 * k });
    }
    const pad = c * (0.1 + (1 - k) * 0.35) + Math.sin(t * 6) * c * 0.02;
    const L = c * 0.3;
    const bx0 = left - pad;
    const bx1 = right + pad;
    const by0 = top - pad;
    const by1 = bottom + pad;
    for (const [x, y, sx, sy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]] as const) {
      g.moveTo(x, y + sy * L).lineTo(x, y).lineTo(x + sx * L, y);
    }
    g.stroke({ width: Math.max(2, c * 0.07), color: 0xffffff, alpha: 0.85 * k, cap: 'round', join: 'round' });
  }

  /**
   * Blast preview (3.27+): while the blob can be steered, a ring in its tint marks each landing spot that would set it
   * off, and where it's headed now, the cells it would pop are outlined. Aiming it becomes a choice, not a surprise.
   */
  private renderToonPreview(g: Graphics, game: Game, kind: ToonKind, t: number): void {
    const at = game.toonSteer;
    if (!at) {
      this.toonPrev = null;
      return;
    }
    const key = `${game.version}:${at.x}:${at.y}:${game.rushing}`;
    if (this.toonPrev?.key !== key) this.toonPrev = { key, ...toonPreview(game.board, at.x, at.y, game.rushing ? TOON_RUSH_RUN : TOON_RUN) };
    const c = this.cell;
    const tint = TOON_TINT[kind];
    const pulse = 0.75 + 0.25 * Math.sin(t * 7);
    for (const s of this.toonPrev.spots) {
      if (!s.hot || s.y >= VISIBLE_H) continue;
      const here = s.x === at.x;
      const cx = this.px(s.x) + c / 2;
      const cy = this.py(s.y) + c / 2;
      const r = c * (here ? 0.46 : 0.36);
      g.circle(cx, cy, r).fill({ color: tint, alpha: (here ? 0.22 : 0.12) * pulse });
      g.circle(cx, cy, r).stroke({ width: Math.max(2, c * (here ? 0.08 : 0.06)), color: tint, alpha: (here ? 0.95 : 0.6) * pulse });
      if (!here) {
        // a small chevron over it: "drop it here"
        const ay = cy - c * 0.62;
        g.moveTo(cx - c * 0.14, ay - c * 0.08).lineTo(cx, ay + c * 0.06).lineTo(cx + c * 0.14, ay - c * 0.08)
          .stroke({ width: Math.max(2, c * 0.06), color: tint, alpha: 0.7 * pulse, cap: 'round', join: 'round' });
      }
    }
    for (const p of this.toonPrev.hit) {
      if (p.y >= VISIBLE_H || (p.x === at.x && p.y === this.toonPrev.spots.find((s) => s.x === at.x)?.y)) continue;
      const x = this.px(p.x) + c * 0.06;
      const y = this.py(p.y) + c * 0.06;
      g.roundRect(x, y, c * 0.88, c * 0.88, c * 0.22).fill({ color: tint, alpha: 0.14 * pulse });
      g.roundRect(x, y, c * 0.88, c * 0.88, c * 0.22).stroke({ width: Math.max(1.5, c * 0.05), color: tint, alpha: 0.8 * pulse });
    }
  }

  /** The Toon Blob: parachute in, idle, and its big moment (power beam / sparkles) before it pops. */
  private renderToon(g: Graphics, game: Game, t: number, dt: number, dropCenter: { x: number; y: number } | null, grab: boolean): void {
    const c = this.cell;
    const at = findToon(game.board);
    if (!at) {
      if (game.phase !== 'clearing') this.toonFire = null;
      this.toonVis = null;
      return;
    }
    if (!this.toonVis || this.toonVis.kind !== at.kind) this.toonVis = { x: at.x, y: Math.min(at.y, VISIBLE_H - 0.75), kind: at.kind };
    else if (this.toonVis.x !== at.x) {
      // steered (2.0+): glide over, swinging a little under its parachute
      this.toonSlide = { from: this.toonVis.x, at: t, dir: Math.sign(at.x - this.toonVis.x) };
      this.toonVis.x = at.x;
    }
    const v = this.toonVis;
    const target = Math.min(at.y, VISIBLE_H - 0.75);
    const wasFalling = v.y > target + 0.02;
    // a gentle parachute descent at the game's own pace (3.26+; a fixed 7.5 rows/s before, slower than the game, so it
    // was drawn up to 2 rows above where it really was and slides that looked free were blocked); a lag catches up fast
    const lag = v.y - target;
    v.y = Math.max(target, v.y - dt * Math.max((FPS / TOON_FALL_FRAMES) * 1.1, lag * 14));
    if (wasFalling && v.y <= target + 0.02 && !game.toonDropping) this.toonLandAt = t;
    const falling = v.y > target + 0.02 || game.toonDropping;
    // the show: a startled crouch, then the blob's own build-up, then its power reaches out just before it goes
    const showAge = this.toonFire && game.phase === 'clearing' ? t - this.toonFire.at : -1;
    // the short show (3.27+, a blob already seen go off this run): a quick line, no crouch, straight into its act
    const quick = !!this.toonFire?.quick;
    const talkS = quick ? QUICK_TALK_S : TALK_S;
    const crouchS = quick ? 0 : CROUCH_S;
    const fireS = this.toonFire?.dur ?? FIRE_S;
    const actAge = showAge - talkS;
    const crouch = crouchS && showAge >= 0 && actAge >= 0 && actAge < crouchS ? Math.sin((actAge / crouchS) * Math.PI) : 0;
    const fire = showAge >= 0 ? Math.max(0.001, Math.min(1, (actAge - crouchS) / (fireS - talkS - crouchS - 0.1))) : 0;

    let sx = 1;
    let sy = 1;
    let rot = 0;
    let dy = 0;
    const la = t - this.toonLandAt;
    if (la >= 0 && la < 0.35) {
      const s = Math.exp(-la * 9) * Math.cos(la * 26);
      sy *= 1 - 0.22 * s;
      sx *= 1 + 0.16 * s;
    } else if (!falling && !fire) {
      const b = Math.sin(t * 6);
      sy *= 1 + b * 0.03;
      sx *= 1 - b * 0.02;
      if (at.kind === 'tick') rot = Math.sin(t * 3.2) * 0.12; // tick... tock, like a metronome
    }
    if (crouch) {
      sy *= 1 - 0.25 * crouch; // "uh-oh!": it ducks, then springs up into its act
      sx *= 1 + 0.18 * crouch;
    }
    if (fire) {
      if (at.kind === 'boom') {
        const s = 1 + 0.5 * Math.min(1, fire / 0.8);
        sx = sy = s * (1 + Math.sin(t * 60) * 0.03 * fire);
      } else if (at.kind === 'zap') rot = fire * Math.PI * 4;
      else if (at.kind === 'squish') {
        // the bellows pull it up and up, wobbling with the strain, ready to come down like an anvil
        const u = Math.min(1, fire / 0.9);
        sy = 1 + 1.4 * (1 - (1 - u) ** 2);
        sx = 1 - 0.15 * u + Math.sin(t * 45) * 0.03 * u;
      } else if (at.kind === 'tick') {
        // rattling itself silly
        rot = Math.sin(t * 55) * 0.18 * Math.min(1, fire * 2);
        sx = sy = 1 + 0.25 * Math.min(1, fire * 1.5);
      } else if (at.kind === 'copy') {
        // a mime's bow, then a hop with its gloves up
        dy = -Math.max(0, Math.sin(Math.min(1, (fire - 0.3) / 0.7) * Math.PI)) * c * 0.45;
        if (fire < 0.3) rot = -Math.sin((fire / 0.3) * Math.PI) * 0.35;
      } else dy = -Math.sin(Math.min(1, fire) * Math.PI) * c * 0.7;
    }
    let px = this.px(at.x);
    const sl = this.toonSlide;
    if (sl) {
      const u = Math.min(1, (t - sl.at) / 0.12);
      px += (this.px(sl.from) - this.px(at.x)) * (1 - u) * (1 - u);
      if (falling) rot += -sl.dir * 0.22 * Math.sin(Math.min(1, (t - sl.at) / 0.45) * Math.PI);
      if (t - sl.at > 0.5) this.toonSlide = null;
    }
    const py = this.py(v.y);
    let look = { x: 0, y: 0 };
    if (dropCenter) {
      const vx = dropCenter.x - at.x;
      const vy = -(dropCenter.y - v.y);
      const len = Math.hypot(vx, vy) || 1;
      look = { x: vx / len, y: vy / len };
    } else look = { x: Math.sin(t * 0.7) * 0.8, y: Math.cos(t * 0.5) * 0.3 };

    if (showAge >= 0) this.spotlight(g, px + c / 2, this.py(at.y) + c / 2, Math.min(1, showAge / 0.3), TOON_TINT[at.kind], t);
    placeUnit(g, px, py + dy, c, sx, sy, rot, 0.5, rot ? 0.5 : 1);
    if (falling) drawParachute(g, c, t, Math.min(1, (t - this.toonInAt) / 0.3));
    if (game.toonSteer) {
      // it can be steered (2.0+): little arrows either side, nudging outward in a slow pulse
      g.resetTransform();
      const k = 0.55 + 0.45 * Math.sin(t * 6);
      const ay = py + c * 0.5;
      for (const d of [-1, 1]) {
        const ax = px + c / 2 + d * c * (0.85 + 0.08 * k);
        if ((d < 0 && at.x === 0) || (d > 0 && at.x === W - 1)) continue;
        g.moveTo(ax - d * c * 0.1, ay - c * 0.16).lineTo(ax + d * c * 0.08, ay).lineTo(ax - d * c * 0.1, ay + c * 0.16)
          .stroke({ width: Math.max(2.5, c * 0.09), color: 0xffffff, alpha: 0.55 + 0.35 * k, cap: 'round', join: 'round' });
      }
      placeUnit(g, px, py + dy, c, sx, sy, rot, 0.5, rot ? 0.5 : 1);
    }
    else if (la >= 0 && la < 0.25) drawParachute(g, c, t, 1 - la / 0.25);
    drawToon(g, at.kind, c, { t, fire, look, accent: at.kind === 'copy' ? this.copyAccent(game, at.x, at.y) : undefined });
    g.resetTransform();
    this.bubbleAt = { x: px + c / 2, y: py + dy + c - c * sy * 1.1, h: c * sy };
    this.renderToonGrab(g, game, px, py, t, dt, grab && !!game.toonSteer);
    this.renderToonPreview(g, game, at.kind, t);

    // power preview of the big moment, in jar space
    const f = this.toonFire;
    if (!f || !fire) return;
    const bx = px + c / 2;
    const by = this.py(at.y) + c / 2;
    if (f.kind === 'zap' && fire > 0.25) {
      const a = Math.min(1, (fire - 0.25) / 0.2);
      // a lightning cross: its whole row and its whole column
      for (const horiz of [true, false]) {
        const pts: number[] = [];
        const n = horiz ? 14 : 24;
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const j = (i % 2 ? 1 : -1) * c * 0.18 * Math.sin(t * 50 + i + (horiz ? 0 : 7));
          if (horiz) pts.push(u * W * c, by + j);
          else pts.push(bx + j, u * VISIBLE_H * c);
        }
        g.poly(pts, false).stroke({ width: c * 0.28, color: 0x7cf0ff, alpha: 0.35 * a });
        g.poly(pts, false).stroke({ width: c * 0.1, color: 0xffffff, alpha: 0.95 * a });
        g.poly(pts, false).stroke({ width: c * 0.04, color: 0xffd34d, alpha: a });
      }
    } else if (f.kind === 'slick') {
      // stars and little doves fly to each Jelly it picked
      const trig = new Set(f.trigger.map((p) => p.y * W + p.x));
      const targets = f.cells.filter((p) => !trig.has(p.y * W + p.x) && !(p.x === f.x && p.y === f.y));
      const k = Math.min(1, fire / 0.75);
      targets.forEach((p, i) => {
        const tx = this.px(p.x) + c / 2;
        const ty = this.py(p.y) + c / 2;
        const e = 1 - (1 - k) ** 3;
        const x = bx + (tx - bx) * e + Math.sin(k * Math.PI) * c * (i % 2 ? 0.8 : -0.8);
        const y = by + (ty - by) * e - Math.sin(k * Math.PI) * c * 1.2;
        star(g, x, y, c * 0.18, i % 2 ? 0xffffff : PALETTE[f.color]);
        star(g, x, y, c * 0.08, 0xffd34d);
      });
    } else if (f.kind === 'squish') {
      // its shadow spreads over the jar as it rises, darker and wider
      const u = Math.min(1, fire / 0.9);
      g.ellipse(bx, by + c * 0.45, c * (0.6 + 2.6 * u), c * (0.15 + 0.2 * u)).fill({ color: 0x000000, alpha: 0.12 + 0.2 * u });
    } else if (f.kind === 'tick' && fire > 0.2) {
      // the alarm's sound waves ring out from it
      for (let i = 0; i < 3; i++) {
        const u = (t * 2.2 + i / 3) % 1;
        g.circle(bx, by, c * (0.6 + u * 3.2)).stroke({ width: c * 0.08, color: i % 2 ? 0xffd34d : 0x9ff3e0, alpha: 0.5 * (1 - u) * Math.min(1, (fire - 0.2) * 3) });
      }
    } else if (f.kind === 'copy') {
      // paint-splat beams, one neighbour at a time
      f.repainted.forEach((p, i) => {
        const at0 = this.splatAt(i);
        const age = showAge - at0;
        if (age < -0.12 || age > 0.25) return;
        const tx = this.px(p.x) + c / 2;
        const ty = this.py(p.y) + c / 2;
        const k = Math.max(0, Math.min(1, (age + 0.12) / 0.12));
        g.moveTo(bx, by).lineTo(bx + (tx - bx) * k, by + (ty - by) * k).stroke({ width: c * 0.12 * (1 - Math.max(0, age) / 0.25), color: PALETTE[f.color], alpha: 0.9, cap: 'round' });
        if (age >= 0) {
          const r = c * (0.35 + 0.25 * Math.min(1, age / 0.08));
          for (let j = 0; j < 6; j++) {
            const a = j * 1.05 + i;
            g.circle(tx + Math.cos(a) * r * 0.9, ty + Math.sin(a) * r * 0.9, c * 0.07).fill({ color: PALETTE[f.color], alpha: 1 - age / 0.25 });
          }
        }
      });
    } else if (f.kind === 'boom' && fire > 0.6) {
      // the blast zone glows just before it goes
      g.roundRect(this.px(f.x - 1), this.py(f.y + 1), c * 3, c * 3, c * 0.3).fill({ color: 0xff6a3d, alpha: 0.25 * (fire - 0.6) / 0.4 });
    }
  }

  /** Copy-Cat: when the paint beam reaches its i-th repainted neighbour (seconds into the show). */
  private splatAt(i: number): number {
    return this.toonFire?.quick ? QUICK_TALK_S + 0.05 + i * 0.05 : CROUCH_S + 0.15 + i * 0.11;
  }

  /** Copy-Cat's eyes and beret take on the most common color around it. */
  private copyAccent(game: Game, x: number, y: number): number | undefined {
    const n = [0, 0, 0];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = game.board.get(x + dx, y + dy);
        if (cell && !cell.toon) n[cell.color]++;
      }
    const best = n.indexOf(Math.max(...n));
    return n[best] ? PALETTE[best as Color] : undefined;
  }

  /**
   * Rainbow Ribbon's twist pill (top right, under the Drop button): Chameleon Jellies shows three flavor dots and the Drops until they shift (it throbs
   * on the last one); a Relay shows which jar this is. Hidden on every other stage.
   */
  private renderTwistPill(game: Game, t: number): void {
    const cham = game.chameleonIn;
    const relay = game.relayOf > 1;
    const over = game.phase === 'won' || game.phase === 'lost';
    this.twistPill.visible = !over && (cham !== null || relay);
    if (!this.twistPill.visible) {
      this.twistPillShown = '';
      return;
    }
    const c = this.cell;
    const fs = this.lipFont(Math.max(12, Math.round(c * 0.36)));
    const text = cham !== null ? (cham === 1 ? 'Shift next!' : `Shift in ${cham}`) : `Jar ${game.relayJar}/${game.relayOf}`;
    const key = `${text}|${fs}`;
    const dots = cham !== null;
    if (key !== this.twistPillShown) {
      this.twistPillShown = key;
      this.twistPillText.style.fontSize = fs;
      this.twistPillText.text = text;
      const g = this.twistPillBg.clear();
      const r = fs * 0.24;
      const lead = dots ? fs * 0.35 + r * 6.4 + fs * 0.25 : fs * 0.55;
      const w = lead + this.twistPillText.width + fs * 0.55;
      const h = fs * 1.5;
      g.roundRect(0, -h / 2, w, h, h / 2).fill({ color: cham === 1 ? 0xffe3f2 : 0xffffff }).stroke({ width: Math.max(2, fs * 0.14), color: INK });
      if (dots) for (let i = 0; i < 3; i++) g.circle(fs * 0.35 + r + i * r * 2.2, 0, r).fill({ color: PALETTE[i as Color] }).stroke({ width: 1.2, color: INK });
      this.twistPillText.position.set(lead, 0);
    }
    const throb = cham === 1 ? 1 + Math.max(0, Math.sin(t * 8)) * 0.07 : 1;
    this.twistPill.scale.set(throb);
    const w = this.twistPill.width / throb;
    if (this.lip) {
      // 3.33+: on the lip's right end, out of the play area
      this.twistPill.position.set(W * c * this.stretch - w, this.lip.y);
    } else {
      // under the Fast Drop button in the top-right corner, right-aligned
      this.twistPill.position.set(W * c * this.stretch - w - c * 0.2, c * 1.95);
    }
  }

  private giftPill = new Container();
  private giftPillBg = new Graphics();
  private giftPillText = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 14, fill: INK } });
  private giftPillShown = '';

  /**
   * Duet Hall (4.3+): gifts on their way. From GIFT_SEEN Drops out, each hangs at the top of its column as a ribboned
   * piece, the next one with a dotted line down to where it will land; and a pill on the lip says "Blue in 3 Drops".
   */
  private renderGifts(fx: Graphics, game: Game, t: number): void {
    const over = game.phase === 'won' || game.phase === 'lost';
    const next = over ? undefined : game.gifts[0];
    // the Drop in play is number drops + 1; between Drops it's the one about to come
    const now = game.drops + (game.active ? 1 : 0);
    const left = next ? next.drop - now : 0;
    this.giftPill.visible = !!next;
    if (!next) {
      this.giftPillShown = '';
      return;
    }
    const c = this.cell;
    for (let i = game.gifts.length - 1; i >= 0; i--) {
      const gift = game.gifts[i];
      const away = gift.drop - now;
      if (away > GIFT_SEEN) continue;
      const lead = gift.drop === next.drop;
      const col = PALETTE[gift.color];
      const cx = gift.x * c + c / 2;
      // over the outer columns, below the Sugar Rush and Drop buttons in the corners (unless they're in the tray)
      const top = !this.dock && (gift.x < 2 || gift.x >= W - 2) ? c * 2 : c * 0.5;
      const cy = top + Math.sin(t * 3 + gift.x) * c * 0.05;
      const near = 1 - Math.max(0, away - 1) / GIFT_SEEN;
      if (lead) {
        let y = VISIBLE_H - 1;
        while (y >= 0 && !game.board.get(gift.x, y)) y--;
        const end = this.py(y + 1) + c * 0.5;
        for (let d = top + c * 0.65; d < end; d += c * 0.42) fx.circle(cx, d, Math.max(1.6, c * 0.05)).fill({ color: col, alpha: 0.25 + 0.4 * near });
        if (y + 1 < VISIBLE_H - 1) fx.roundRect(gift.x * c + c * 0.12, this.py(y + 1) + c * 0.12, c * 0.76, c * 0.76, c * 0.24).stroke({ width: Math.max(1.5, c * 0.05), color: col, alpha: 0.35 + 0.45 * near });
      }
      const s = c * (lead ? 0.6 + 0.12 * near : 0.5);
      const alpha = lead ? 0.95 : 0.55;
      fx.roundRect(cx - s / 2, cy - s / 2, s, s, s * 0.3).fill({ color: col, alpha }).stroke({ width: Math.max(1.5, c * 0.05), color: INK, alpha });
      this.ribbon(fx, cx, cy, s, alpha);
    }

    const fs = this.lipFont(Math.max(12, Math.round(c * 0.36)));
    const name = ['Red', 'Blue', 'Yellow'][next.color];
    const short = this.twistPill.visible; // Costume Change's flavor countdown is up there too
    const text = left <= 1 ? (short ? 'next!' : `${name} next!`) : short ? `in ${left}` : `${name} in ${left} Drops`;
    const key = `${text}|${fs}|${next.color}`;
    if (key !== this.giftPillShown) {
      this.giftPillShown = key;
      this.giftPillText.style.fontSize = fs;
      this.giftPillText.text = text;
      const s = fs * 0.95;
      const lead = fs * 0.45 + s + fs * 0.3;
      const w = lead + this.giftPillText.width + fs * 0.55;
      const h = fs * 1.5;
      const g = this.giftPillBg.clear();
      g.roundRect(0, -h / 2, w, h, h / 2).fill({ color: left <= 1 ? 0xfff0b8 : 0xffffff }).stroke({ width: Math.max(2, fs * 0.14), color: INK });
      g.roundRect(fs * 0.45, -s / 2, s, s, s * 0.28).fill({ color: PALETTE[next.color] }).stroke({ width: 1.4, color: INK });
      this.ribbon(g, fs * 0.45 + s / 2, 0, s, 1);
      this.giftPillText.position.set(lead, 0);
    }
    const throb = left <= 1 ? 1 + Math.max(0, Math.sin(t * 8)) * 0.06 : 1;
    this.giftPill.scale.set(throb);
    const w = this.giftPill.width / throb;
    const right = this.twistPill.visible ? this.twistPill.x - 6 : W * c * this.stretch - (this.lip ? 0 : c * 0.2);
    this.giftPill.position.set(right - w, this.lip ? this.lip.y : c * 1.95);
  }

  /** A gift's gold ribbon and bow, on a piece of size `s` centred at (x, y). */
  private ribbon(g: Graphics, x: number, y: number, s: number, alpha: number): void {
    const gold = 0xffe27a;
    const w = Math.max(1.5, s * 0.13);
    g.rect(x - w / 2, y - s * 0.4, w, s * 0.8).fill({ color: gold, alpha });
    g.rect(x - s * 0.4, y - w / 2, s * 0.8, w).fill({ color: gold, alpha });
    for (const d of [-1, 1]) g.ellipse(x + d * s * 0.15, y - s * 0.12, s * 0.15, s * 0.1).fill({ color: gold, alpha }).stroke({ width: Math.max(0.8, s * 0.04), color: INK, alpha: alpha * 0.8 });
  }

  /** A pill's type size: as asked, or smaller so the pill (1.5× its type) fits the lip's height. */
  private lipFont(fs: number): number {
    return this.lip ? Math.max(10, Math.min(fs, Math.floor(this.lip.h / 1.45))) : fs;
  }

  /** Dizzy-Tick's pocket-watch pill: how many Drops are still frozen in time, and a ring with the current one's seconds left. */
  private renderTickPill(game: Game, t: number): void {
    const n = game.phase === 'won' || game.phase === 'lost' ? 0 : game.tickHover;
    this.tickPill.visible = n > 0;
    if (!n) {
      this.tickPillShown = -1;
      return;
    }
    const c = this.cell;
    const fs = this.lipFont(Math.max(12, Math.round(c * 0.38)));
    if (n !== this.tickPillShown || this.tickPillText.style.fontSize !== fs) {
      this.tickPillShown = n;
      this.tickPillText.style.fontSize = fs;
      this.tickPillText.text = `×${n}`;
      const g = this.tickPillBg.clear();
      const r = fs * 0.55;
      const w = r * 2 + fs * 0.35 + this.tickPillText.width + fs * 0.6;
      const h = fs * 1.5;
      g.roundRect(0, -h / 2, w, h, h / 2).fill({ color: 0xffffff }).stroke({ width: Math.max(2, fs * 0.14), color: INK });
      // a little pocket watch
      const wx = fs * 0.35 + r;
      g.circle(wx, 0, r).fill({ color: 0xfff2c0 }).stroke({ width: Math.max(1.5, fs * 0.1), color: INK });
      g.rect(wx - r * 0.2, -r * 1.35, r * 0.4, r * 0.35).fill({ color: 0xe0b54a });
      g.moveTo(wx, 0).lineTo(wx, -r * 0.6).moveTo(wx, 0).lineTo(wx + r * 0.45, 0).stroke({ width: Math.max(1.5, fs * 0.09), color: INK, cap: 'round' });
      this.tickPillText.position.set(wx + r + fs * 0.3, 0);
      this.tickPillWatch = { x: wx, r, fs };
    }
    // the frozen Drop's time left, running down clockwise from 12 o'clock (urgent pink in the last 2 s)
    const ring = this.tickPillRing.clear();
    if (game.frozen) {
      const { x, r, fs: f } = this.tickPillWatch;
      const left = game.hoverTimer / TICK_HOVER_FRAMES;
      const urgent = game.hoverTimer < 2 * FPS;
      const rr = r + f * 0.13;
      const a0 = -Math.PI / 2;
      ring.arc(x, 0, rr, a0, a0 + Math.PI * 2).stroke({ width: Math.max(2, f * 0.13), color: INK, alpha: 0.15 });
      ring.moveTo(x + Math.cos(a0) * rr, Math.sin(a0) * rr)
        .arc(x, 0, rr, a0, a0 + Math.PI * 2 * left)
        .stroke({ width: Math.max(2, f * 0.13), color: urgent && Math.floor(t * 6) % 2 ? 0xff2a55 : 0x9b5cff, cap: 'round' });
    }
    // ticks: a tiny tock every second
    const tock = Math.max(0, 1 - ((t % 1) / 0.12));
    this.tickPill.scale.set(1 + tock * 0.06);
    if (this.lip) {
      // 3.33+: on the lip's right end (left of the twist pill when a Rainbow stage has one too)
      const right = this.giftPill.visible ? this.giftPill.x - 6 : this.twistPill.visible ? this.twistPill.x - 6 : W * c * this.stretch;
      this.tickPill.position.set(right - this.tickPill.width / this.tickPill.scale.x, this.lip.y);
    } else this.tickPill.position.set(Math.max(c * 0.2, (SPAWN_X - 1.9) * c) * this.stretch, c * 0.6);
  }

  /** The final bow's spotlight: the jar dims around the last Jelly, with a soft beam from above; it fades out after the pop. */
  private renderFinale(game: Game, finAge: number, t: number): void {
    const g = this.finaleG.clear();
    const f = this.finale;
    if (!f) return;
    const c = this.cell;
    const k = finAge >= 0 ? Math.min(1, finAge / 0.3) : f.popAt >= 0 ? Math.max(0, 1 - (t - f.popAt) / 0.5) : 0;
    if (k <= 0) {
      if (f.popAt >= 0) this.finale = null;
      return;
    }
    const jx = this.px(f.x) + c / 2;
    const jy = this.py(f.y) + c / 2;
    const r = c * (1.05 + 0.04 * Math.sin(t * 5));
    g.rect(-8, -8, W * c + 16, VISIBLE_H * c + 16).fill({ color: INK, alpha: 0.55 * k });
    g.circle(jx, jy, r).cut();
    g.poly([jx - c * 0.35, -8, jx + c * 0.35, -8, jx + r * 0.95, jy, jx - r * 0.95, jy]).fill({ color: 0xfff3c4, alpha: 0.1 * k });
    for (const [rr, al] of [[1, 0.35], [1.12, 0.15]] as const) g.circle(jx, jy, r * rr).stroke({ width: c * 0.06, color: 0xfff3c4, alpha: al * k });
    if (finAge >= 0) this.bubbleAt = { x: jx, y: jy - c * 0.62, h: c * 1.1 };
    void game;
  }

  render(game: Game, t: number, dt: number, opts: RenderOpts): void {
    // 3.9+ hitstop: on a chain's impact frame the jar's own clock (idle wobble, bubbles, glitter, particles, faces)
    // stands still for a moment while the pop plays on. The game itself never waits: pops and falls follow it.
    if (this.freezeLeft > 0) {
      const f = Math.min(dt, this.freezeLeft);
      this.freezeLeft -= f;
      this.frozenFor += f;
      dt -= f;
    }
    this.realNow = t;
    t -= this.frozenFor;
    this.now = t;
    const c = this.cell;
    const jarW = W * c;
    const jarH = VISIBLE_H * c;

    // 3.8+: only when something is due (both lists were copied every frame)
    if (this.scheduled.some((s) => t >= s.at)) {
      const due = this.scheduled.filter((s) => t >= s.at);
      this.scheduled = this.scheduled.filter((s) => t < s.at);
      for (const s of due) s.fn();
    }

    // camera shake
    const sh = this.shakeLeft();
    if (sh > 0) {
      // two out-of-step wobbles per axis (about 15 and 23 Hz): a smooth rattle instead of white noise
      const a = this.realNow - this.shakeAt;
      this.pivot.set(sh * (0.65 * Math.sin(a * 94 + 1.3) + 0.35 * Math.sin(a * 147 + 4.1)), sh * (0.65 * Math.sin(a * 103 + 2.2) + 0.35 * Math.sin(a * 139 + 0.4)));
    } else {
      this.shakeDur = 0;
      this.pivot.set(0, 0);
    }

    // jar jiggle: damped squash-and-stretch of the whole jar
    const ja = t - this.jigAt;
    const jig = this.jigAmp * Math.exp(-ja * 7) * Math.cos(ja * 26);
    this.jarLayer.scale.set(this.stretch * (1 + jig * 0.6), 1 - jig);
    // Shake the Jar: grabbed and rattled side to side, harder and harder, until everything comes loose
    const ra = t - this.rattleAt;
    const rs = RATTLE_FRAMES / FPS;
    const grip = ra < 0 || ra > rs + 0.5 ? 0 : ra < rs ? 0.45 + 0.55 * (ra / rs) : Math.exp(-(ra - rs) * 9);
    this.jarLayer.rotation = Math.sin(ra * 44) * 0.022 * grip;
    this.jarLayer.position.x = this.jarX + Math.sin(ra * 44 + 0.7) * c * 0.13 * grip;

    // liquid tint + danger glow
    const tg = this.tintG.clear();
    if (this.tintLife > 0) {
      this.tintLife -= dt;
      tg.roundRect(-6, -6, jarW + 12, jarH + 12, 18).fill({ color: this.tintColor, alpha: T.tintAlpha * Math.max(0, this.tintLife / 0.8) });
    }
    if (game.feel) drawFeel(tg, game.feel, c, t);
    const danger = game.dangerous;
    if (game.rushing) {
      tg.roundRect(-6, -6, jarW + 12, jarH + 12, 18).fill({ color: 0xff7ad9, alpha: 0.07 + 0.03 * Math.sin(t * 6) });
      // glitter: stars twinkle on and off all over the jar, each popping up somewhere new every twinkle;
      // they fade in as the Rush starts and out as it ends
      const age = (RUSH_FRAMES - game.rushFrames) / 60;
      const fade = Math.min(1, age / 0.5, game.rushFrames / 60 / 0.6);
      // 3.9+: softer (0.85 before), and softer still in the falling Drop's columns, so it never hides the Drop
      const laneX = game.active ? dropCells(game.active).map((p) => p.x) : [];
      const laneL = laneX.length ? Math.min(...laneX) * c : -1;
      const laneR = laneX.length ? (Math.max(...laneX) + 1) * c : -1;
      for (let i = 0; i < GLITTER_N; i++) {
        const per = 1.1 + (i % 7) * 0.17;
        const u = t / per + i * 0.381;
        const cyc = Math.floor(u);
        const k = Math.sin((u - cyc) * Math.PI);
        if (k <= 0.02) continue;
        const h = (n: number) => {
          const v = Math.sin((cyc * 97.3 + i * 13.7 + n) * 12.9898) * 43758.5453;
          return v - Math.floor(v);
        };
        const r = c * (0.08 + 0.12 * h(3)) * (0.4 + 0.6 * k);
        const gx = h(1) * jarW;
        star(tg, gx, h(2) * jarH, r, GLITTER_COLORS[i % GLITTER_COLORS.length], (gx >= laneL && gx <= laneR ? 0.3 : 0.55) * k * fade);
      }
    }
    if (danger) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 10);
      tg.roundRect(-6, -6, jarW + 12, c * 4, 18).fill({ color: DANGER, alpha: 0.06 + 0.06 * pulse });
    }
    // jar mouth: a run is lost only when the two spawn columns are blocked, so warn right there.
    // Amber from 11 high, pulsing red as it nears the top.
    let mouthTop = 0;
    for (const x of [SPAWN_X, SPAWN_X + 1]) for (let y = VISIBLE_H - 1; y >= mouthTop; y--) if (game.board.get(x, y)) { mouthTop = y + 1; break; }
    const risk = Math.max(0, Math.min(1, (mouthTop - 10) / (VISIBLE_H - 1 - 10)));
    if (risk > 0 && game.phase !== 'lost' && game.phase !== 'won') {
      const p = 0.5 + 0.5 * Math.sin(t * (6 + 8 * risk));
      const col = mix(0xffb020, DANGER, risk);
      const mx = SPAWN_X * c;
      for (let i = 0; i < 4; i++) {
        tg.roundRect(mx - 2, -6, c * 2 + 4, c * (1.2 + i * 0.7), 10).fill({ color: col, alpha: (0.05 + 0.1 * risk * p) * (1 - i * 0.2) });
      }
    }
    // Sugar Rush: time left drains down the left wall
    if (game.rushing) {
      const k = game.rushFrames / RUSH_FRAMES;
      const left = game.rushFrames / 60;
      const blink = left < 3 ? 0.55 + 0.45 * Math.sin(t * 18) : 1;
      tg.roundRect(3, 6, 6, jarH - 12, 3).fill({ color: 0x000000, alpha: 0.25 });
      tg.roundRect(3, 6 + (jarH - 12) * (1 - k), 6, (jarH - 12) * k, 3).fill({ color: mix(0xffd34d, 0xff7ad9, 0.5 + 0.5 * Math.sin(t * 3)), alpha: 0.9 * blink });
    }

    this.fx.update(dt, c, danger ? 1 : 0);

    // --- Drop tween (visual only; the simulation already moved)
    let dropCenter: { x: number; y: number } | null = null;
    if (game.active) {
      const targets = dropCells(game.active);
      // tween the pair as a rigid capsule: centre glides, the pair swings round it (so rotations turn, not slide)
      const tc = { x: (targets[0].x + targets[1].x) / 2, y: (targets[0].y + targets[1].y) / 2 };
      this.visAngT = Math.atan2(targets[1].y - targets[0].y, targets[1].x - targets[0].x);
      if (!this.vis || this.snapNext || T.dropTween <= 0) {
        this.visC = tc;
        this.visAng = this.visAngT;
        this.snapNext = false;
      } else {
        // while a finger grips the Drop it tracks tighter, so it feels attached to the finger
        const k = 1 - Math.exp(-dt * (opts.grab ? Math.max(T.dropTween, 70) : T.dropTween));
        const kr = 1 - Math.exp(-dt * 26);
        this.visC.x += (tc.x - this.visC.x) * k;
        this.visC.y += (tc.y - this.visC.y) * k;
        let d = this.visAngT - this.visAng;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        // a quick-turn (180°) swings the way it was turned rather than snapping
        if (Math.abs(Math.abs(d) - Math.PI) < 0.01 && this.lastRotDir) d = -this.lastRotDir * Math.PI;
        this.visAng += Math.abs(d) < 0.002 ? d : d * kr;
      }
      this.moveLag = tc.x - this.visC.x;
      const dx = Math.cos(this.visAng) * 0.5;
      const dy = Math.sin(this.visAng) * 0.5;
      this.vis = [
        { x: this.visC.x - dx, y: this.visC.y - dy },
        { x: this.visC.x + dx, y: this.visC.y + dy },
      ];
      dropCenter = { x: (this.vis[0].x + this.vis[1].x) / 2, y: (this.vis[0].y + this.vis[1].y) / 2 };
    } else {
      this.vis = null;
    }
    // 3.30+: cheers and labels go see-through while they cover the piece in play (next frame's popups read this)
    if (this.vis) {
      const xs = this.vis.map((v) => this.px(v.x));
      const ys = this.vis.map((v) => this.py(v.y));
      this.fx.keepClear(Math.min(...xs), Math.min(...ys), Math.max(...xs) + c, Math.max(...ys) + c);
    } else if (game.toonSteer && this.toonVis) {
      this.fx.keepClear(this.px(this.toonVis.x), this.py(this.toonVis.y), this.px(this.toonVis.x) + c, this.py(this.toonVis.y) + c);
    } else this.fx.noKeepClear();

    // --- who is worried about the Drop?
    const worried = new Set<number>();
    if (game.active) {
      const halves = dropCells(game.active);
      const vertical = game.active.rot % 2 === 1;
      const lowest = Math.min(halves[0].y, halves[1].y);
      for (const h of halves) {
        if (vertical && h.y !== lowest) continue;
        for (let y = h.y - 1; y >= 0; y--) {
          const below = game.board.get(h.x, y);
          if (!below) continue;
          if (below.kind === 'jelly' && below.color === h.color) worried.add(y * W + h.x);
          break;
        }
      }
    }
    const byColor = game.jelliesByColor();
    const jellyCount = byColor.reduce((n, k) => n + k, 0);
    // C: rising worry. 0 while the stack is low, 1 as it reaches the danger rows
    let topRow = -1;
    for (let y = VISIBLE_H - 1; y >= 0 && topRow < 0; y--)
      for (let x = 0; x < W; x++) if (game.board.get(x, y)) { topRow = y; break; }
    const heat = Math.max(0, Math.min(1, (topRow - 6) / (DANGER_ROW - 1 - 6)));
    // D: danger just passed: everyone sighs with relief
    if (this.wasDangerR && !danger && game.phase !== 'lost' && game.phase !== 'won') this.reliefAt = t;
    this.wasDangerR = danger;
    const reliefAge = t - this.reliefAt;
    // E: buddies. Two nearby Jellies of the same color now and then glance at each other and bob together
    const buddy = new Map<number, { x: number; y: number; env: number }>();
    if (!danger && game.phase !== 'lost') {
      const js: { k: number; x: number; y: number; c: Color }[] = [];
      for (let y = 0; y < VISIBLE_H; y++)
        for (let x = 0; x < W; x++) {
          const cl = game.board.get(x, y);
          if (cl?.kind === 'jelly') js.push({ k: y * W + x, x, y, c: cl.color });
        }
      const nearest = new Map<number, (typeof js)[number]>();
      for (const a of js) {
        let best: (typeof js)[number] | null = null;
        let bd = 2.3;
        for (const b of js) {
          if (b === a || b.c !== a.c) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < bd) {
            bd = d;
            best = b;
          }
        }
        if (best) nearest.set(a.k, best);
      }
      for (const a of js) {
        const b = nearest.get(a.k);
        if (!b || nearest.get(b.k)?.k !== a.k) continue; // only mutual pairs
        const pid = Math.min(a.k, b.k) * 131 + Math.max(a.k, b.k);
        const ph = (t * 0.1 + ((pid * 0.6180339) % 1)) % 1;
        if (ph < 0.12) buddy.set(a.k, { x: b.x, y: b.y, env: Math.sin((ph / 0.12) * Math.PI) });
      }
    }
    // the last Jelly of the level: it glows and gets very nervous
    let loneKey = -1;
    let lonePos: { x: number; y: number; color: Color } | null = null;
    if (game.jellies === 1 && game.phase !== 'lost' && game.phase !== 'won') {
      for (let y = 0; y < VISIBLE_H && loneKey < 0; y++)
        for (let x = 0; x < W; x++) {
          const cl = game.board.get(x, y);
          if (cl?.kind === 'jelly') {
            loneKey = y * W + x;
            lonePos = { x, y, color: cl.color };
            break;
          }
        }
      if (this.lastOneAt < 0) this.lastOneAt = t;
    } else this.lastOneAt = -1;
    const loneRamp = this.lastOneAt < 0 ? 0 : Math.min(1, (t - this.lastOneAt) / 0.8);
    // nervousness rises as the falling Drop gets close (1 = calm-ish, 2 = terrified)
    let nerves = 1;
    if (lonePos && dropCenter) nerves += Math.max(0, Math.min(1, 1 - (Math.hypot(dropCenter.x - lonePos.x, dropCenter.y - lonePos.y) - 1) / 5));
    const lost = game.phase === 'lost';
    const beatPulse = opts.beat > 0 ? Math.exp(-opts.beat * 7) : 0;
    const introAge = t - this.introStart;
    const inIntro = this.introCount > 0 && introAge < 3;
    // bored Jellies: once nobody has moved or turned the Drop for a few seconds, they start to amuse themselves
    // (a Drop that moved sideways, turned or was dropped hard means someone's playing; a new one spawning doesn't)
    const act = game.active;
    const was = this.idlePiece;
    const played = !!act && !!was && act.y <= was.y && (act.x !== was.x || act.rot !== was.rot || was.y - act.y > 2);
    if (act) this.idlePiece = { x: act.x, y: act.y, rot: act.rot };
    if (played || inIntro || lost || game.phase === 'won' || game.rushing || this.firstHeld) {
      this.idleSince = t;
      this.idleDone.clear();
    }
    const idle = t - this.idleSince - IDLE_S;
    this.zoomSpots.length = 0;

    const clearing = new Set(game.clearingCells.map((p) => p.y * W + p.x));
    if (game.kitchen) {
      this.moveBodies(game, t, dt);
      this.lookAhead(game, t);
    }
    const doomed = new Set(game.kitchen ? this.ahead.eaten.map((p) => p.y * W + p.x) : []);
    const cp = game.clearProgress;
    // 3.9+: a plain pop follows popPose (impact, swell, hold, burst); a Toon blast and the final bow keep their own
    const pose = game.phase === 'clearing' && !game.finaleNow && !this.toonFire ? popPose(cp, T.swell) : null;
    const flash = pose ? pose.flash * T.flash : game.phase === 'clearing' ? (0.35 + 0.65 * cp) * T.flash : 0;
    const swell = 1 + T.swell * Math.min(1, cp / 0.55);
    const recentPop = t - this.lastPop.t < 0.9;
    // the final bow: seconds into it (-1 when it isn't running)
    const FIN_S = FINALE_FRAMES / FPS;
    const finAge = this.finale && this.finale.popAt < 0 && game.phase === 'clearing' && game.finaleNow ? cp * FIN_S : -1;

    // A Toon Blob's big moment: while it winds up every Jelly cowers in terror, staring at it; once it
    // goes off, a shockwave rolls out through the stack and they gape at the spot in awe.
    const tf = this.toonFire;
    const dread = tf && game.phase === 'clearing' && game.board.get(tf.x, tf.y)?.toon ? Math.min(1, (t - tf.at) / 0.12) : 0;
    const aweAge = this.toonAwe ? t - this.toonAwe.at : 9;
    if (aweAge > 2.6) this.toonAwe = null;
    const toonSrc = dread > 0 ? tf : aweAge < 2.4 ? this.toonAwe : null;
    const showAge = tf && dread > 0 ? t - tf.at : -1;
    const dreadKind = dread > 0 && tf ? tf.kind : null;
    const aweKind = this.toonAwe?.kind ?? null;
    // Copy-Cat: a repainted cell keeps its old color until the paint beam lands on it
    const repaint = new Map<number, { was: Color; at: number }>();
    if (tf && dreadKind === 'copy') tf.repainted.forEach((p, i) => repaint.set(p.y * W + p.x, { was: p.was, at: this.splatAt(i) }));

    let appeared = 0;
    const merge = game.cooking?.merge;
    const eaten = new Set(merge?.gobbled.map((p) => p.y * W + p.x));
    const into = merge?.into ?? null;
    const meal = merge && into ? feast(merge) : null;
    const mealAt = meal ? cp * meal.total : 0;
    const bite = new Map(meal?.ring.map((p, i) => [p.y * W + p.x, i]));
    const eatTo = into ? { x: (into.x + into.size / 2) * c, y: (VISIBLE_H - into.y - into.size / 2) * c } : null;
    const g = this.cells.clear();
    if (meal?.ring.length && into) {
      // its bite: the cells around it light up in its own color until it's done
      const a = Math.min(1, mealAt / 12) * Math.min(1, Math.max(0, (meal.total - mealAt) / 10));
      const x0 = Math.max(0, into.x - 1);
      const x1 = Math.min(W, into.x + into.size + 1);
      const y0 = Math.max(0, into.y - 1);
      const y1 = into.y + into.size + 1;
      g.roundRect(x0 * c + 2, (VISIBLE_H - y1) * c + 2, (x1 - x0) * c - 4, (y1 - y0) * c - 4, c * 0.6)
        .fill({ color: PALETTE[into.color], alpha: 0.34 * a })
        .stroke({ width: Math.max(2, c * 0.08), color: mix(PALETTE[into.color], 0xffffff, 0.5), alpha: 0.9 * a });
    }
    for (let y = 0; y < VISIBLE_H; y++) {
      for (let x = 0; x < W; x++) {
        const cell = game.board.get(x, y);
        if (!cell) continue;
        const key = y * W + x;
        const px = this.px(x);
        const py = this.py(y);
        const isClearing = clearing.has(key);
        if (cell.toon || cell.candy) continue; // drawn on its own below

        let sx = 1;
        let sy = 1;
        let ay = 1;
        let dx = 0;
        let dy = 0;
        let rot = 0;
        let waveAge = -1;

        const nth = bite.get(key);
        if (nth !== undefined && meal && eatTo) {
          // waiting its turn it can only tremble; then the tongue has it, and in it goes
          const b = this.biteAt(meal, nth, mealAt);
          if (b.pull >= 1) continue;
          sx = sy = 1 - 0.7 * b.pull;
          dx = (eatTo.x - (px + c / 2)) * b.pull + Math.sin(t * 52 + key * 2) * c * 0.035;
          dy = (eatTo.y - (py + c / 2)) * b.pull;
          rot = b.pull * 1.6 * (x % 2 ? 1 : -1) + Math.sin(t * 41 + key) * 0.06;
          ay = 0.5;
        } else if (eaten.has(key)) {
          // right where it grows: swallowed as it does (or swelling up before a Grand Pop)
          const e = this.growOf(game) ** 1.6;
          if (eatTo) {
            if (e >= 1) continue;
            sx = sy = Math.max(0.02, 1 - e);
            dx = (eatTo.x - (px + c / 2)) * e;
            dy = (eatTo.y - (py + c / 2)) * e;
            rot = e * 2.4 * (x % 2 ? 1 : -1);
          } else {
            sx = sy = 1 + 0.15 * e;
            rot = Math.sin(t * 55 + key) * 0.1 * e;
          }
          ay = 0.5;
        }

        if (grip > 0 && ra < rs && cell.kind === 'jelly') {
          // hanging on for dear life while the jar is shaken
          dx += Math.sin(ra * 44 + 2.4 + key) * c * 0.09 * grip;
          dy -= Math.abs(Math.sin(ra * 30 + key * 1.3)) * c * 0.1 * grip;
          rot += Math.sin(ra * 38 + key) * 0.16 * grip;
        }

        if (doomed.has(key)) {
          // it would be eaten if the Drop landed now: it trembles on a bright patch
          const k = Math.min(1, (t - this.aheadAt) / 0.15);
          g.roundRect(px + c * 0.02, py + c * 0.02, c * 0.96, c * 0.96, c * 0.3).fill({ color: 0xffffff, alpha: (0.5 + 0.18 * Math.sin(t * 9)) * k });
          dx += Math.sin(t * 46 + key * 2) * c * 0.03 * k;
          rot += Math.sin(t * 38 + key) * 0.06 * k;
        }

        // level intro pop-in
        if (inIntro && cell.kind === 'jelly') {
          const d = this.introDelay.get(key);
          if (d !== undefined) {
            const a = introAge - d;
            if (a < 0) continue;
            appeared++;
            if (a > 0.2 && a < 1.1) waveAge = a - 0.2;
            if (a < 0.24) {
              const s = easeOutBack(a / 0.24);
              sx = sy = Math.max(0.01, s);
              ay = 0.5;
            }
          }
        }

        // A landed pill's two halves share every effect and squash around one shared point
        // (the pill's bottom-centre), so they always move as one piece and the seam never steps.
        let pair: { fxKey: number; alt: number; fxX: number; ax: number; ay: number } | null = null;
        if (cell.kind !== 'jelly' && cell.link && !isClearing) {
          const l = cell.link;
          if (l === 'R') pair = { fxKey: key, alt: key + 1, fxX: x, ax: 1, ay: 1 };
          else if (l === 'L') pair = { fxKey: key - 1, alt: key, fxX: x - 1, ax: 0, ay: 1 };
          else if (l === 'U') pair = { fxKey: key, alt: key + W, fxX: x, ax: 0.5, ay: 1 };
          else pair = { fxKey: key - W, alt: key, fxX: x, ax: 0.5, ay: 2 };
        }
        const fxKey = pair ? pair.fxKey : key;
        const fxAlt = pair ? pair.alt : key;
        const fxX = pair ? pair.fxX : x;

        // 3.30+ cascades: a piece the game moved down glides after it (a touch faster, so it's never far behind) and
        // lands with a plop sized by how far it fell. Drawing only: the game's fall speed is the same as ever.
        if (!isClearing && !inIntro) {
          let fv = this.fallVis.get(cell);
          if (!fv || y > fv.row) {
            fv = { row: y, y, from: y, land: -9, k: 0 };
            this.fallVis.set(cell, fv);
          } else if (y < fv.row) {
            if (fv.y <= fv.row) fv.from = fv.row; // was resting: a new fall starts here
            fv.row = y;
          }
          if (fv.y > y) {
            const speed = (FPS / (game.toonDropping ? TOON_FALL_FRAMES : FALL_FRAMES)) * 1.2;
            fv.y = Math.max(y, fv.y - dt * Math.max(speed, (fv.y - y) * 16));
            if (fv.y === y && cell.kind !== 'jelly') {
              // touchdown (a Jelly falling with Squish-O gets its own heavy slam instead)
              const rows = fv.from - y;
              fv.land = t;
              fv.k = Math.min(1, 0.45 + rows * 0.11);
              if (rows > this.landed.rows || !this.landed.n) {
                this.landed.rows = rows;
                this.landed.color = cell.color;
              }
              this.landed.n++;
              const below = game.board.get(x, y - 1);
              if (below?.kind === 'jelly') this.oof.set((y - 1) * W + x, t);
            }
          }
          const body = game.kitchen && cell.kind !== 'jelly' ? this.bodies.get(cell.link === 'L' ? game.board.get(x - 1, y) : cell.link === 'D' ? game.board.get(x, y - 1) : cell) : null;
          if (body) {
            dx += (body.x - body.tx) * c;
            dy -= (body.y - body.ty) * c;
            rot += body.rot;
            sy *= 1 - body.sq;
            sx *= 1 + body.sq * 0.7;
            ay = 1;
          } else if (fv.y > y) dy -= (fv.y - y) * c;
          else if (fv.k > 0) {
            const a = t - fv.land;
            if (a > 0.4) fv.k = 0;
            else {
              // squashed flat on its base as it hits, then a springy wobble back to shape
              const sq = a < 0.04 ? fv.k * 0.24 * (a / 0.04) : fv.k * 0.24 * Math.exp(-(a - 0.04) * 13) * Math.cos((a - 0.04) * 30);
              sy *= 1 - sq;
              sx *= 1 + sq * 0.7;
              ay = 1;
            }
          }
        }

        if (isClearing && finAge >= 0) {
          // a nervous gulp, then it trembles harder and swells up until it can't hold on any more
          const a = finAge;
          const k = Math.max(0, Math.min(1, (a - 0.5) / (FIN_S - 0.5)));
          const puff = a > FIN_S - 0.14 ? (a - (FIN_S - 0.14)) / 0.14 : 0;
          sx = sy = 1 + 0.3 * k * k + 0.2 * puff;
          const gulp = a > 0.12 && a < 0.34 ? Math.sin(((a - 0.12) / 0.22) * Math.PI) : 0;
          sy *= 1 - 0.14 * gulp;
          sx *= 1 + 0.08 * gulp;
          ay = 0.5;
          dx += Math.sin(t * 61 + key) * c * 0.035 * k;
          rot = Math.sin(t * 47 + key) * 0.09 * k;
        } else if (isClearing && pose) {
          sx = pose.sx;
          sy = pose.sy;
          ay = pose.ay;
          rot = Math.sin(t * 50 + key) * 0.06 * pose.wob;
        } else if (isClearing) {
          sx = sy = swell;
          ay = 0.5;
          rot = Math.sin(t * 50 + key) * 0.06 * cp;
        } else {
          const sl = this.slam.get(key);
          if (sl !== undefined) {
            const a = t - sl;
            if (a > 0.7) this.slam.delete(key);
            else {
              // squashed on impact, then a heavy, slow wobble back
              const s = a < 0.06 ? 0.42 * (a / 0.06) : 0.42 * Math.exp(-(a - 0.06) * 7) * Math.cos((a - 0.06) * 19);
              sy *= 1 - s;
              sx *= 1 + s * 0.7;
              ay = 1;
            }
          }
          const sqKey = this.squash.has(fxKey) ? fxKey : fxAlt;
          const st = this.squash.get(sqKey);
          if (st !== undefined) {
            const a = t - st;
            if (a > 0.25) this.squash.delete(sqKey);
            else {
              const s = a < 0.05 ? T.squash * (a / 0.05) : T.squash * Math.exp(-(a - 0.05) * 22) * Math.cos((a - 0.05) * 38);
              sy *= 1 - s;
              sx *= 1 + s * 0.6;
            }
          }
        }

        // E: ripple from a nearby lock; K: curtain call bounce on a cleared jar
        const rpKey = this.ripple.has(fxKey) ? fxKey : fxAlt;
        const rp = this.ripple.get(rpKey);
        if (rp && !isClearing) {
          const a = t - rp.at;
          if (a > 0.6) this.ripple.delete(rpKey);
          else if (a > 0) {
            const w = rp.amp * Math.sin(a * 32) * Math.exp(-a * 8);
            sx *= 1 + w;
            sy *= 1 - w * 1.2;
          }
        }
        const cu = t - this.curtainAt - fxX * 0.06;
        if (cu > 0 && cu < 1.4) {
          const ph = cu % 0.7;
          if (ph < 0.08) {
            const s = Math.sin((ph / 0.08) * Math.PI);
            sy *= 1 - 0.18 * s;
            sx *= 1 + 0.12 * s;
          } else if (ph < 0.46) {
            const h = Math.sin(((ph - 0.08) / 0.38) * Math.PI);
            dy -= h * c * 0.45;
            sy *= 1 + h * 0.1;
            sx *= 1 - h * 0.06;
            rot += Math.sin(((ph - 0.08) / 0.38) * Math.PI * 2) * 0.12 * (fxX % 2 ? 1 : -1);
          } else if (ph < 0.54) {
            const s = Math.sin(((ph - 0.46) / 0.08) * Math.PI);
            sy *= 1 - 0.2 * s;
            sx *= 1 + 0.14 * s;
          }
        }

        let toonMood: Mood | null = null;
        let toonLook: Look = { x: 0, y: 0 };
        if (toonSrc && !lost) {
          const fy = Math.floor(fxKey / W);
          const vx = toonSrc.x - fxX;
          const vy = toonSrc.y - fy;
          const dist = Math.hypot(vx, vy) || 1;
          const near = Math.max(0.3, 1 - dist / 10);
          const ex = toonSrc.x - x;
          const ey = toonSrc.y - y;
          const el = Math.hypot(ex, ey) || 1;
          toonLook = { x: (ex / el) * 0.95, y: (-ey / el) * 0.95 };
          const rp = repaint.get(key);
          if (dread > 0 && dreadKind === 'squish') {
            // bracing for impact: eyes squeezed shut, cheeks puffed, sinking down, peeking up at the shadow
            toonMood = 'oof';
            const k = near * dread;
            toonLook = { x: toonLook.x * 0.3, y: -0.95 };
            dx += Math.sin(t * 40 + fxKey * 1.3) * c * 0.02 * k;
            if (!isClearing) {
              sy *= 1 - 0.18 * k;
              sx *= 1 + 0.12 * k;
            }
          } else if (dread > 0 && dreadKind === 'tick') {
            // the ringing gets into their heads: spiral eyes, wobbling in time with the bells
            toonMood = 'dizzy';
            const k = near * dread;
            rot += Math.sin(t * 9 + fxKey * 0.9) * 0.14 * k;
            dx += Math.sin(t * 9 + fxKey * 0.9) * c * 0.04 * k;
          } else if (dread > 0 && dreadKind === 'copy' && rp && showAge >= rp.at) {
            // a slow double-take: it looks down at itself, at Copy-Cat, then at itself again
            toonMood = 'surprised';
            const a = showAge - rp.at;
            if (a < 0.28 || a > 0.6) toonLook = { x: 0, y: 0.95 };
            const hop = a < 0.2 ? Math.sin((a / 0.2) * Math.PI) : a > 0.6 && a < 0.8 ? Math.sin(((a - 0.6) / 0.2) * Math.PI) : 0;
            dy -= hop * c * 0.12;
          } else if (dread > 0) {
            toonMood = 'terror';
            const k = near * dread;
            dx += Math.sin(t * 57 + fxKey * 1.7) * c * 0.035 * k; // shaking like a leaf
            dy += Math.abs(Math.sin(t * 31 + fxKey)) * c * 0.02 * k;
            if (!isClearing) {
              sy *= 1 - 0.14 * k; // shrinking down
              sx *= 1 + 0.07 * k;
              rot -= Math.sign(vx || 1) * 0.16 * k; // leaning away from it
              dx -= Math.sign(vx) * c * 0.07 * k;
            }
          } else if (aweKind === 'squish') {
            // squashed flat as pancakes by the slam, then a wobbly spring back, seeing stars
            toonMood = 'dizzy';
            const a = aweAge - dist * 0.02;
            if (a > 0) {
              const p = a < 0.1 ? a / 0.1 : Math.exp(-(a - 0.1) * 3.5) * Math.cos((a - 0.1) * 13);
              sy *= 1 - 0.45 * p;
              sx *= 1 + 0.32 * p;
            }
          } else if (aweKind === 'tick') {
            // time slows: they float a little off their cells, frozen mid-gasp; then it snaps back and they get sleepy
            if (aweAge < 0.95) {
              toonMood = 'awe';
              dy -= Math.sin(Math.min(1, aweAge / 0.5) * Math.PI * 0.5) * c * 0.1 * (aweAge > 0.85 ? (0.95 - aweAge) / 0.1 : 1);
            } else {
              toonMood = 'relieved';
              toonLook = { x: 0, y: 0 };
              sy *= 1 - 0.04 * Math.sin((aweAge - 0.95) * 3);
            }
          } else {
            const relief = aweKind === 'copy' && aweAge > 0.9; // Copy-Cat's gone: check their own colors, quietly relieved
            toonMood = relief ? 'relieved' : 'awe';
            if (relief) toonLook = { x: 0, y: 0.9 };
            const a = aweAge - dist * 0.04; // the wave reaches the far ones a little later
            if (a > 0) {
              const s = Math.exp(-a * 5.5) * Math.sin(a * 24) * (0.45 + near);
              dx -= (vx / dist) * c * 0.2 * s; // pushed away from the blast, then springs back
              dy += (vy / dist) * c * 0.2 * s;
              sy *= 1 - 0.14 * Math.abs(s);
              sx *= 1 + 0.1 * Math.abs(s);
            }
            if (aweAge < 2.2 && !relief) sy *= 1 + 0.05 * Math.sin(Math.min(1, aweAge / 0.3) * Math.PI * 0.5); // jaw drop
          }
        }

        if (cell.kind === 'jelly') {
          const startledAt = this.startle.get(key);
          const startleAge = startledAt === undefined ? 9 : t - startledAt;
          if (startleAge > 0.6) this.startle.delete(key);

          let mood: Mood = 'calm';
          if (lost) mood = 'glee';
          else if (isClearing) mood = 'surprised';
          else if (startleAge >= 0 && startleAge < 0.5) mood = 'surprised';
          const oofAt = this.oof.get(key);
          const oofAge = oofAt === undefined ? 9 : t - oofAt;
          if (oofAge > 0.6) this.oof.delete(key);
          const fw = this.farewell.get(key);
          const fwAge = fw ? t - fw.at : -1;
          if (fw && fwAge > 1.3) this.farewell.delete(key);
          const bud = buddy.get(key);
          if (mood !== 'calm') {
            /* already decided */
          } else if (oofAge < 0.55) mood = 'oof';
          else if (fw && fwAge >= 0 && fwAge < 1.3) mood = 'sad';
          else if (byColor[cell.color] === 1 || key === loneKey) mood = 'panic';
          else if (danger) mood = 'glee';
          else if (nth !== undefined || (ra >= 0 && ra < rs + 0.25)) mood = 'terror';
          else if (doomed.has(key)) mood = 'panic';
          else if (worried.has(key)) mood = 'worried';
          else if (reliefAge < 1.3) mood = 'relieved';
          else if (heat > 0.7 && Math.sin(t * 0.7 + key * 1.7) > 0.2) mood = 'worried';
          else if (game.rushing) mood = 'zoomies'; // Sugar Rush: 3 in a row pops them now, and they're starry-eyed with sugar
          if (waveAge >= 0 && mood === 'calm') mood = 'happy'; // roll call wave

          // bored: a few at a time yawn, blow a gum bubble or play peekaboo
          let bored: 'yawn' | 'gum' | 'peek' | null = null;
          let boredAge = 0;
          let boredId = '';
          if (mood === 'calm' && !bud && idle >= 0 && T.idleLife > 0) {
            const cyc = 3.4;
            const ph = idle / cyc + ((key * 0.618) % 1);
            const ci = Math.floor(ph);
            const u = (ph - ci) * cyc;
            const h = Math.abs((Math.sin(key * 12.9898 + ci * 78.233) * 43758.5453) % 1);
            if (u < 2.3 && idle >= u && h < Math.min(1, 2.5 / Math.max(1, jellyCount))) {
              bored = (['yawn', 'gum', 'peek'] as const)[(ci + key) % 3];
              boredAge = u;
              boredId = `${key}:${ci}`;
            }
          }
          if (bored === 'yawn') {
            mood = boredAge < 1.5 ? 'yawn' : 'calm';
            if (!this.idleDone.has(boredId)) {
              this.idleDone.add(boredId);
              this.onBored?.('yawn', cell.color);
            }
          } else if (bored === 'gum') {
            mood = boredAge < 1.5 ? 'gum' : boredAge < 1.95 ? 'surprised' : 'calm';
            if (boredAge >= 1.5 && !this.idleDone.has(boredId)) {
              this.idleDone.add(boredId);
              this.onBored?.('gum', cell.color);
            }
          } else if (bored === 'peek') {
            mood = boredAge < 0.95 ? 'oof' : boredAge < 1.7 ? 'happy' : 'calm';
            if (boredAge >= 0.95 && !this.idleDone.has(boredId)) {
              this.idleDone.add(boredId);
              this.fx.popup('boo!', px + c / 2, py - c * 0.05, mix(PALETTE[cell.color], 0xffffff, 0.45), c * 0.42);
              this.onBored?.('peek', cell.color);
            }
          }

          // where to look: the falling Drop, a fresh pop, or idly around
          let look: Look;
          const target = recentPop ? this.lastPop : dropCenter;
          if (target) {
            const vx = target.x - x;
            const vy = -(target.y - y);
            const len = Math.hypot(vx, vy) || 1;
            look = { x: (vx / len) * T.eyeTrack, y: (vy / len) * T.eyeTrack };
          } else {
            const ang = Math.sin(t * 0.4 + key * 1.3) * 2.6 + key;
            look = { x: Math.cos(ang) * 0.6 * T.eyeTrack, y: Math.sin(ang) * 0.35 * T.eyeTrack };
          }
          if (mood === 'sad' && fw) {
            // watch the ghost drift up and away
            const gx = fw.x - x;
            const gy = fw.y + fwAge * 2.2 - y;
            const len = Math.hypot(gx, gy) || 1;
            look = { x: (gx / len) * T.eyeTrack, y: -(gy / len) * T.eyeTrack };
          } else if (mood === 'calm' && bud) {
            const bx = bud.x - x;
            const by = -(bud.y - y);
            const len = Math.hypot(bx, by) || 1;
            look = { x: (bx / len) * T.eyeTrack, y: (by / len) * T.eyeTrack };
          } else if (mood === 'calm' && heat > 0.2 && Math.sin(t * 1.1 + key * 2.3) > 1 - heat * 0.9) {
            look = { x: look.x * 0.3, y: -0.9 * T.eyeTrack }; // nervous glance up at the rising stack
          }
          const lone = key === loneKey && !isClearing && mood === 'panic';
          if (lone) {
            // eyes dart side to side, glancing up now and then
            const dart = Math.sin(t * (2.2 * nerves) + Math.sin(t * 5.3) * 1.5);
            look = { x: Math.sign(dart) * 0.95 * T.eyeTrack, y: (Math.sin(t * 1.7) > 0.6 ? 0.7 : -0.1) * T.eyeTrack };
          }

          if (toonMood) {
            mood = toonMood;
            look = toonLook;
          }
          if (isClearing && finAge >= 0) {
            // looks up into the spotlight, says its piece to us, then squeezes its eyes shut for the big moment
            mood = finAge < 0.3 ? 'surprised' : finAge < FIN_S - 0.45 ? 'sad' : 'oof';
            look = finAge < 0.3 ? { x: 0, y: 0.95 * T.eyeTrack } : { x: 0, y: 0 };
          }

          if (!isClearing && !toonMood) {
            if (mood === 'surprised') {
              // little jump of fright
              const a = Math.max(0, startleAge);
              dy -= Math.sin(Math.min(1, a / 0.3) * Math.PI) * c * 0.16;
              sy *= 1 + 0.08 * Math.sin(Math.min(1, a / 0.3) * Math.PI);
            } else if (mood === 'glee') {
              dy -= Math.abs(Math.sin(t * 9 + key)) * c * 0.12 * T.panic;
              rot = Math.sin(t * 9 + key) * 0.06 * T.panic;
            } else if (mood === 'zoomies') {
              // sugar-happy (since 1.49, calmer): a gentle sway, and now and then a small happy hop, staggered
              // so only one or two are up at a time
              const sway = Math.sin(t * 3 + key * 0.9);
              rot = sway * 0.035 * T.panic;
              sx *= 1 + sway * 0.015;
              sy *= 1 - sway * 0.015;
              const ph = (t / ZOOM_HOP_S + key * 0.618) % 1;
              if (ph < 0.09) {
                const h = Math.sin((ph / 0.09) * Math.PI);
                dy -= h * c * 0.1 * T.panic;
                sy *= 1 + h * 0.05;
                sx *= 1 - h * 0.035;
              }
              this.zoomSpots.push({ x: px + c / 2 + dx, y: py + c * 0.3 + dy });
            } else {
              const speed = mood === 'panic' ? 16 : mood === 'worried' ? 8 : 2.5 + heat * 5;
              const amp = mood === 'calm' ? 0.02 * (1 + heat * 1.2) * T.wobble : (mood === 'panic' ? 0.05 : 0.03) * T.panic;
              const wob = Math.sin(t * speed + key * 0.7) * amp;
              sx *= 1 + wob + beatPulse * 0.04 * T.beatBob;
              sy *= 1 - wob - beatPulse * 0.07 * T.beatBob;
              const pa = t - this.partyAt;
              if (pa < this.partyLen) {
                // jar party: a hop on every half beat, in a ripple across the jar
                const env = Math.sin((pa / this.partyLen) * Math.PI);
                const hop = Math.abs(Math.sin(pa * Math.PI * 4 - (key % W) * 0.45));
                dy -= hop * c * 0.13 * env;
                sy *= 1 + hop * 0.06 * env;
                sx *= 1 - hop * 0.04 * env;
              }
              if (mood === 'panic') {
                sy *= 1 - Math.abs(Math.sin(t * 9 + key)) * 0.08 * T.panic;
                dx += Math.sin(t * 34 + key) * c * 0.015 * T.panic;
              }
              if (mood === 'oof') {
                // flattened, then springs back
                const s = Math.exp(-oofAge * 7) * Math.cos(oofAge * 18);
                sy *= 1 - 0.2 * s;
                sx *= 1 + 0.14 * s;
              } else if (mood === 'sad') {
                // a little side-to-side goodbye wave, sagging slightly
                const env = Math.sin((fwAge / 1.3) * Math.PI);
                rot += Math.sin(fwAge * 13) * 0.1 * env;
                sy *= 1 - 0.04 * env;
              } else if (mood === 'relieved') {
                // "phew": a quick breath in, then a long deflating sigh
                const a = reliefAge;
                const sig = a < 0.25 ? Math.sin((a / 0.25) * Math.PI * 0.5) * 0.06 : -0.1 * Math.sin(Math.min(1, (a - 0.25) / 1.05) * Math.PI);
                sy *= 1 + sig;
                sx *= 1 - sig * 0.6;
              } else if (mood === 'calm' && bud) {
                // bob in step with its buddy (same phase for both)
                dy -= Math.abs(Math.sin(t * 7)) * c * 0.06 * bud.env;
              }
              if (lone) {
                const k = loneRamp * T.panic;
                // knees knocking: a fast shiver that gets worse as the Drop closes in
                dx += Math.sin(t * 47) * c * 0.025 * nerves * k;
                dy += Math.abs(Math.sin(t * 23)) * c * 0.015 * nerves * k;
                // shrinking away from the Drop
                if (dropCenter) rot -= Math.sign(dropCenter.x - x || 1) * 0.07 * (nerves - 0.6) * k;
                // a big nervous gulp every so often
                const gp = (t * 0.8) % 1;
                if (gp < 0.1) {
                  const g = Math.sin((gp / 0.1) * Math.PI);
                  sy *= 1 - 0.16 * g * k;
                  sx *= 1 + 0.1 * g * k;
                } else if (gp < 0.22) {
                  const g = Math.sin(((gp - 0.1) / 0.12) * Math.PI);
                  sy *= 1 + 0.12 * g * k;
                  sx *= 1 - 0.07 * g * k;
                }
              }
              if (waveAge >= 0) {
                // roll call: a happy little side-to-side wave
                const env = Math.sin(Math.min(1, waveAge / 0.9) * Math.PI);
                rot += Math.sin(waveAge * 16) * 0.16 * env;
                dy -= env * c * 0.05;
              }
              if (bored === 'yawn') {
                // a big slow stretch while it yawns, then a little shake
                const k = Math.sin(Math.min(1, boredAge / 1.5) * Math.PI);
                sy *= 1 + 0.13 * k;
                sx *= 1 - 0.07 * k;
                rot += Math.sin(boredAge * 2.4) * 0.06 * k;
                if (boredAge > 1.5 && boredAge < 1.9) rot += Math.sin((boredAge - 1.5) * 40) * 0.05;
              } else if (bored === 'peek') {
                if (boredAge < 0.95) {
                  // ducks down and squeezes its eyes shut, giggling...
                  const k = Math.min(1, boredAge / 0.22);
                  sy *= 1 - 0.4 * k;
                  sx *= 1 + 0.14 * k;
                  dx += Math.sin(t * 22 + key) * c * 0.012 * k;
                } else {
                  // ...then springs up: boo!
                  const a = boredAge - 0.95;
                  sy *= 1 + 0.22 * Math.exp(-a * 6) * Math.cos(a * 18);
                  sx *= 1 - 0.1 * Math.exp(-a * 6) * Math.cos(a * 18);
                  dy -= Math.sin(Math.min(1, a / 0.32) * Math.PI) * c * 0.22;
                }
              } else if (bored === 'gum' && boredAge >= 1.5 && boredAge < 1.8) {
                rot += Math.sin((boredAge - 1.5) * 50) * 0.06; // startled by its own pop
              }
              // idle hop every several seconds, staggered per Jelly
              if (mood === 'calm' && !inIntro && T.idleLife > 0) {
                const ph = (t * 0.12 + key * 0.618) % 1;
                if (ph < 0.06) {
                  const h = Math.sin((ph / 0.06) * Math.PI);
                  dy -= h * c * 0.14 * T.idleLife;
                  sy *= 1 + h * 0.06;
                  sx *= 1 - h * 0.04;
                } else if (ph < 0.075) {
                  const land = Math.sin(((ph - 0.06) / 0.015) * Math.PI);
                  sy *= 1 - land * 0.1 * T.idleLife;
                  sx *= 1 + land * 0.06 * T.idleLife;
                }
              }
            }
          }
          placeUnit(g, px + dx, py + dy, c, sx, sy, rot, 0.5, ay);
          const rpc = repaint.get(key);
          drawJelly(g, rpc && showAge < rpc.at ? rpc.was : cell.color, c, t, isClearing ? (finAge >= 0 ? Math.max(0, (finAge - (FIN_S - 0.3)) / 0.3) * T.flash : flash) : 0, mood, key, look);
          // drawn after every cell, so the piece above can't hide it; something on it (or a Drop about to land) squashes it flat
          if (cell.hat) this.hats.push([px + dx, py + dy, sx, sy, rot, ay, key, (key >> 1) % 2 ? 1 : -1, game.board.get(x, y + 1) || (game.active && dropCells(game.active).some((p) => p.x === x && p.y > y && p.y <= y + 2)) ? 1 : 0]);
          if (bored === 'gum') this.drawGum(g, c, boredAge);
        } else {
          placeUnit(g, px + dx, py + dy, c, sx, sy, rot, pair ? pair.ax : 0.5, pair ? pair.ay : ay);
          const rpc = repaint.get(key);
          drawHalf(g, rpc && showAge < rpc.at ? rpc.was : cell.color, cell.link, c, 1, isClearing ? flash : 0, !!cell.garbage, 'rest');
          if (cell.gift && !isClearing) this.ribbon(g, c / 2, c / 2, c, 0.9);
          // C: a shine sweeps across as it sets
          const sh = this.shine.get(key);
          if (sh !== undefined && !isClearing) {
            const a = (t - sh) / 0.32;
            if (a > 1) this.shine.delete(key);
            else if (a > 0) {
              const u = 0.18 + a * 0.64;
              g.moveTo(c * (u - 0.12), c * 0.24)
                .lineTo(c * (u + 0.06), c * 0.76)
                .stroke({ width: c * 0.09, color: 0xffffff, alpha: 0.75 * Math.sin(a * Math.PI), cap: 'round' });
            }
          }
        }
        g.resetTransform();
      }
    }
    if (this.landed.n) {
      this.onSettle?.(this.landed.color, this.landed.rows, this.landed.n);
      this.landed = { n: 0, rows: 0, color: 0 };
    }
    for (const [hx, hy, hsx, hsy, hrot, hay, hkey, hside, hsq] of this.hats.splice(0)) {
      placeUnit(g, hx, hy, c, hsx, hsy, hrot, 0.5, hay);
      santaHat(g, c, t, hkey, hside, !!hsq);
      g.resetTransform();
    }
    const aftermath = this.toonAwe ? (this.now - this.toonAwe.at) / (TOON_AFTER_FRAMES / FPS) : 9;
    if (aftermath < 1.3 && !findToon(game.board)) this.spotlight(g, this.px(this.toonAwe!.x) + c / 2, this.py(this.toonAwe!.y) + c / 2, 1 - aftermath / 1.3, 0xffd34d, t);
    this.renderToon(g, game, t, dt, dropCenter, !!opts.grab);
    this.renderFinale(game, finAge, t);
    const b = this.bubbleAt;
    // while a Drop is falling, the bubble keeps out of its lane (from the top down to where it will land)
    let lane: { x0: number; x1: number; y1: number } | null = null;
    const land = game.phase === 'falling' ? game.ghost : null;
    if (land) {
      const xs = dropCells(land).map((p) => p.x);
      const low = Math.min(...dropCells(land).map((p) => p.y));
      lane = { x0: this.px(Math.min(...xs)) * this.stretch, x1: this.px(Math.max(...xs) + 1) * this.stretch, y1: this.py(low) + c };
    }
    this.bubble.update(dt, b.x * this.stretch, b.y, b.h, W * c * this.stretch, c, lane);
    this.renderTwistPill(game, t);
    this.renderTickPill(game, t);

    if (inIntro && appeared > this.plipped) {
      this.plipped = appeared;
      this.onPlip?.(appeared, this.introCount);
    }
    if (lost) g.rect(0, 0, jarW, jarH).fill({ color: INK, alpha: 0.25 });

    // G: the last Jelly glows, pulsing faster as the Drop closes in, and flings off sweat drops
    const glow = this.glowG.clear();
    const sweat = this.spotG.clear();
    if (lonePos && loneRamp > 0) {
      const jx = this.px(lonePos.x) + c / 2;
      const jy = this.py(lonePos.y) + c / 2;
      const col = mix(PALETTE[lonePos.color], 0xffffff, 0.3);
      const pulse = 0.5 + 0.5 * Math.sin(t * (3 + 3 * nerves));
      for (const [rk, al] of [[1.25, 0.08], [0.95, 0.13], [0.72, 0.2]] as const) {
        glow.circle(jx, jy, c * rk * (1 + 0.08 * pulse)).fill({ color: col, alpha: al * loneRamp * (0.7 + 0.3 * pulse) });
      }
      for (let i = 0; i < 2; i++) {
        const life = 0.75;
        const ph = ((t + i * life * 0.5) % life) / life;
        const side = Math.floor((t + i * life * 0.5) / life) % 2 ? 1 : -1;
        const sx0 = jx + side * c * 0.32;
        const sy0 = jy - c * 0.3;
        const px = sx0 + side * ph * c * 0.6;
        const py = sy0 - Math.sin(ph * Math.PI) * c * 0.35 + ph * ph * c * 0.5;
        const r = c * 0.07;
        const al = (1 - ph) * loneRamp * 0.9;
        sweat.circle(px, py, r).fill({ color: 0xbfe6ff, alpha: al });
        sweat.poly([px - r, py - r * 0.2, px + r, py - r * 0.2, px, py - r * 2.2]).fill({ color: 0xbfe6ff, alpha: al });
      }
    }

    // --- ghost + active Drop
    const gg = this.ghostG.clear();
    const ag = this.activeG.clear();
    const flyG = this.flyG.clear();
    if (opts.best && game.active && !this.firstHeld) {
      // your best run's Drop: one dashed outline round both halves, each end in its own flavor; fainter once this run
      // has gone its own way
      const [p, q] = opts.best.cells;
      const k = opts.best.same ? 1 : 0.55;
      const x0 = this.px(p.x) + c * 0.05;
      const y0 = this.py(q.y) + c * 0.05;
      const w = (q.x - p.x + 1) * c - c * 0.1;
      const hgt = (q.y - p.y + 1) * c - c * 0.1;
      gg.roundRect(x0, y0, w, hgt, c * 0.42).fill({ color: 0xffffff, alpha: 0.14 * k });
      const r = c * 0.42;
      const edge: [number, number][] = [];
      for (const [cx, cy, from] of [[x0 + w - r, y0 + r, -90], [x0 + w - r, y0 + hgt - r, 0], [x0 + r, y0 + hgt - r, 90], [x0 + r, y0 + r, 180]] as const)
        for (let a = 0; a <= 90; a += 15) edge.push([cx + r * Math.cos(((from + a) * Math.PI) / 180), cy + r * Math.sin(((from + a) * Math.PI) / 180)]);
      for (const [width, color, alpha] of [[c * 0.15, OUTLINE, 0.55], [c * 0.08, 0xffffff, 0.95]] as const) {
        dashes(gg, edge, c * 0.24, c * 0.15);
        gg.stroke({ width, color, alpha: alpha * k, cap: 'round' });
      }
      for (const h of opts.best.cells) gg.circle(this.px(h.x) + c / 2, this.py(h.y) + c / 2, c * 0.17).fill({ color: PALETTE[h.color], alpha: 0.9 * k }).stroke({ width: 1.5, color: OUTLINE, alpha: 0.6 * k });
    }
    if (game.active && this.vis && !this.firstHeld) {
      const ghost = opts.ghost ? game.ghost : null;
      if (ghost && ghost.y !== game.active.y) {
        for (const h of dropCells(ghost)) {
          if (h.y >= VISIBLE_H) continue;
          // since 3.2: an ink line under the colour, like the pieces' outlines, so it reads on every world's glass
          const gx = this.px(h.x) + c * 0.12;
          const gy = this.py(h.y) + c * 0.12;
          gg.roundRect(gx, gy, c * 0.76, c * 0.76, c * 0.3).stroke({ width: 4, color: OUTLINE, alpha: 0.4 });
          gg.roundRect(gx, gy, c * 0.76, c * 0.76, c * 0.3).stroke({ width: 2.2, color: PALETTE[h.color], alpha: 0.7 });
        }
      }
      // grab reticle: fades in fast, out a little slower
      const target = opts.grab ? 1 : 0;
      this.grabAmt += (target - this.grabAmt) * Math.min(1, dt * (target ? 22 : 12));
      const k = this.grabAmt;
      const cellsNow = dropCells(game.active);
      const shown = this.vis.filter((v) => v.y <= VISIBLE_H - 0.5);
      if (k > 0.02 && shown.length) {
        const xs = this.vis.map((v) => v.x);
        const ys = this.vis.map((v) => v.y);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const left = this.px(minX);
        const right = this.px(maxX) + c;
        const top = this.py(Math.min(VISIBLE_H - 1, Math.max(...ys)));
        const bottom = this.py(Math.min(...ys)) + c;
        const midY = (top + bottom) / 2;
        // lane down to where it will land
        const land = game.ghost ? this.py(Math.min(...dropCells(game.ghost).map((h) => h.y))) + c : jarH;
        if (land > bottom + 2) {
          gg.rect(left, bottom, right - left, land - bottom).fill({ color: 0xffffff, alpha: 0.06 * k });
          gg.rect(left, bottom, 1.5, land - bottom).fill({ color: 0xffffff, alpha: 0.16 * k });
          gg.rect(right - 1.5, bottom, 1.5, land - bottom).fill({ color: 0xffffff, alpha: 0.16 * k });
        }
        // crosshair hairline across the jar, broken where the Drop is
        const gap = c * 0.35;
        gg.rect(0, midY - 0.75, Math.max(0, left - gap), 1.5).fill({ color: 0xffffff, alpha: 0.14 * k });
        gg.rect(right + gap, midY - 0.75, Math.max(0, jarW - right - gap), 1.5).fill({ color: 0xffffff, alpha: 0.14 * k });
        // corner brackets pinch in as the grab lands, then breathe gently
        const pad = c * (0.1 + (1 - k) * 0.35) + Math.sin(t * 6) * c * 0.02;
        const L = c * 0.3;
        const bx0 = left - pad;
        const bx1 = right + pad;
        const by0 = top - pad;
        const by1 = bottom + pad;
        for (const [x, y, sx, sy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]] as const) {
          ag.moveTo(x, y + sy * L).lineTo(x, y).lineTo(x + sx * L, y);
        }
        ag.stroke({ width: Math.max(2, c * 0.07), color: 0xffffff, alpha: 0.85 * k, cap: 'round', join: 'round' });
      }

      // hold to guide: a glowing target line where the Drop will stop (just above the finger), and while it waits
      // there, a little bar under it that runs out as the wait does
      const aiming = opts.guide != null && opts.guide < game.active.y && opts.guide < VISIBLE_H;
      if (aiming) this.guideAt = opts.guide!;
      this.guideAmt += ((aiming ? 1 : 0) - this.guideAmt) * Math.min(1, dt * (aiming ? 24 : 10));
      if (this.guideAmt > 0.02 && shown.length) {
        const xs = cellsNow.map((h) => h.x);
        const left = this.px(Math.min(...xs));
        const right = this.px(Math.max(...xs)) + c;
        const y = this.py(this.guideAt) + c;
        const a = this.guideAmt * (0.75 + 0.25 * Math.sin(t * 10));
        const lw = Math.max(2, c * 0.08);
        gg.rect(left - c * 0.15, y - c * 0.3, right - left + c * 0.3, c * 0.3).fill({ color: 0xffffff, alpha: 0.1 * a });
        gg.roundRect(left - c * 0.15, y - lw / 2, right - left + c * 0.3, lw, lw / 2).fill({ color: 0xffffff, alpha: 0.9 * a });
      }
      if (game.guideWait > 0) {
        this.guideFull = Math.max(this.guideFull, game.guideWait);
        const xs = this.vis.map((v) => v.x);
        const left = this.px(Math.min(...xs)) + c * 0.15;
        const right = this.px(Math.max(...xs)) + c * 0.85;
        const y = this.py(Math.min(...this.vis.map((v) => v.y))) + c + c * 0.3; // below the grab reticle's brackets
        const share = game.guideWait / this.guideFull;
        const h = Math.max(3, c * 0.1);
        gg.roundRect(left, y, right - left, h, h / 2).fill({ color: OUTLINE, alpha: 0.35 });
        gg.roundRect(left, y, (right - left) * share, h, h / 2).fill({ color: 0xffd34d, alpha: 0.95 });
      } else this.guideFull = 0;

      const sa = t - this.spawnAt;
      // a deliberate "click" on each turn: quick pop that settles
      const ra = t - this.rotPulseAt;
      const rotPop = ra < 0.18 ? 0.09 * Math.exp(-ra * 22) * Math.cos(ra * 30) : 0;
      const fa = (t - this.firstFlyAt) / FIRST_FLY;
      const flying = fa >= 0 && fa < 1;
      if (fa >= 1 && fa < 1.25) this.rotPulseAt = Math.max(this.rotPulseAt, this.firstFlyAt + FIRST_FLY);
      const spawnScale = flying ? 1 : (sa < 0.22 ? 0.55 + 0.45 * easeOutBack(sa / 0.22) : 1) * (1 + 0.05 * k + rotPop);
      const swing = -(this.visAng - this.visAngT); // screen y is flipped
      // A: goo. The pill leans into sideways moves and springs back; B: squishes on walls; C: splats on landing.
      // Both halves share one transform, so the pill always stays in one piece.
      const ma = t - this.moveAt;
      const kick = ma < 0.04 ? ma / 0.04 : ma < 0.5 ? Math.exp(-(ma - 0.04) * 9) * Math.cos((ma - 0.04) * 20) : 0;
      const lean = Math.max(-1, Math.min(1, this.moveLag * 1.6 + this.moveDir * 0.75 * kick));
      const ba = t - this.bumpAt;
      const bump = ba < 0.05 ? ba / 0.05 : ba < 0.4 ? Math.exp(-(ba - 0.05) * 12) * Math.cos((ba - 0.05) * 28) : 0;
      const grounded = game.grounded;
      if (grounded && !this.wasGrounded && t - this.spawnAt > 0.05) {
        this.landAt = t;
        this.onLand?.();
        for (const v of this.vis) this.fx.burst(this.px(v.x) + c / 2, this.py(v.y) + c * 0.95, PALETTE[cellsNow[0].color], c, 2, 0.35);
      }
      this.wasGrounded = grounded;
      const la = t - this.landAt;
      const splat = la < 0.04 ? la / 0.04 : la < 0.45 ? Math.exp(-(la - 0.04) * 10) * Math.cos((la - 0.04) * 26) : 0;
      const centers = this.vis.map((v) => ({ x: this.px(v.x) + c / 2, y: this.py(v.y) + c / 2 }));
      const mx = (centers[0].x + centers[1].x) / 2;
      const my = (centers[0].y + centers[1].y) / 2;
      const pairH = Math.abs(centers[0].y - centers[1].y) + c;
      // 3.9+: the falling Drop sits a touch larger than the stack (DROP_LIFT), lifted off it
      let gsx = spawnScale * DROP_LIFT * (1 + Math.abs(lean) * 0.12) * (1 - 0.16 * bump) * (1 + 0.18 * splat);
      let gsy = spawnScale * DROP_LIFT * (1 - Math.abs(lean) * 0.08) * (1 + 0.1 * bump) * (1 - 0.2 * splat);
      const gox = this.bumpDir * c * 0.1 * Math.max(0, bump);
      const goy = (pairH / 2) * (1 - gsy / spawnScale); // keep its bottom on the floor while it squashes
      // the idle wiggle turns the whole pill (never each half on its own, which would step the seam)
      const wig = Math.sin(t * 7) * 0.025;
      const group = mat(gsx, gsy, lean * 0.14 + wig, mx + gox, my + goy);
      // 3.9+, on for everyone: a soft contact shadow on the spot the Drop will land, growing and darkening as it
      // closes in (Landing preview stays as the stronger, opt-in outline)
      const shadowAt = game.ghost;
      if (shadowAt && !flying) {
        const lc = dropCells(shadowAt);
        const low = Math.min(...lc.map((p) => p.y));
        if (low < VISIBLE_H) {
          const x0 = Math.min(...lc.map((p) => p.x));
          const x1 = Math.max(...lc.map((p) => p.x));
          const dist = Math.max(0, Math.min(...this.vis.map((v) => v.y)) - low);
          const k = 1 - Math.min(1, dist / CONTACT_RANGE);
          const grow = 0.6 + 0.4 * k;
          gg.ellipse((this.px(x0) + this.px(x1) + c) / 2, this.py(low) + c * 0.94, c * 0.35 * (x1 - x0 + 1) * grow, c * 0.09 * grow).fill({
            color: OUTLINE,
            alpha: 0.08 + 0.14 * k,
          });
        }
      }
      // 3.9+: the Drop is lifted off the stack: a soft ink shadow under the whole pill, a brighter shine, and a thin
      // light edge round it. Shadow and edge follow the pill's outline, so neither draws a line across the seam.
      const drawn: { h: (typeof cellsNow)[number]; m: Mat; g: Graphics }[] = [];
      cellsNow.forEach((h, i) => {
        const v = this.vis![i];
        if (v.y > VISIBLE_H - 0.5) return;
        if (flying) {
          // hop: out of the Next box on an arc, growing to full size, a little spin on the way
          // the whole pill flies as one piece (one transform), so the halves never tilt apart
          const ng = this.nextGeom;
          const e = Math.min(1, easeOutBack(fa));
          const fx0 = ng.px + ng.pc;
          const fy0 = ng.py + ng.pc / 2;
          const fx1 = mx * this.stretch; // the jar layer is stretched sideways; this layer is not
          const fy1 = my;
          const cx = fx0 + (fx1 - fx0) * e;
          const cy = fy0 + (fy1 - fy0) * fa * fa - Math.sin(Math.PI * fa) * c * 0.7;
          const sc = ng.pc / c + (1 - ng.pc / c) * e;
          const squish = 1 + 0.18 * Math.sin(Math.PI * fa);
          const wide = 1 + (this.stretch - 1) * e;
          const fly = mat((sc * wide) / squish, sc * squish, wig + Math.sin(Math.PI * 2 * fa) * 0.25, cx, cy);
          drawn.push({ h, m: mul(fly, mul(mat(1, 1, swing, centers[i].x - mx, centers[i].y - my), [1, 0, 0, 1, -c / 2, -c / 2])), g: flyG });
          return;
        }
        const local = mul(mat(1, 1, swing, centers[i].x - mx, centers[i].y - my), [1, 0, 0, 1, -c / 2, -c / 2]);
        drawn.push({ h, m: mul(group, local), g: ag });
      });
      if (drawn.length) {
        // the outline of the whole pill, in the first shown half's space (just that half when the other is still
        // above the jar)
        const { m, g: pg } = drawn[0];
        const link = drawn.length > 1 ? drawn[0].h.link : null;
        pg.setTransform(m[0], m[1], m[2], m[3], m[4], m[5] + c * DROP_SHADOW_Y);
        pillShape(pg, link, c, c * OUTLINE_W).fill({ color: OUTLINE, alpha: DROP_SHADOW_ALPHA });
        for (const d of drawn) {
          d.g.setTransform(d.m[0], d.m[1], d.m[2], d.m[3], d.m[4], d.m[5]);
          drawHalf(d.g, d.h.color, d.h.link, c, 1, 0, false, 'lift');
        }
        pg.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
        pillShape(pg, link, c, -c * 0.03).stroke({ width: c * 0.04, color: 0xffffff, alpha: DROP_EDGE_ALPHA });
        for (const d of drawn) d.g.resetTransform();
      }
    }

    // --- rim, danger pulse, incoming garbage droplets
    const fx = this.rim.clear();
    const pulse = danger ? 0.5 + 0.5 * Math.sin(t * 10) : 0;

    // 3.12+: one owner for the rim. Up to five effects used to draw on the same edge at once (a Rush chain in danger
    // stacked four), and the one that mattered most didn't stand out. Now, in order, Danger > Toon > Rush > chain glow >
    // streak: only the first that's on draws on the rim, the next shows as a faint halo outside it, the rest wait.
    if (!game.rushing) this.rushWarned = false;
    if (game.rushing && !this.rushOnAt) this.rushOnAt = t;
    if (!game.rushing && this.rushOnAt) {
      this.rushOnAt = 0;
      this.rushOffAt = t;
    }
    const rushOut = !game.rushing && t - this.rushOffAt < RUSH_UNWIND_S; // the stripe unwinding after a Rush
    const ga = t - this.chainGlowAt;
    const glowLen = 0.6 + this.chainGlowLevel * 0.3;
    const sk = this.versus ? 0 : this.streak;
    const fz = t - this.fizzAt;
    const toonOn = (!!this.toonFire && game.phase === 'clearing') || (!!this.toonAwe && t - this.toonAwe.at < 2.4);
    const on: Record<RimState, boolean> = {
      danger: danger,
      toon: toonOn,
      rush: game.rushing || rushOut,
      chain: ga < glowLen,
      streak: sk >= 3 || fz < 0.6,
    };
    const states = RIM_ORDER.filter((r) => on[r]);
    const owner = states[0] ?? null;
    const second = states[1] ?? null;

    const base = this.rainbowRim
      ? mix(hue((t * 0.08) % 1), 0xffffff, 0.25)
      : this.mirrorRim
        ? mix(mix(0xdfe6ff, this.rimColor, 0.3), 0xffffff, 0.25 + 0.25 * Math.sin(t * 1.7))
        : this.rimColor;
    const rimCol = owner === 'danger' ? mix(base, DANGER, pulse) : base;
    // danger: the inner ink ring of the die-cut edge pulses red
    if (owner === 'danger') {
      const { ink } = this.dieCut();
      fx.roundRect(-6 - ink / 2, -6 - ink / 2, jarW + 12 + ink, jarH + 12 + ink, 18 + ink / 2).stroke({ width: ink + 1, color: DANGER, alpha: 0.4 + 0.6 * pulse });
    }
    this.drawJarAnatomy(fx, c, rimCol);
    if (this.mirrorRim) this.mirrorGlint(fx, t);

    // the runner-up: a faint halo outside the rim, in its colour
    if (second) {
      const col =
        second === 'danger' ? DANGER
        : second === 'toon' ? (this.toonFire ? PALETTE[this.toonFire.color] : 0xfff3dc)
        : second === 'rush' ? 0xff7ad9
        : second === 'chain' ? hue((t * 1.6) % 1)
        : 0xff9a3c;
      const k = second === 'danger' ? 0.6 + 0.4 * pulse : second === 'chain' ? 1 - ga / glowLen : 1;
      fx.roundRect(-18, -18, jarW + 36, jarH + 36, 28).stroke({ width: 8, color: col, alpha: RIM_HALO_ALPHA * k });
    }

    // Sugar Rush: a candy-striped rim that spins, a pink glow and sparkles; in the last 3 s it flickers and says so, so
    // the end never comes as a surprise. It draws itself on round the rim from the jar's mouth as the Rush starts, and
    // unwinds back into it when it ends.
    if (game.rushing) {
      const left = game.rushFrames / 60;
      if (left <= 3 && !this.rushWarned) {
        this.rushWarned = true;
        this.fx.wordPopup('Rush ending!', jarW / 2, jarH * 0.3, c * 0.6, [0xff9fe0, 0xffffff], 1.2, 'rush');
      }
      if (t - this.rushSparkAt > 0.35) {
        this.rushSparkAt = t;
        // the sugar-happy Jellies fizz now and then (the glitter does the rest)
        const z = this.zoomSpots[Math.floor(Math.random() * this.zoomSpots.length)];
        if (z) this.fx.burst(z.x, z.y, Math.random() < 0.5 ? 0xffe27a : 0xffffff, c, 2, 0.45);
      }
    }
    if (owner === 'rush') {
      const left = game.rushing ? game.rushFrames / 60 : 0;
      const blink = game.rushing && left < 3 ? 0.55 + 0.45 * Math.sin(t * 18) : 1;
      // how much of the rim the stripe covers, spreading both ways from the mouth
      const cover = game.rushing ? easeOutCubic(Math.min(1, (t - this.rushOnAt) / RUSH_DRAW_S)) : 1 - easeOutCubic((t - this.rushOffAt) / RUSH_UNWIND_S);
      const per = 2 * (jarW + jarH + 36);
      const mouth = ((SPAWN_X + 1) * c + 9) / per;
      const near = (f: number): boolean => {
        const d = Math.abs(((f - mouth + 1.5) % 1) - 0.5);
        return d <= cover / 2;
      };
      if (cover >= 0.999) fx.roundRect(-9, -9, jarW + 18, jarH + 18, 21).stroke({ width: 6, color: 0xff7ad9, alpha: 0.85 * blink });
      else if (cover > 0.001) {
        // the pink band, drawn on as a path round the rim
        const steps = 96;
        let started = false;
        for (let s2 = 0; s2 <= steps; s2++) {
          const f = (mouth - cover / 2 + (cover * s2) / steps + 1) % 1;
          const pt = this.rimPoint(f, jarW, jarH);
          if (!started) fx.moveTo(pt.x, pt.y);
          else fx.lineTo(pt.x, pt.y);
          started = true;
        }
        fx.stroke({ width: 6, color: 0xff7ad9, alpha: 0.85 * blink, join: 'round', cap: 'round' });
      }
      const seg = c * 0.55;
      const n = Math.floor(per / seg);
      const off = ((t * c * 2.2) % (seg * 2)) / per;
      let any = false;
      for (let i2 = 0; i2 < n; i2 += 2) {
        const f0 = (i2 / n + off) % 1;
        const f1 = ((i2 + 1) / n + off) % 1;
        if (!near(f0) || !near(f1)) continue;
        const a0 = this.rimPoint(f0, jarW, jarH);
        const a1 = this.rimPoint(f1, jarW, jarH);
        fx.moveTo(a0.x, a0.y).lineTo(a1.x, a1.y);
        any = true;
      }
      if (any) fx.stroke({ width: 6, color: 0xffffff, alpha: 0.9 * blink, cap: 'round' });
      const glowK = blink * cover;
      fx.roundRect(-16, -16, jarW + 32, jarH + 32, 26).stroke({ width: 10, color: 0xff7ad9, alpha: 0.18 * glowK });
      // and a soft gold halo breathing outside it
      fx.roundRect(-24, -24, jarW + 48, jarH + 48, 32).stroke({ width: 10, color: 0xffd34d, alpha: (0.08 + 0.06 * Math.sin(t * 3)) * glowK });
    }
    // chain fever: the rim runs rainbow for a moment, longer and brighter for bigger chains
    if (owner === 'chain') {
      const k = 1 - ga / glowLen;
      fx.roundRect(-8, -8, jarW + 16, jarH + 16, 20).stroke({ width: 4 + this.chainGlowLevel * 2.5 * k, color: hue((t * 1.6) % 1), alpha: 0.9 * k });
      fx.roundRect(-14, -14, jarW + 28, jarH + 28, 24).stroke({ width: 8, color: hue((t * 1.6 + 0.33) % 1), alpha: 0.25 * k });
    }
    // streak (2.3+): from 3 Drops in a row that popped something the rim warms up; from 5 little flames lick up
    // the outside of the walls; a miss puffs it out
    if (owner === 'streak' && sk >= 3) {
      const heat = Math.min(1, (sk - 2) / 6);
      const pulse2 = 0.75 + 0.25 * Math.sin(t * 6);
      const fresh = Math.max(0, 1 - (t - this.streakAt) / 0.5);
      fx.roundRect(-10, -10, jarW + 20, jarH + 20, 22).stroke({ width: 3 + heat * 4 + fresh * 4, color: 0xff9a3c, alpha: Math.min(1, (0.22 + heat * 0.3) * pulse2 + fresh * 0.4) });
      if (sk >= 5) {
        const n = Math.max(3, Math.round(jarH / (c * 1.6)));
        for (const side of [-1, 1]) {
          const wx = side < 0 ? -12 : jarW + 12;
          for (let i2 = 0; i2 < n; i2++) {
            const fy = jarH * (0.15 + (0.8 * i2) / (n - 1));
            const fl = 0.6 + 0.4 * Math.sin(t * 13 + i2 * 2.1 + side) * Math.sin(t * 7.3 + i2);
            const h = c * (0.28 + heat * 0.22) * fl;
            const w = c * 0.13;
            for (const [col, k] of [[0xff6a2a, 1], [0xffd34d, 0.55]] as const) {
              fx.moveTo(wx, fy + w * k)
                .quadraticCurveTo(wx + side * w * 1.6 * k, fy, wx + side * h * 0.35 * k, fy - h * k)
                .quadraticCurveTo(wx - side * w * 0.4 * k, fy - w * 0.2, wx, fy + w * k)
                .fill({ color: col, alpha: 0.75 * pulse2 });
            }
          }
        }
      }
    }
    if (owner === 'streak' && fz < 0.6) fx.roundRect(-10, -10, jarW + 20, jarH + 20, 22).stroke({ width: 6, color: 0x9aa3b8, alpha: 0.5 * (1 - fz / 0.6) });

    // the streak badge (3.12+: a drawn flame, not the 🔥 emoji, which looked different on every phone): always shown
    // from 3, whoever owns the rim
    this.streakBadge.visible = sk >= 3;
    const sf = this.streakFlame.clear();
    sf.visible = sk >= 3;
    if (sk >= 3) {
      const fs = Math.round(c * 0.5);
      if (this.streakBadge.style.fontSize !== fs) this.streakBadge.style.fontSize = fs;
      const label = `${sk}`;
      if (this.streakBadge.text !== label) this.streakBadge.text = label;
      const bump = Math.max(0, 1 - (t - this.streakAt) / 0.3);
      const bx = c * 0.3 * this.fx.xScale;
      const by = c * (game.rushing ? 2.95 : 2.15); // under the Sugar Rush lollipop (and, in a Rush, under its pops count)
      const fsz = c * 0.5 * (1 + bump * 0.35);
      this.streakBadge.scale.set(1 + bump * 0.35);
      this.streakBadge.position.set(bx + fsz * 0.95, by);
      this.streakBadge.alpha = 0.92;
      flameIcon(sf, bx + fsz * 0.4, by, fsz, 0.92 + 0.08 * Math.sin(t * 13) * Math.sin(t * 7.3), Math.min(1, (sk - 2) / 6));
    }
    this.renderIncoming(fx, game, t, dt, jarH);
    this.renderGifts(fx, game, t);
    if (game.kitchen) this.renderCandy(fx, game, t);

    this.drawSide(game, t);
    if (game.kitchen) {
      this.orders.update(game, t);
      const n = [0, 0, 0];
      for (const q of candies(game.board)) n[q.size - 1]++;
      this.ladder.update(n, t);
    }
    else this.trio.update(t, beatPulse, danger, lost);
    if (this.versus) this.opp.update(t);
    if (this.echoN) this.echo.update();
  }

  /**
   * Incoming garbage (versus), in three states (3.11+). Before, the drops just bobbed above the jar until they fell, so
   * nothing said *when*: it lands after your own pops, before your next Drop.
   * - Queued: the drops bob above their columns with a faint line down each; "×N" when more than one attack waits
   *   (one lands per Drop, the next in front, the rest fainter behind it).
   * - Armed: the attack that lands next swells, wobbles twice as fast, and its lines turn to dashes running down to
   *   the top of the stack, from the moment your Drop touches down (or while your pops play out) until it falls.
   *   A soft two-note creak says so once (onGarbageArmed).
   * - Letting go: when it falls, each drop stretches down for a moment before the pieces drop into the jar.
   */
  private renderIncoming(fx: Graphics, game: Game, t: number, dt: number, jarH: number): void {
    const c = this.cell;
    const pending = game.pendingGarbage;
    const lead = pending[0];
    const armed = !!lead && game.phase !== 'won' && game.phase !== 'lost' && (game.phase !== 'falling' || game.grounded);
    this.garbArm += ((armed ? 1 : 0) - this.garbArm) * Math.min(1, dt * GARBAGE_ARM_RATE);
    if (!lead) this.garbArmedFor = null;
    else if (armed && this.garbArmedFor !== lead) {
      this.garbArmedFor = lead;
      this.onGarbageArmed?.();
    }
    const arm = lead ? this.garbArm : 0;
    this.garbPhase += dt * (GARBAGE_WOBBLE_HZ * (1 + arm)) * Math.PI * 2;

    // stack height per column, for the armed dashes
    const top = (x: number): number => {
      for (let y = VISIBLE_H - 1; y >= 0; y--) if (game.board.get(x, y)) return this.py(y);
      return jarH;
    };
    // the ones behind first, so the attack that lands next is drawn on top
    for (let a = pending.length - 1; a >= 0; a--) {
      const atk = pending[a];
      const isLead = a === 0;
      const k = isLead ? arm : 0;
      const alpha = isLead ? 1 : 0.55;
      const lift = isLead ? 0 : c * 0.22 * Math.min(a, 2);
      atk.colors.forEach((col, i) => {
        const x = atk.columns[i];
        const bob = Math.sin(this.garbPhase + i * 1.3 + a) * c * 0.07 * (1 + k * 0.6);
        const cx = x * c + c / 2;
        const cy = -c * 0.5 + bob - lift;
        const sc = 1 + 0.25 * k;
        this.goo(fx, cx, cy, sc, sc, col, alpha);
        if (!isLead) return;
        const lineA = GARBAGE_LINE + (GARBAGE_LINE_ARMED - GARBAGE_LINE) * k;
        if (k < 0.5) fx.rect(cx - 1, 0, 2, jarH).fill({ color: PALETTE[col], alpha: lineA * (1 - k * 2) * (0.85 + 0.15 * Math.sin(t * 8)) });
        if (k > 0.02) {
          // dashes running down to where it will land
          const end = top(x);
          const dash = c * 0.3;
          const gap = c * 0.2;
          const off = (t * c * 2.2) % (dash + gap);
          for (let y = -gap + off; y < end; y += dash + gap) {
            const y0 = Math.max(0, y);
            const y1 = Math.min(end, y + dash);
            if (y1 > y0) fx.rect(cx - 1.5, y0, 3, y1 - y0).fill({ color: PALETTE[col], alpha: lineA * k });
          }
        }
      });
    }

    // letting go: the drops that just fell stretch down from where they hung, then they're the pieces in the jar
    const lg = this.letGo;
    if (lg) {
      const age = t - lg.at;
      if (age >= GARBAGE_LET_GO) this.letGo = null;
      else {
        const u = age / GARBAGE_LET_GO;
        for (const d of lg.drops) this.goo(fx, d.x * c + c / 2, -c * 0.5, 1.25 / (1 + 0.15 * u), 1.25 * (1 + 0.3 * u * u), d.color, 1 - 0.4 * u);
      }
    }

    // ×N: more than one attack waiting
    const badge = this.garbBadge;
    badge.visible = pending.length > 1;
    if (badge.visible) {
      const label = `×${pending.length}`;
      if (badge.text !== label) badge.text = label;
      const fs = Math.round(c * 0.42);
      if (badge.style.fontSize !== fs) badge.style.fontSize = fs;
      const right = (Math.max(...lead!.columns) + 1) * c + c * 0.08;
      const left = Math.min(...lead!.columns) * c - c * 0.08;
      const onRight = right < W * c - c * 0.7;
      badge.anchor.set(onRight ? 0 : 1, 0.5);
      badge.position.set((onRight ? right : left) * this.stretch, -c * 0.5);
    }
  }

  /** One drop of incoming goo, centred at (cx, cy), scaled from its tip (sx, sy), with tiny angry eyes. */
  private goo(g: Graphics, cx: number, cy: number, sx: number, sy: number, color: Color, alpha: number): void {
    const c = this.cell;
    const tipY = cy - c * 0.3;
    const P = (dx: number, dy: number): [number, number] => [cx + dx * c * sx, tipY + (dy + 0.3) * c * sy];
    g.moveTo(...P(0, -0.3))
      .quadraticCurveTo(...P(0.24, 0.02), ...P(0, 0.2))
      .quadraticCurveTo(...P(-0.24, 0.02), ...P(0, -0.3))
      .fill({ color: PALETTE[color], alpha });
    const [hx, hy] = P(-0.06, -0.02);
    g.circle(hx, hy, c * 0.05 * sx).fill({ color: 0xffffff, alpha: 0.6 * alpha });
    const [ex, ey] = P(-0.09, -0.02);
    g.rect(ex, ey, c * 0.06 * sx, c * 0.025 * sy).fill({ color: INK, alpha });
    const [fx2] = P(0.03, -0.02);
    g.rect(fx2, ey, c * 0.06 * sx, c * 0.025 * sy).fill({ color: INK, alpha });
  }

  /**
   * The jar's collar (3.2+: in the sticker style): an ink-outlined glass funnel around the two spawn columns (the
   * jar's mouth, where Drops come in), topped with a rolled lip in the world's colour. It rises from the die-cut edge.
   */
  private drawJarAnatomy(g: Graphics, c: number, rim: number): void {
    const { ink, e } = this.dieCut();
    const m0 = SPAWN_X * c - c * 0.2;
    const m1 = (SPAWN_X + 2) * c + c * 0.2;
    const top = -e;
    // the rolled lip's height, and the funnel's: on a phone it fits the gap under the strip above
    const ch0 = Math.max(9, c * 0.3);
    const avail = this.topBar ? BAR_GAP * c - e - 3 : c * 0.8;
    const ch = Math.min(ch0, avail * 0.45);
    const lipH = Math.max(4, avail - ch);
    const flare = lipH * 0.84;
    // open the edge where the funnel meets it
    g.rect(m0 + ink / 2, top - 1, m1 - m0 - ink, e - 6 + 2).fill({ color: this.glassTint });
    // the funnel's glass, then its two ink walls
    g.poly([m0, -6, m0, top, m0 - flare, top - lipH, m1 + flare, top - lipH, m1, top, m1, -6]).fill({ color: mix(this.glassTint, rim, 0.3) });
    g.moveTo(m0, -6 - ink).lineTo(m0, top).lineTo(m0 - flare, top - lipH).stroke({ width: ink, color: OUTLINE, join: 'round', cap: 'round' });
    g.moveTo(m1, -6 - ink).lineTo(m1, top).lineTo(m1 + flare, top - lipH).stroke({ width: ink, color: OUTLINE, join: 'round', cap: 'round' });
    // a glint down the left wall
    g.moveTo(m0 - flare * 0.25 + ink, top - lipH * 0.25).lineTo(m0 - flare * 0.7 + ink, top - lipH * 0.7).stroke({ width: Math.max(2, c * 0.05), color: 0xffffff, alpha: 0.55, cap: 'round' });
    // the rolled lip: a candy-coloured bar with an ink edge and a shine
    const cx0 = m0 - flare - c * 0.18;
    const cw = m1 - m0 + (flare + c * 0.18) * 2;
    const cy = top - lipH - ch * 0.6;
    g.roundRect(cx0, cy, cw, ch, ch / 2).fill({ color: rim }).stroke({ width: ink, color: OUTLINE });
    g.roundRect(cx0 + ch * 0.6, cy + ch * 0.2, cw - ch * 1.6, Math.max(2, ch * 0.22), ch * 0.11).fill({ color: 0xffffff, alpha: 0.8 });
  }

  private drawSide(game: Game, t: number): void {
    const bounceAge = t - this.nextBounce;
    if (game.version === this.sideVersion && bounceAge > 0.3) return;
    this.sideVersion = game.version;
    const c = this.cell;
    const s = this.side.clear();
    const x0 = this.topBar ? 0 : W * c + c * 0.5;
    const y0 = this.topBar ? -(BAR_H + BAR_GAP) * c : 0;
    const boxH = this.topBar ? BAR_H * c : c * 2.4;
    const boxW = c * (this.topBar ? TOP_NEXT_W : NEXT_W);
    // stands apart from the strip: accent outline with a soft halo, and a caption
    s.roundRect(x0 - 3, y0 - 3, boxW + 6, boxH + 6, 15).stroke({ width: 5, color: this.rimColor, alpha: 0.22 });
    candyCard(s, x0, y0, boxW, boxH, 12, 0.92, this.rimColor, 2);
    const labelH = c * 0.42;
    this.nextLabel.style.fontSize = Math.max(9, Math.round(c * 0.3));
    this.nextLabel.style.fill = this.rimColor;
    this.nextLabel.position.set(x0 + boxW / 2, y0 + c * 0.12);
    const r = this.statsRect;
    if (r) candyCard(s, r.x, r.y, r.w, r.h);
    // level start: the first Drop waits here so the player sees what they start with
    const held = this.firstHeld && game.active;
    const n = held ? { a: game.active!.a, b: game.active!.b } : game.nextDrop;
    // and the Drop after it: smaller and dimmed underneath, so the eye goes to NEXT first
    const n2 = held ? game.nextDrop : game.afterNextDrop;
    const b = bounceAge < 0.3 ? 1 + 0.25 * Math.exp(-bounceAge * 14) * Math.cos(bounceAge * 30) : 1;
    const pc = Math.min(c * 0.86, (boxW - c * 0.3) / 2);
    const px = x0 + (boxW - pc * 2) / 2;
    const py = y0 + labelH + c * 0.02;
    const c2 = pc * 0.55;
    const p2 = { x: x0 + (boxW - c2 * 2) / 2, y: py + pc + c * 0.1 };
    // drawn solid, then dimmed with a card-coloured veil over the whole pill: see-through halves each showed their own
    // ink ring (and the fills doubled where they overlap), so the small pill read as two touching circles
    drawHalf(s.setTransform(1, 0, 0, 1, p2.x, p2.y), n2.a, 'R', c2);
    drawHalf(s.setTransform(1, 0, 0, 1, p2.x + c2, p2.y), n2.b, 'L', c2);
    pillShape(s.setTransform(1, 0, 0, 1, p2.x, p2.y), 'R', c2, c2 * OUTLINE_W + 1).fill({ color: CARD, alpha: 0.3 });
    s.resetTransform();
    const cx = x0 + boxW / 2;
    const cy = py + pc / 2;
    this.nextGeom = { px, py, pc };
    // 3.27+: a Toon Blob on its way (earned by this chain, or coming down now) shows its face on the box's corner
    const incoming = game.toonIncoming;
    if (incoming) {
      const bc = Math.min(c * 0.78, boxH * 0.42);
      const bx = x0 + boxW - bc * 0.72;
      const by = y0 - bc * 0.28;
      s.circle(bx + bc / 2, by + bc / 2, bc * 0.62).fill({ color: CARD, alpha: 0.95 }).stroke({ width: 2.5, color: TOON_TINT[incoming], alpha: 0.95 });
      s.setTransform(1, 0, 0, 1, bx, by);
      drawToon(s, incoming, bc, { t: 0, fire: 0, look: { x: -0.6, y: 0.3 } });
      s.resetTransform();
    }
    for (const [i, col, link] of [[0, n.a, 'R'], [1, n.b, 'L']] as const) {
      const hx = px + i * pc;
      s.setTransform(b, 0, 0, b, cx + (hx - cx) * b, cy + (py - cy) * b);
      drawHalf(s, col, link, pc);
      s.resetTransform();
    }
  }
}
