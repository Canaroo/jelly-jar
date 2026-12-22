import { Container, Graphics, Point, Text } from 'pixi.js';
import { T } from '../tuning';
import { easeOutBack, star } from './jelly';
import { DISPLAY_FONT } from './theme';

/** How often a counting score number may change (3.8+; it changed every frame before). */
const SCORE_COUNT_HZ = 30;

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: number;
  life: number;
  max: number;
}

interface Stain {
  blobs: { x: number; y: number; r: number }[];
  color: number;
  life: number;
  max: number;
}

interface Trail {
  x: number;
  y0: number;
  y1: number;
  w: number;
  color: number;
  life: number;
  max: number;
}

interface Popup {
  tag?: string;
  text: Text;
  life: number;
  max: number;
  y0: number;
  /** See-through-ness over the falling Drop (1 = solid), eased. */
  veil: number;
}

/** A popup's footprint, for keeping words off each other and off the Drop. */
interface Box {
  x: number;
  y: number;
  hw: number;
  hh: number;
}

/**
 * A pop's points (2.3+): tiered by value, counts up from 0, holds a beat, then flies into the score in the top bar
 * with a sparkle trail. 0 small (white), 1 good (gold, bounce), 2 great (orange-pink, slams in), 3 huge (rainbow,
 * slams in, shakes). In a Rush everything glows pink and wears a ×2 badge.
 */
interface ScorePop {
  box: Container;
  num: Text;
  value: number;
  shown: number;
  /** Age when the shown number last changed (see SCORE_COUNT_HZ). */
  shownAt: number;
  tier: number;
  rush: boolean;
  x: number;
  y: number;
  age: number;
  count: number;
  hold: number;
  fly: number;
  /** In flight: where it set off from, and the score's spot it heads for (popups' own coordinates). */
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  flying: boolean;
  /** No score to fly to (versus): it just floats up and fades, the old way. */
  floatOnly: boolean;
  lastTick: number;
  done: boolean;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  life: number;
  max: number;
  r: number;
}

export const SCORE_TIERS = [50, 200, 800] as const;
export const scoreTier = (v: number) => (v >= SCORE_TIERS[2] ? 3 : v >= SCORE_TIERS[1] ? 2 : v >= SCORE_TIERS[0] ? 1 : 0);
const TIER_FILL = [0xffffff, 0xffd34d, 0xff8f4a, 0xffffff];
const TIER_STROKE = [0x8a5a00, 0x5a2a00, 0x7a0f4a, 0x1a1030];
const RAINBOW = [0xff2a55, 0xff8f4a, 0xffd34d, 0x6be08a, 0x4ab8ff, 0xb57cff];

interface Word {
  tag?: string;
  box: Container;
  letters: Text[];
  life: number;
  max: number;
  y0: number;
  /** >0: the word slams in from this much bigger and squashes into place. */
  slam: number;
  /** Shrinks a word too wide for the jar so every letter stays on screen (3.30+; 1: fits). */
  fit: number;
  /** Half the word's width and height as drawn (for lanes and the Drop's keep-clear). */
  hw: number;
  hh: number;
  veil: number;
  /** On the jar's top lip (3.33+): it holds still there instead of floating up. */
  band?: boolean;
  /** A lip word's natural width (px), to refit it when the room on the lip changes (a Rush starts). */
  w0?: number;
}

/** One line queued for the lip while another is still being read. */
interface BandLine {
  word: string;
  colors: number[];
  life: number;
  slam: number;
}

/** How long a line on the lip stays before the next queued one may take its place (seconds). */
const BAND_READ_S = 0.7;

/**
 * Words over the falling Drop (3.30+) fade to this, so they never hide the piece being steered, yet stay readable.
 * WORD_GAP: the space kept between two words on screen, in cells.
 */
const VEIL_ALPHA = 0.28;
const WORD_GAP = 0.12;

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  width: number;
  color: number;
  life: number;
  max: number;
}

interface Confetto {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: number;
  life: number;
  max: number;
  star: boolean;
}

/**
 * How a popped Jelly's ghost leaves (1.41): most just float up waving; now and then one wears a halo, tips a little
 * top hat, or zooms up and bonks its head on the jar lid. The last Jelly's ghost does a loop-de-loop, turns back,
 * waves and blows the jar a kiss.
 */
export type GhostStyle = 'plain' | 'halo' | 'hat' | 'bonk' | 'finale';

interface Ghost {
  x: number;
  y: number;
  color: number;
  life: number;
  max: number;
  seed: number;
  style: GhostStyle;
  /** Ghosts that popped together hold hands on the way up (same group id, neighbours by x). */
  group: number;
  /** Where it was last drawn (for the hand-holding). */
  gx: number;
  gy: number;
  /** In a hand-holding line: where it moves to (side by side, at the group's height) and its place in the line. */
  lineX: number;
  lineY: number;
  slot: number;
}

interface Heart {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
}

/** A little cartoon heart centred at (x, y). */
function drawHeart(g: Graphics, x: number, y: number, size: number, color: number, alpha: number): void {
  const r = size * 0.3;
  g.circle(x - r, y - r * 0.3, r).fill({ color, alpha });
  g.circle(x + r, y - r * 0.3, r).fill({ color, alpha });
  g.poly([x - r * 1.95, y - r * 0.05, x + r * 1.95, y - r * 0.05, x, y + r * 2.1]).fill({ color, alpha });
}

const GHOST_LIFE: Record<GhostStyle, number> = { plain: 1.6, halo: 1.8, hat: 1.9, bonk: 2.4, finale: 2.8 };

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wob: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Blend a color toward white. */
function lighten(c: number, k: number): number {
  const ch = (sh: number) => {
    const v = (c >> sh) & 255;
    return Math.round(v + (255 - v) * k) << sh;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Juice layer: radial droplets, glass splatter stains, hard-drop trails, chain popups, ambient bubbles. */
export class Fx {
  /** Drawn under the cells: stains on the glass, ambient bubbles. */
  readonly under = new Graphics();
  /** Drawn over the cells: droplets, trails. */
  readonly over = new Graphics();
  readonly popups = new Container();
  /** Sparkles live with the popups (unstretched, and free to follow points out of the jar to the score). */
  private readonly sparkG = new Graphics();

  constructor() {
    this.popups.addChild(this.sparkG);
  }

  private droplets: Droplet[] = [];
  private stains: Stain[] = [];
  private trails: Trail[] = [];
  private texts: Popup[] = [];
  private words: Word[] = [];
  private bubbles: Bubble[] = [];
  private rings: Ring[] = [];
  private confetti: Confetto[] = [];
  private ghosts: Ghost[] = [];
  private hearts: Heart[] = [];
  private scores: ScorePop[] = [];
  private sparkles: Sparkle[] = [];
  /** Where the score is on screen (canvas pixels), for points to fly into; null: they float off instead. */
  scoreTarget: (() => { x: number; y: number } | null) | null = null;
  /** A pop's points reached the score. */
  onScoreArrive: ((value: number, tier: number) => void) | null = null;
  /** A tick while a pop's points count up (tier ≥ 2), k from 0 to 1. */
  onScoreTick: ((tier: number, k: number) => void) | null = null;
  private time = 0;
  private flashColor = 0xffffff;
  private flashLife = 0;
  private flashMax = 1;
  private flashPeak = 0;
  private w = 0;
  private h = 0;
  private cell = 32;

  /** Horizontal stretch of the jar layer; popups are drawn unstretched, so their x is mapped through it. */
  xScale = 1;
  /**
   * The jar's top lip (3.33+, portrait): the strip of the screen between the top bar and the jar, in popup space
   * (y is its middle, h its height; x0..x1 the part free for words). When set, every cheer and call-out is written
   * there, one line at a time, never over the play area. null: words go in the jar as before (landscape).
   */
  band: { y: number; h: number; x0: number; x1: number } | null = null;
  private bandQueue: BandLine[] = [];

  /** What words must not cover (3.30+): the falling Drop or the steered Toon Blob, in popup space; null: nothing. */
  private keep: Box | null = null;

  /**
   * Tell the popups where the piece in play is (jar pixels, before the stretch): any word over it goes see-through
   * until it moves off, so a cheer can never hide where the Drop is going.
   */
  keepClear(x0: number, y0: number, x1: number, y1: number): void {
    const pad = this.cell * 0.35;
    this.keep = { x: ((x0 + x1) / 2) * this.xScale, y: (y0 + y1) / 2, hw: ((x1 - x0) / 2) * this.xScale + pad, hh: (y1 - y0) / 2 + pad };
  }

  noKeepClear(): void {
    this.keep = null;
  }

  /** Where every word and label on screen is now (those already hurrying off don't count). */
  private boxes(): Box[] {
    const out: Box[] = [];
    for (const w of this.words) {
      if (w.life <= 0.15) continue;
      const sc = Math.max(1, w.box.scale.x / w.fit);
      out.push({ x: w.box.x, y: w.box.y, hw: w.hw * sc, hh: w.hh * sc });
    }
    for (const p of this.texts) {
      if (p.life <= 0.15) continue;
      out.push({ x: p.text.x, y: p.text.y, hw: (p.text.width / 2) * 1.0, hh: (p.text.height / 2) * 0.8 });
    }
    return out;
  }

  /**
   * A lane for a new word (3.30+): its own height if that's free, else the nearest free spot just below or above
   * it, so two cheers never land on top of each other and every word can be read. Before 3.30 only words with the
   * same tag made room (the older one hurried off); a chain total could land on "SUGAR RUSH!".
   */
  private lane(x: number, y: number, hw: number, hh: number): number {
    const others = this.boxes();
    if (!others.length) return y;
    const gap = this.cell * WORD_GAP;
    const hits = (yy: number) => others.some((o) => Math.abs(o.x - x) < o.hw + hw && Math.abs(o.y - yy) < o.hh + hh + gap);
    if (!hits(y)) return y;
    const step = Math.max(4, hh * 0.5);
    const lo = hh + 4;
    const hi = this.h - hh - 4;
    // newer words go below older ones first: everything drifts up, so the stack keeps its reading order
    for (let k = 1; k <= 16; k++) {
      for (const yy of [y + k * step, y - k * step]) if (yy >= lo && yy <= hi && !hits(yy)) return yy;
    }
    return y;
  }

  /** Eases a popup's see-through-ness: down while it covers the piece in play, back up once it doesn't. */
  private veilFor(cur: number, x: number, y: number, hw: number, hh: number, dt: number): number {
    const k = this.keep;
    const over = !!k && Math.abs(k.x - x) < k.hw + hw && Math.abs(k.y - y) < k.hh + hh;
    const target = over ? VEIL_ALPHA : 1;
    return cur + (target - cur) * (1 - Math.exp(-dt * 16));
  }

  resize(w: number, h: number, cell: number): void {
    this.w = w;
    this.h = h;
    this.cell = cell;
    this.bubbles = [];
    this.syncBubbles();
  }

  private newBubble(): Bubble {
    const c = this.cell;
    return { x: rand(0, this.w), y: rand(0, this.h), r: rand(c * 0.04, c * 0.12), speed: rand(c * 0.3, c * 0.9), wob: rand(0, 10) };
  }

  private syncBubbles(): void {
    const n = Math.round(T.bubbles);
    while (this.bubbles.length < n) this.bubbles.push(this.newBubble());
    if (this.bubbles.length > n) this.bubbles.length = n;
  }

  /** Burst of juice from a popped cell (center cx, cy). */
  burst(cx: number, cy: number, color: number, cell: number, count = 7, power = 1): void {
    const n = Math.round(count * T.droplets);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const sp = rand(2.5, 6) * cell * power * T.dropletSpeed;
      const max = rand(0.45, 0.75) * T.dropletLife;
      this.droplets.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - cell * 2,
        r: rand(0.07, 0.15) * cell,
        color,
        life: max,
        max,
      });
    }
  }

  stain(cx: number, cy: number, color: number, cell: number): void {
    const blobs = Array.from({ length: 4 }, (_, i) => ({
      x: cx + (i === 0 ? 0 : rand(-0.5, 0.5) * cell),
      y: cy + (i === 0 ? 0 : rand(-0.5, 0.5) * cell),
      r: (i === 0 ? 0.5 : rand(0.12, 0.25)) * cell,
    }));
    if (T.stainLife <= 0 || T.stainAlpha <= 0) return;
    this.stains.push({ blobs, color, life: T.stainLife, max: T.stainLife });
  }

  /** Expanding shockwave ring. */
  ring(x: number, y: number, color: number, r0: number, r1: number, width: number, life = 0.45): void {
    this.rings.push({ x, y, r0, r1, width, color, life, max: life });
  }

  /** Fluttering confetti and little stars that spin and drift down. */
  burstConfetti(x: number, y: number, n: number, colors: number[], power = 1): void {
    const c = this.cell;
    for (let i = 0; i < Math.round(n * T.droplets); i++) {
      const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      const sp = rand(3, 8) * c * power;
      const max = rand(0.9, 1.5);
      const star = Math.random() < 0.3;
      this.confetti.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        rot: rand(0, Math.PI * 2),
        vr: rand(-14, 14),
        w: (star ? rand(0.14, 0.22) : rand(0.12, 0.2)) * c,
        h: rand(0.06, 0.1) * c,
        color: colors[i % colors.length],
        life: max,
        max,
        star,
      });
    }
  }

  /** A popped Jelly's little ghost floats up, swaying and waving goodbye. */
  /**
   * A popped Jelly's ghost. Ghosts in the same `group` (popped together) line up side by side at (lineX, lineY),
   * `slot` along the line, and float up holding hands.
   */
  ghost(x: number, y: number, color: number, style: GhostStyle = 'plain', group = 0, seed = Math.random() * 6, line?: { x: number; y: number; slot: number }): void {
    if (this.ghosts.length > 14) this.ghosts.shift();
    const life = GHOST_LIFE[style] + (group ? 0.4 : 0);
    this.ghosts.push({ x, y, color, life, max: life, seed, style, group, gx: x, gy: y, lineX: line?.x ?? x, lineY: line?.y ?? y, slot: line?.slot ?? 0 });
  }

  /** A blown kiss: a little heart that drifts off and fades. */
  heart(x: number, y: number, vx: number, vy: number, size: number): void {
    this.hearts.push({ x, y, vx, vy, life: 1.3, max: 1.3, size });
  }

  /** Whole-jar flash. */
  flash(color: number, alpha: number, life = 0.25): void {
    if (alpha < this.flashPeak * (this.flashLife / this.flashMax)) return;
    this.flashColor = color;
    this.flashPeak = alpha;
    this.flashLife = life;
    this.flashMax = life;
  }

  trail(x: number, y0: number, y1: number, w: number, color: number): void {
    this.trails.push({ x, y0, y1, w, color, life: 0.16, max: 0.16 });
  }

  /** A new popup with the same tag hurries older ones off-stage, so rapid chains never pile up. */
  private retire(tag?: string): void {
    if (!tag) return;
    for (const p of this.texts) if (p.tag === tag) p.life = Math.min(p.life, 0.12);
    for (const w of this.words) if (w.tag === tag) w.life = Math.min(w.life, 0.12);
  }

  popup(text: string, x: number, y: number, color: number, size: number, tag?: string): void {
    // a tagged label (the chain total) is a call-out: on the lip. Untagged ones are a Jelly's own "hi!", left by it.
    if (this.band && tag) {
      this.bandWord(text, [color, 0xffffff], 1.1, 0);
      return;
    }
    this.retire(tag);
    const t = new Text({
      text,
      style: {
        fontFamily: DISPLAY_FONT,
        fontWeight: '900',
        fontSize: size * T.popupSize,
        fill: color,
        stroke: { color: 0x0b1020, width: Math.max(3, size * 0.16), join: 'round' },
        align: 'center',
      },
    });
    t.anchor.set(0.5);
    // keep the whole label inside the jar (at its 1.2× peak scale)
    const half = (t.width * 1.2) / 2 + 4;
    const W = this.w * this.xScale;
    x *= this.xScale;
    const px = W > half * 2 ? Math.min(Math.max(x, half), W - half) : W / 2;
    y = this.lane(px, y, (t.width * 1.2) / 2, (t.height * 1.2 * 0.8) / 2);
    t.position.set(px, y);
    this.popups.addChild(t);
    this.texts.push({ tag, text: t, life: 0.95, max: 0.95, y0: y, veil: 1 });
  }

  /** Bouncy multicolor word: each letter pops in on a stagger and rides a wave. */
  wordPopup(word: string, x: number, y: number, size: number, colors = [0xff2a55, 0xffbe00, 0x0088ff, 0xffffff], life = 1.1, tag?: string, slam = 0): void {
    if (this.band) {
      // a chain's cheer is about right now: it takes the lip at once rather than wait its turn
      if (tag === 'cheer') this.showBand({ word, colors, life, slam });
      else this.bandWord(word, colors, life, slam);
      return;
    }
    this.retire(tag);
    const box = new Container();
    const letters: Text[] = [];
    let cx = 0;
    [...word].forEach((ch, i) => {
      const t = new Text({
        text: ch,
        style: {
          fontFamily: DISPLAY_FONT,
          fontWeight: '900',
          fontSize: size * T.popupSize,
          fill: colors[i % colors.length],
          stroke: { color: 0x0b1020, width: Math.max(3, size * T.popupSize * 0.18), join: 'round' },
        },
      });
      t.anchor.set(0, 0.5);
      t.x = cx;
      cx += t.width - size * T.popupSize * 0.06;
      t.scale.set(0);
      letters.push(t);
      box.addChild(t);
    });
    for (const l of letters) l.x -= cx / 2;
    const W = this.w * this.xScale;
    // 3.30+: a word wider than the jar is drawn smaller rather than run off both sides
    const fit = W > 0 ? Math.min(1, (W - 12) / cx) : 1;
    const half = (cx * fit) / 2 + 6;
    x *= this.xScale;
    const bx = W > half * 2 ? Math.min(Math.max(x, half), W - half) : W / 2;
    // the letters ride a wave of ±0.1 cell, so the word is a little taller than its type
    const hw = (cx * fit) / 2;
    const hh = (size * T.popupSize * 0.62 + this.cell * 0.1) * fit;
    y = this.lane(bx, y, hw, hh);
    box.position.set(bx, y);
    box.scale.set(fit);
    this.popups.addChild(box);
    this.words.push({ tag, box, letters, life, max: life, y0: y, slam, fit, hw, hh, veil: 1 });
  }

  /**
   * A word for the lip: shown at once if the lip is free (or its line has been up long enough to read), else
   * queued (two at most: the oldest waiting one gives way), so "SUGAR RUSH!" and "3 in a row pops!" both get read.
   */
  private bandWord(word: string, colors: number[], life: number, slam: number): void {
    const cur = this.words.find((w) => w.band && w.life > 0.15);
    if (cur && cur.max - cur.life < BAND_READ_S) {
      this.bandQueue.push({ word, colors, life, slam });
      if (this.bandQueue.length > 2) this.bandQueue.shift();
      return;
    }
    this.showBand({ word, colors, life, slam });
  }

  private showBand(line: BandLine): void {
    const b = this.band;
    if (!b) return;
    for (const w of this.words) if (w.band) w.life = Math.min(w.life, 0.12);
    const fs = Math.max(13, Math.min(22, b.h * 0.95));
    const box = new Container();
    const letters: Text[] = [];
    let cx = 0;
    [...line.word].forEach((ch, i) => {
      const t = new Text({
        text: ch,
        style: {
          fontFamily: DISPLAY_FONT,
          fontWeight: '900',
          fontSize: fs,
          fill: line.colors[i % line.colors.length],
          stroke: { color: 0x0b1020, width: Math.max(3, fs * 0.2), join: 'round' },
        },
      });
      t.anchor.set(0, 0.5);
      t.x = cx;
      cx += t.width - fs * 0.06;
      t.scale.set(0);
      letters.push(t);
      box.addChild(t);
    });
    for (const l of letters) l.x -= cx / 2;
    const room = b.x1 - b.x0 - 8;
    const fit = Math.min(1, room / cx);
    box.position.set((b.x0 + b.x1) / 2, b.y);
    box.scale.set(fit);
    this.popups.addChild(box);
    const life = Math.max(1.1, line.life);
    this.words.push({ tag: 'band', box, letters, life, max: life, y0: b.y, slam: Math.min(0.35, line.slam), fit, hw: (cx * fit) / 2, hh: fs * 0.6 * fit, veil: 1, band: true, w0: cx });
  }

  private drawGhost(o: Graphics, gh: Ghost, dt: number, cell: number): void {
    gh.life -= dt;
    const age = gh.max - gh.life;
    const r = cell * 0.3;
    let a = Math.min(1, age / 0.15) * Math.min(1, gh.life / 0.5) * 0.8;
    // where it is: drifting up with a lazy sway (ghosts that hold hands sway in step)
    let gx = gh.x + Math.sin(age * 4 + gh.seed) * cell * 0.22;
    let gy = gh.y - age * cell * 1.5 - Math.min(1, age / 0.2) * cell * 0.3;
    if (gh.group) {
      // join the line: slide over to its place, then everyone floats up together, bobbing in turn like a conga
      const j = 1 - (1 - Math.min(1, age / 0.45)) ** 3;
      const x0 = gh.x + (gh.lineX - gh.x) * j;
      const y0 = gh.y + (gh.lineY - gh.y) * j;
      gx = x0 + Math.sin(age * 4 + gh.seed) * cell * 0.22;
      gy = y0 - age * cell * 1.3 - Math.min(1, age / 0.2) * cell * 0.3 - Math.abs(Math.sin(age * 7 + gh.slot * 1.4)) * cell * 0.18 * j;
    }
    let sx = 1;
    let sy = 1;
    let tilt = 0;
    let wave = Math.sin(age * 16) * 0.6;
    let armUp = true;
    let eyes: 'happy' | 'dizzy' | 'shut' = 'happy';
    let hat = gh.style === 'hat';
    let hatLift = 0;
    if (gh.style === 'bonk') {
      // zooms up, bonks its head on the jar lid, sees stars, rubs its head and drifts off sideways
      // it speeds up as it goes: rise = v·t + a·t² (cells), so it reaches the lid from anywhere in about 1.3 s
      const top = r * 1.2;
      const v = cell * 2;
      const acc = cell * 7;
      const rise = gh.y - (v * age + acc * age * age);
      if (rise > top) gy = rise;
      else {
        const hitAt = (-v + Math.sqrt(v * v + 4 * acc * (gh.y - top))) / (2 * acc);
        const since = age - hitAt;
        gy = top + Math.min(since, 0.25) * cell * 0.6;
        gx = gh.x + Math.sin(hitAt * 4 + gh.seed) * cell * 0.22 + Math.max(0, since - 0.7) * cell * 1.2 * (gh.seed > 3 ? 1 : -1);
        const sq = Math.exp(-since * 9) * Math.cos(since * 30);
        sy = 1 - 0.3 * sq;
        sx = 1 + 0.25 * sq;
        eyes = since < 0.7 ? 'dizzy' : 'shut';
        wave = -2.2 + Math.sin(since * 22) * 0.35; // rubbing its head
        for (let k = 0; k < 3 && since < 1; k++) {
          const ang = since * 7 + (k * Math.PI * 2) / 3;
          star(o, gx + Math.cos(ang) * r * 1.1, gy - r * 1.05 + Math.sin(ang) * r * 0.35, r * 0.28, 0xffe066, a * (1 - since));
        }
      }
    } else if (gh.style === 'hat') {
      // a dapper little top hat, lifted politely on the way up
      const tip = age > 0.45 && age < 1.05 ? Math.sin(((age - 0.45) / 0.6) * Math.PI) : 0;
      hatLift = tip;
      armUp = tip > 0;
      wave = -1.9 + tip * 0.3;
    } else if (gh.style === 'finale') {
      // up a little, a loop-de-loop, then it turns back to face the jar, waves and blows a kiss, then floats away
      // bigger than the others, and it floats up to the middle of the jar to take its bow
      sx = sy = 1.6;
      const up = Math.min(1, age / 0.45);
      const base = gh.y - (1 - (1 - up) * (1 - up)) * Math.min(cell * 4, Math.max(0, gh.y - cell * 5));
      if (age < 0.45) gy = base;
      else if (age < 1.25) {
        const th = ((age - 0.45) / 0.8) * Math.PI * 2;
        const R = cell * 1.1;
        gx = gh.x + Math.sin(th) * R;
        gy = base - (1 - Math.cos(th)) * R;
        tilt = th;
      } else if (age < 2.1) {
        gx = gh.x + Math.sin((age - 1.25) * 3) * cell * 0.08;
        gy = base - Math.sin(Math.min(1, (age - 1.25) / 0.3) * Math.PI * 0.5) * cell * 0.2;
        wave = age < 1.7 ? Math.sin(age * 18) * 0.9 : -2.6; // a big wave, then a hand to its lips
        if (age >= 1.7 && age - dt < 1.7) for (let k = 0; k < 4; k++) this.heart(gx + r, gy, (k - 1.5) * cell * 0.8, cell * (0.3 + k * 0.15), r * 0.9);
        eyes = age >= 1.7 && age < 1.95 ? 'shut' : 'happy';
      } else {
        gx = gh.x + Math.sin((age - 1.25) * 3) * cell * 0.08;
        gy = base - cell * 0.2 - (age - 2.1) * cell * 2.4;
      }
      a = Math.min(1, age / 0.15) * Math.min(1, gh.life / 0.5) * 0.9;
    }
    gh.gx = gx;
    gh.gy = gy;
    const body = lighten(gh.color, 0.55);
    o.setTransform(Math.cos(tilt) * sx, Math.sin(tilt) * sx, -Math.sin(tilt) * sy, Math.cos(tilt) * sy, gx, gy);
    // head and body with a wavy hem
    o.circle(0, 0, r).fill({ color: body, alpha: a });
    o.rect(-r, 0, r * 2, r * 0.9).fill({ color: body, alpha: a });
    for (let k = 0; k < 3; k++) o.circle(-r + r / 3 + (k * 2 * r) / 3, r * 0.9 + Math.sin(age * 12 + k * 2) * r * 0.08, r / 3).fill({ color: body, alpha: a });
    // waving arm (or the one doing the hat-tip, the head-rub or the kiss)
    if (armUp) {
      const ax = r * 0.95;
      const ay = r * 0.15;
      o.moveTo(ax, ay).lineTo(ax + Math.cos(-1.2 + wave) * r * 0.75, ay + Math.sin(-1.2 + wave) * r * 0.75).stroke({ width: r * 0.32, color: body, alpha: a, cap: 'round' });
    }
    // face
    if (eyes === 'dizzy') {
      for (const ex of [-0.35, 0.35]) {
        const cx = ex * r;
        const cy = -r * 0.1;
        const e = r * 0.12;
        o.moveTo(cx - e, cy - e).lineTo(cx + e, cy + e).moveTo(cx + e, cy - e).lineTo(cx - e, cy + e).stroke({ width: r * 0.08, color: 0x0b1020, alpha: a, cap: 'round' });
      }
      o.circle(0, r * 0.28, r * 0.1).fill({ color: 0x0b1020, alpha: a });
    } else {
      if (eyes === 'shut')
        for (const ex of [-0.35, 0.35]) o.moveTo(ex * r - r * 0.12, -r * 0.08).quadraticCurveTo(ex * r, -r * 0.18, ex * r + r * 0.12, -r * 0.08).stroke({ width: r * 0.08, color: 0x0b1020, alpha: a, cap: 'round' });
      else {
        o.circle(-r * 0.35, -r * 0.1, r * 0.11).fill({ color: 0x0b1020, alpha: a });
        o.circle(r * 0.35, -r * 0.1, r * 0.11).fill({ color: 0x0b1020, alpha: a });
      }
      o.moveTo(Math.cos(0.2) * r * 0.22, r * 0.12 + Math.sin(0.2) * r * 0.22);
      o.arc(0, r * 0.12, r * 0.22, 0.2, Math.PI - 0.2).stroke({ width: r * 0.09, color: 0x0b1020, alpha: a });
    }
    if (gh.style === 'halo') {
      const shim = 0.75 + 0.25 * Math.sin(age * 9);
      o.ellipse(0, -r * 1.35, r * 0.62, r * 0.2).stroke({ width: r * 0.16, color: 0xffd84a, alpha: a * shim });
    }
    if (hat) {
      // brim and crown, raised and tilted for the tip
      const hy = -r * 0.85 - hatLift * r * 0.55;
      const ht = -hatLift * 0.35;
      o.setTransform(Math.cos(tilt + ht) * sx, Math.sin(tilt + ht) * sx, -Math.sin(tilt + ht) * sy, Math.cos(tilt + ht) * sy, gx + Math.cos(tilt) * r * 0.1 * hatLift, gy + hy);
      o.roundRect(-r * 0.7, -r * 0.08, r * 1.4, r * 0.16, r * 0.08).fill({ color: 0x1a1030, alpha: a });
      o.rect(-r * 0.45, -r * 0.75, r * 0.9, r * 0.7).fill({ color: 0x1a1030, alpha: a });
      o.rect(-r * 0.45, -r * 0.24, r * 0.9, r * 0.13).fill({ color: 0xff2a55, alpha: a });
    }
    o.resetTransform();
  }

  clear(): void {
    this.droplets = [];
    this.bandQueue = [];
    this.stains = [];
    this.trails = [];
    this.rings = [];
    this.confetti = [];
    this.ghosts = [];
    this.hearts = [];
    this.flashLife = 0;
    for (const p of this.texts) p.text.destroy();
    this.texts = [];
    for (const w of this.words) w.box.destroy({ children: true });
    this.words = [];
    for (const sp of this.scores) sp.box.destroy({ children: true });
    this.scores = [];
    this.sparkles = [];
  }

  /** Points still on their way to the score (the top bar holds them back until they land). */
  inFlight(): number {
    let n = 0;
    for (const sp of this.scores) if (!sp.floatOnly && !sp.done) n += sp.value;
    return n;
  }

  /** Little twinkles: a sparkle trail, a burst around a big number. */
  sparkle(x: number, y: number, color: number, n = 1, speed = 1): void {
    const c = this.cell;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(0.4, 2.2) * c * speed;
      const max = rand(0.35, 0.7);
      this.sparkles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life: max, max, r: rand(0.06, 0.13) * c });
    }
    if (this.sparkles.length > 160) this.sparkles.splice(0, this.sparkles.length - 160);
  }

  /** A pop's points: see ScorePop. x, y in jar pixels (like popup). */
  scorePop(value: number, x: number, y: number, rush: boolean): void {
    const c = this.cell;
    const tier = scoreTier(value);
    const size = c * [0.5, 0.64, 0.82, 1.0][tier] * T.popupSize;
    const box = new Container();
    const num = new Text({
      text: '+0',
      style: {
        fontFamily: DISPLAY_FONT,
        fontWeight: '900',
        fontSize: size,
        fill: rush && tier < 3 ? 0xff9fe0 : TIER_FILL[tier],
        stroke: { color: rush ? 0x6a0f4a : TIER_STROKE[tier], width: Math.max(3, size * (tier >= 2 ? 0.2 : 0.16)), join: 'round' },
      },
    });
    num.anchor.set(0.5);
    box.addChild(num);
    if (rush) {
      const badge = new Text({
        text: '×2',
        style: { fontFamily: DISPLAY_FONT, fontWeight: '900', fontSize: size * 0.5, fill: 0xffffff, stroke: { color: 0xff2a9a, width: Math.max(3, size * 0.14), join: 'round' } },
      });
      badge.anchor.set(0, 0.5);
      badge.rotation = -0.2;
      box.addChild(badge);
    }
    // keep the full number inside the jar
    const W = this.w * this.xScale;
    x *= this.xScale;
    const half = size * (String(value).length * 0.32 + 0.6) + (rush ? size * 0.5 : 0);
    box.position.set(W > half * 2 ? Math.min(Math.max(x, half), W - half) : W / 2, y);
    this.popups.addChild(box);
    const count = [0.12, 0.3, 0.45, 0.6][tier];
    const hold = [0.3, 0.35, 0.45, 0.55][tier];
    this.scores.push({ box, num, value, shown: -1, shownAt: -1, tier, rush, x: box.x, y, age: 0, count, hold, fly: 0.42, fx: 0, fy: 0, tx: 0, ty: 0, flying: false, floatOnly: !this.scoreTarget?.(), lastTick: -1, done: false });
    if (this.scores.length > 10) {
      // a runaway chain: the oldest ones land at once
      const old = this.scores.shift()!;
      if (!old.done && !old.floatOnly) this.onScoreArrive?.(old.value, old.tier);
      old.box.destroy({ children: true });
    }
    if (tier >= 2) this.sparkle(box.x, y, tier === 3 ? 0xffffff : 0xffd34d, tier === 3 ? 14 : 8, 1.4);
  }

  private updateScores(dt: number, cell: number): void {
    for (const sp of this.scores) {
      sp.age += dt;
      const a = sp.age;
      const ck = Math.min(1, a / sp.count);
      // count up (ease out: fast, then settling on the number)
      const v = Math.round(sp.value * (1 - (1 - ck) ** 3));
      // 3.8+: a new number means drawing and uploading the text again, and a chain has up to ten of these counting
      // at once: the biggest cost of a burst on a phone. Step the count at most SCORE_COUNT_HZ times a second
      // (the eye reads a blur of digits either way), always landing on the exact value.
      if (v !== sp.shown && (ck >= 1 || a - sp.shownAt >= 1 / SCORE_COUNT_HZ)) {
        sp.shown = v;
        sp.shownAt = a;
        sp.num.text = `+${v.toLocaleString('en-US')}`;
        const badge = sp.box.children[1] as Text | undefined;
        if (badge) badge.x = sp.num.width / 2 + 2;
      }
      if (sp.tier >= 2 && ck < 1) {
        const step = Math.floor(a / 0.07);
        if (step !== sp.lastTick) {
          sp.lastTick = step;
          this.onScoreTick?.(sp.tier, ck);
        }
      }
      if (sp.tier === 3) sp.num.style.fill = RAINBOW[Math.floor(a * 14) % RAINBOW.length];
      // pop in: small numbers pop, good ones bounce, great and huge slam in from big and wobble
      let sc: number;
      if (sp.tier >= 2) {
        const st = Math.min(1, a / 0.24);
        sc = 1 + (sp.tier === 3 ? 1.1 : 0.7) * (1 - easeOutBack(st));
        const wob = st < 1 ? 0 : Math.sin((a - 0.24) * 20) * Math.exp(-(a - 0.24) * 5) * 0.1;
        sp.box.scale.set(sc * (1 + wob), sc * (1 - wob));
      } else {
        sc = a < 0.14 ? 0.4 + (a / 0.14) * (sp.tier ? 0.85 : 0.7) : (sp.tier ? 1.25 : 1.1) - Math.min(sp.tier ? 0.25 : 0.1, (a - 0.14) * 1.6);
        sp.box.scale.set(sc);
      }
      const settle = sp.count + sp.hold;
      if (sp.floatOnly) {
        sp.box.y = sp.y - a * cell * 1.2;
        sp.box.alpha = Math.min(1, (settle + 0.3 - a) / 0.3);
        if (a > settle + 0.3) sp.done = true;
        continue;
      }
      if (a < settle) {
        sp.box.y = sp.y - Math.min(a, 0.3) * cell * 1.2;
        if (sp.tier === 3 && Math.random() < dt * 20) this.sparkle(sp.box.x + rand(-1, 1) * cell, sp.box.y + rand(-0.5, 0.5) * cell, RAINBOW[Math.floor(rand(0, 6))], 1, 0.6);
        continue;
      }
      if (!sp.flying) {
        sp.flying = true;
        sp.fx = sp.box.x;
        sp.fy = sp.box.y;
        const t = this.scoreTarget?.();
        const loc = t ? this.popups.toLocal(new Point(t.x, t.y)) : new Point(sp.fx, -cell);
        sp.tx = loc.x;
        sp.ty = loc.y;
      }
      // fly: a curve up and over into the score, shrinking, with a sparkle trail
      const k = Math.min(1, (a - settle) / sp.fly);
      const e = k * k * (3 - 2 * k);
      const cx = (sp.fx + sp.tx) / 2 + (sp.fx < sp.tx ? -1 : 1) * cell * 1.2;
      const cy = Math.min(sp.fy, sp.ty) - cell * 1.5;
      const u = 1 - e;
      sp.box.x = u * u * sp.fx + 2 * u * e * cx + e * e * sp.tx;
      sp.box.y = u * u * sp.fy + 2 * u * e * cy + e * e * sp.ty;
      sp.box.scale.set(1 - e * 0.6);
      sp.box.alpha = 1 - Math.max(0, (k - 0.85) / 0.15) * 0.6;
      if (Math.random() < dt * (18 + sp.tier * 10)) this.sparkle(sp.box.x, sp.box.y, sp.rush ? 0xff9fe0 : sp.tier === 3 ? RAINBOW[Math.floor(rand(0, 6))] : 0xffd34d, 1, 0.5);
      if (k >= 1) {
        sp.done = true;
        this.onScoreArrive?.(sp.value, sp.tier);
      }
    }
    // 3.8+: only rebuild the lists when something finished (they were copied twice every frame)
    if (this.scores.some((q) => q.done)) {
      for (const sp of this.scores) if (sp.done) sp.box.destroy({ children: true });
      this.scores = this.scores.filter((q) => !q.done);
    }
  }

  update(dt: number, cell: number, intensity: number): void {
    this.time += dt;
    const g = cell * 22; // gravity px/s²

    // under: stains + bubbles
    const u = this.under.clear();
    for (const s of this.stains) {
      s.life -= dt;
      const a = Math.max(0, s.life / s.max) * T.stainAlpha;
      for (const b of s.blobs) u.circle(b.x, b.y, b.r).fill({ color: s.color, alpha: a });
    }
    this.stains = this.stains.filter((s) => s.life > 0);
    this.syncBubbles();
    for (const b of this.bubbles) {
      b.y -= b.speed * dt * (1 + intensity * 1.5);
      b.wob += dt * 3;
      if (b.y < -b.r) {
        b.y = this.h + b.r;
        b.x = rand(0, this.w);
      }
      u.circle(b.x + Math.sin(b.wob) * cell * 0.12, b.y, b.r).stroke({ width: 1.2, color: 0xffffff, alpha: 0.12 });
    }

    // over: trails + droplets
    const o = this.over.clear();
    for (const tr of this.trails) {
      tr.life -= dt;
      const k = Math.max(0, tr.life / tr.max);
      o.rect(tr.x - (tr.w * k) / 2, tr.y0, tr.w * k, tr.y1 - tr.y0).fill({ color: tr.color, alpha: T.trailAlpha * k });
    }
    this.trails = this.trails.filter((t) => t.life > 0);
    for (const d of this.droplets) {
      d.life -= dt;
      d.vy += g * dt;
      d.vx *= 0.985;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const k = Math.max(0, d.life / d.max);
      o.circle(d.x, d.y, d.r * (0.4 + 0.6 * k)).fill({ color: d.color, alpha: k });
    }
    this.droplets = this.droplets.filter((d) => d.life > 0);
    for (const r of this.rings) {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life / r.max);
      const e = 1 - (1 - k) * (1 - k) * (1 - k);
      o.circle(r.x, r.y, r.r0 + (r.r1 - r.r0) * e).stroke({ width: r.width * (1 - k * 0.7), color: r.color, alpha: (1 - k) * 0.9 });
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const p of this.confetti) {
      p.life -= dt;
      p.vy += g * 0.45 * dt;
      p.vx *= 0.96;
      p.vy *= 0.97;
      p.x += (p.vx + Math.sin(p.rot * 0.7) * cell * 0.8) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const a = Math.min(1, (p.life / p.max) * 2.5);
      if (p.star) {
        const r = p.w * (0.8 + 0.2 * Math.sin(p.rot * 3));
        const pts: number[] = [];
        for (let i = 0; i < 8; i++) {
          const rr = i % 2 ? r * 0.4 : r;
          const an = p.rot + (i * Math.PI) / 4;
          pts.push(p.x + Math.cos(an) * rr, p.y + Math.sin(an) * rr);
        }
        o.poly(pts).fill({ color: p.color, alpha: a });
      } else {
        // a paper strip turning over: its visible width wobbles
        const flip = Math.abs(Math.cos(p.rot * 1.3));
        const cs = Math.cos(p.rot);
        const sn = Math.sin(p.rot);
        o.setTransform(cs, sn, -sn, cs, p.x, p.y);
        o.rect((-p.w / 2) * flip, -p.h / 2, p.w * flip, p.h).fill({ color: p.color, alpha: a });
        o.resetTransform();
      }
    }
    this.confetti = this.confetti.filter((p) => p.life > 0);
    for (const gh of this.ghosts) this.drawGhost(o, gh, dt, cell);
    // ghosts that popped together hold hands: a little arm reaching to the next one along
    const groups = new Map<number, Ghost[]>();
    for (const gh of this.ghosts) if (gh.group) groups.set(gh.group, [...(groups.get(gh.group) ?? []), gh]);
    for (const line of groups.values()) {
      line.sort((a, b) => a.gx - b.gx);
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1];
        const b = line[i];
        const r = cell * 0.3;
        if (Math.hypot(b.gx - a.gx, b.gy - a.gy) > cell * 3.2) continue;
        const al = Math.min(a.life, b.life, 0.5) * 1.6 * 0.8;
        const ax = a.gx + r * 0.9;
        const bx = b.gx - r * 0.9;
        const my = (a.gy + b.gy) / 2 + r * 0.25 + Math.sin(this.time * 8 + a.seed) * r * 0.15;
        o.moveTo(ax, a.gy + r * 0.2).quadraticCurveTo((ax + bx) / 2, my + r * 0.35, bx, b.gy + r * 0.2).stroke({ width: r * 0.28, color: lighten(a.color, 0.55), alpha: al, cap: 'round' });
      }
    }
    for (const h of this.hearts) {
      h.life -= dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.vy -= cell * 0.6 * dt;
      const age = h.max - h.life;
      const a = Math.min(1, age / 0.1) * Math.min(1, h.life / 0.4);
      const sz = h.size * (0.6 + Math.min(1, age / 0.25) * 0.4) * (1 + Math.sin(age * 14) * 0.06);
      drawHeart(o, h.x, h.y, sz, 0xff5c8a, a);
    }
    this.hearts = this.hearts.filter((h) => h.life > 0);
    this.ghosts = this.ghosts.filter((gh) => gh.life > 0);
    if (this.flashLife > 0) {
      this.flashLife -= dt;
      const k = Math.max(0, this.flashLife / this.flashMax);
      o.rect(0, 0, this.w, this.h).fill({ color: this.flashColor, alpha: this.flashPeak * k * k });
    }

    const sg = this.sparkG.clear();
    for (const p of this.sparkles) {
      p.life -= dt;
      p.vx *= 0.92;
      p.vy = p.vy * 0.92 + cell * 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const k = Math.max(0, p.life / p.max);
      star(sg, p.x, p.y, p.r * (0.5 + k * 0.7), p.color, k);
    }
    this.sparkles = this.sparkles.filter((p) => p.life > 0);
    this.updateScores(dt, cell);

    // popups: pop in, float up, fade
    for (const p of this.texts) {
      p.life -= dt;
      const age = p.max - p.life;
      const s = age < 0.12 ? 0.4 + (age / 0.12) * 0.8 : 1.2 - Math.min(0.2, (age - 0.12) * 1.2);
      p.text.scale.set(s);
      p.text.y = p.y0 - age * cell * 1.4;
      p.veil = this.veilFor(p.veil, p.text.x, p.text.y, (p.text.width / 2) * s, (p.text.height / 2) * s * 0.8, dt);
      p.text.alpha = Math.min(1, p.life / 0.3) * p.veil;
    }
    for (const w of this.words) {
      w.life -= dt;
      const age = w.max - w.life;
      w.letters.forEach((l, i) => {
        const a = age - i * 0.035;
        const pop = w.slam > 0 ? 1 : a <= 0 ? 0 : a < 0.18 ? easeOutBack(a / 0.18) : 1;
        l.scale.set(pop);
        l.y = Math.sin(age * 9 - i * 0.7) * cell * (w.band ? 0.03 : 0.1);
        l.rotation = Math.sin(age * 7 - i) * (w.band ? 0.04 : 0.08);
      });
      if (!w.band) w.box.y = w.y0 - age * cell * 0.8;
      else if (this.band && w.w0) {
        // the room on the lip can change under it (the Rush labels appear): stay centred in what's free, refitted
        const b = this.band;
        w.box.x = (b.x0 + b.x1) / 2;
        w.fit = Math.min(1, (b.x1 - b.x0 - 8) / w.w0);
        if (w.slam <= 0) w.box.scale.set(w.fit);
      }
      if (w.slam > 0) {
        // slam in big, squash flat, wobble back to size
        const st = Math.min(1, age / 0.28);
        const sc = 1 + w.slam * (1 - easeOutBack(st));
        const wob = st < 1 ? 0 : Math.sin((age - 0.28) * 18) * Math.exp(-(age - 0.28) * 6) * 0.08;
        w.box.scale.set(w.fit * sc * (1 + wob), w.fit * sc * (1 - wob));
      }
      const sc = Math.max(1, w.box.scale.x / w.fit);
      if (!w.band) w.veil = this.veilFor(w.veil, w.box.x, w.box.y, w.hw * sc, w.hh * sc, dt);
      w.box.alpha = Math.min(1, w.life / 0.3) * w.veil;
    }
    // the next queued line on the lip, once the one up there has been read
    if (this.bandQueue.length && this.band) {
      const cur = this.words.find((w) => w.band && w.life > 0.15);
      if (!cur || cur.max - cur.life >= BAND_READ_S) this.showBand(this.bandQueue.shift()!);
    } else if (!this.band) this.bandQueue.length = 0;
    if (this.words.some((q) => q.life <= 0)) {
      for (const w of this.words) if (w.life <= 0) w.box.destroy({ children: true });
      this.words = this.words.filter((w) => w.life > 0);
    }
    if (this.texts.some((q) => q.life <= 0)) {
      for (const p of this.texts) if (p.life <= 0) p.text.destroy();
      this.texts = this.texts.filter((p) => p.life > 0);
    }
  }
}
