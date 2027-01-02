import { Container, Graphics, Text } from 'pixi.js';
import type { CandySize, Color, Game } from '@jelly/core';
import { INK, OUTLINE, PALETTE, drawJelly, mix, pip } from './jelly';
import { DISPLAY_FONT, candyCard } from './theme';

/** How a candy feels right now. `gulp` opens its mouth wide (0–1, while it grows and gobbles). */
export interface CandyFace {
  t: number;
  seed?: number;
  gulp?: number;
  happy?: boolean;
  worried?: boolean;
  /** About to be popped: wide eyes, a round mouth and a bead of sweat, like a Jelly in the same spot. */
  scared?: boolean;
  alpha?: number;
}

/**
 * The Candy Kitchen's candies, centred on (x, y) and `s` px across: a sugared Gumdrop dome, a wrapped Bonbon
 * and a layered Jawbreaker. The same ink edge, flavors and shape marks as the rest of the jar, each with a face.
 */
export function drawCandy(g: Graphics, size: CandySize, color: Color, x: number, y: number, s: number, f: CandyFace): void {
  const a = f.alpha ?? 1;
  const base = PALETTE[color];
  const dark = mix(base, INK, 0.28);
  const pale = mix(base, 0xffffff, 0.45);
  const o = Math.max(1.5, Math.min(4, s * 0.035));
  const r = s / 2;
  const fill = (c: number, k = 1) => ({ color: c, alpha: k * a });
  const ink = { width: o, color: OUTLINE, alpha: a, join: 'round' as const };
  if (size === 1) {
    // a dome with a flat foot, rolled in sugar
    const w = r * 0.86;
    const top = y - r * 0.82;
    const foot = y + r * 0.78;
    g.moveTo(x - w, foot).bezierCurveTo(x - w * 1.02, top + r * 0.1, x - w * 0.6, top, x, top).bezierCurveTo(x + w * 0.6, top, x + w * 1.02, top + r * 0.1, x + w, foot).quadraticCurveTo(x, foot + r * 0.16, x - w, foot).closePath().fill(fill(mix(base, 0xffffff, 0.14))).stroke(ink); // close to its pills' color: it still matches with them
    for (let i = 0; i < 11; i++) {
      const u = (i * 0.618) % 1;
      const v = (i * 0.381 + 0.1) % 1;
      const hw = w * (0.35 + v * 0.5);
      g.circle(x + (u * 2 - 1) * hw, top + r * 0.25 + v * r * 1.2, s * 0.03).fill(fill(0xffffff, i % 3 ? 0.9 : 0.5));
    }
    g.ellipse(x, foot - r * 0.1, w * 0.8, r * 0.14).fill(fill(dark, 0.3));
  } else if (size === 2) {
    // a round sweet in a twisted wrapper, with a swirl
    const b = r * 0.7;
    for (const d of [-1, 1]) {
      g.moveTo(x + d * b * 0.8, y).lineTo(x + d * r * 0.97, y - r * 0.46).quadraticCurveTo(x + d * r * 0.82, y, x + d * r * 0.97, y + r * 0.46).closePath().fill(fill(pale)).stroke(ink);
      g.moveTo(x + d * b, y).lineTo(x + d * r * 0.86, y - r * 0.14).moveTo(x + d * b, y).lineTo(x + d * r * 0.86, y + r * 0.14).stroke({ width: o * 0.6, color: dark, alpha: 0.6 * a });
    }
    g.circle(x, y, b).fill(fill(base)).stroke({ ...ink, width: o * 1.2 });
    for (let i = 0; i < 6; i++) {
      const q = (i * Math.PI) / 3 + 0.35;
      g.moveTo(x, y).quadraticCurveTo(x + Math.cos(q + 0.5) * b * 0.6, y + Math.sin(q + 0.5) * b * 0.6, x + Math.cos(q) * b * 0.93, y + Math.sin(q) * b * 0.93);
    }
    g.stroke({ width: b * 0.17, color: 0xffffff, alpha: 0.42 * a, cap: 'round' });
    g.circle(x, y + b * 0.12, b * 0.6).fill(fill(base));
  } else {
    // a big layered ball, its rings showing at the edge
    const b = r * 0.93;
    g.circle(x, y, b).fill(fill(base)).stroke({ ...ink, width: o * 1.3 });
    g.circle(x, y, b * 0.87).fill(fill(0xffffff, 0.92));
    g.circle(x, y, b * 0.78).fill(fill(PALETTE[((color + 1) % 3) as Color], 0.85));
    g.circle(x, y, b * 0.7).fill(fill(0xffffff, 0.92));
    g.circle(x, y, b * 0.63).fill(fill(base));
    for (let i = 0; i < 9; i++) {
      const q = (i * Math.PI * 2) / 9 + 0.2;
      g.circle(x + Math.cos(q) * b * 0.935, y + Math.sin(q) * b * 0.935, b * 0.035).fill(fill(0xffffff, 0.9));
    }
  }
  // the shine, and the flavor's own shape on its brow (so it reads without color)
  const k = size === 1 ? 1 : size === 2 ? 0.72 : 0.68;
  g.ellipse(x - r * 0.36 * k, y - r * 0.5 * k, r * 0.2 * k, r * 0.1 * k).fill(fill(0xffffff, 0.75));
  pip(g, color, x + (size === 1 ? 0 : r * 0.02), y - r * 0.42 * k, r * 0.15 * k, INK, 0.45 * a);
  // the face
  const blink = Math.sin(f.t * 1.3 + (f.seed ?? 0) * 2.1) > 0.985;
  const gulp = f.gulp ?? 0;
  const ey = y + r * 0.02 * k;
  const ex = r * 0.3 * k;
  const er = r * (0.13 + gulp * 0.03) * k;
  if (f.scared) {
    for (const d of [-1, 1]) {
      g.circle(x + d * r * 0.33, ey - r * 0.05, r * 0.27).fill(fill(0xffffff)).stroke({ width: Math.max(1.2, r * 0.07), color: INK, alpha: a });
      g.circle(x + d * r * 0.3, ey - r * 0.12, r * 0.11).fill(fill(INK));
    }
    g.ellipse(x, y + r * 0.47, r * 0.13, r * 0.17).fill(fill(INK));
    const drip = (f.t * 1.1) % 1;
    g.circle(x + r * 0.78, y - r * 0.5 + drip * r * 0.5, r * 0.13).fill(fill(0xbfe9ff, 1 - drip * 0.6)).stroke({ width: 1, color: INK, alpha: 0.5 * a });
    return;
  }
  for (const d of [-1, 1]) {
    if (f.happy || blink) g.moveTo(x + d * ex - er, ey + er * 0.4).arc(x + d * ex, ey + er * 0.4, er, Math.PI, 0).stroke({ width: Math.max(1.2, er * 0.5), color: INK, alpha: a, cap: 'round' });
    else {
      g.circle(x + d * ex, ey, er).fill(fill(INK));
      g.circle(x + d * ex - er * 0.3, ey - er * 0.35, er * 0.36).fill(fill(0xffffff));
    }
  }
  const my = y + r * 0.3 * k;
  if (gulp > 0.05) {
    g.ellipse(x, my + r * 0.08 * gulp, r * (0.14 + 0.2 * gulp) * k, r * (0.08 + 0.26 * gulp) * k).fill(fill(INK));
    g.ellipse(x, my + r * 0.2 * gulp, r * 0.15 * gulp * k, r * 0.1 * gulp * k).fill(fill(0xff6b86));
  } else if (f.worried) g.ellipse(x, my, r * 0.09 * k, r * 0.07 * k).fill(fill(INK));
  else g.moveTo(x - r * 0.15 * k, my - r * 0.04 * k).quadraticCurveTo(x, my + r * 0.13 * k, x + r * 0.15 * k, my - r * 0.04 * k).stroke({ width: Math.max(1.2, r * 0.07 * k), color: INK, alpha: a, cap: 'round' });
}

/** The Grand Pop's mark: a spinning burst. */
export function drawGrand(g: Graphics, x: number, y: number, r: number, t: number, alpha = 1): void {
  g.star(x, y, 9, r, r * 0.62, t * 0.4).fill({ color: 0xffbe00, alpha }).stroke({ width: Math.max(1, r * 0.14), color: OUTLINE, alpha, join: 'round' });
  g.star(x, y, 9, r * 0.5, r * 0.3, -t * 0.4).fill({ color: 0xffffff, alpha });
}

/**
 * What grows into what, always on screen (like the ring of fruit in watermelon games): 4 pills, Gumdrop, Bonbon,
 * Jawbreaker, pop. A candy glows while the jar holds a pair of it, and hops when that pair merges. On a phone it's the
 * label on the jar's lid, so it takes no room from the jar; in landscape it runs down the side.
 */
export class MergeLadder extends Container {
  private g = new Graphics();
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private hopAt = [-9, -9, -9, -9];

  constructor() {
    super();
    this.addChild(this.g);
  }

  /** On its side (landscape) it fills the box; lying down, it's as long as it needs to be, around the box's middle. */
  layout(x: number, y: number, w: number, h: number): void {
    this.box = { x, y, w, h };
  }

  /** Step 0-3 just happened: a match, a Gumdrop pair, a Bonbon pair, a Jawbreaker pair. */
  hop(step: number, t: number): void {
    this.hopAt[step] = t;
  }

  update(counts: readonly number[], t: number): void {
    const g = this.g.clear();
    const { x, y, w, h } = this.box;
    if (!w || !h) return;
    const row = w > h;
    const long = [0.78, 0.8, 1.02, 0.9, 0.86];
    const gap = 0.4;
    const total = long.reduce((a, b) => a + b, 0) + gap * 4;
    const u = Math.min((row ? h : w) * 0.84, (row ? w : h * 0.95) / (total + 0.6));
    const mid = row ? y + h / 2 : x + w / 2;
    const ink = Math.max(2, u * 0.08);
    if (row) {
      const lw = (total + 0.6) * u;
      g.roundRect(x + w / 2 - lw / 2, y, lw, h, h * 0.32).fill({ color: 0xfff3dc }).stroke({ width: ink, color: OUTLINE });
    } else g.roundRect(x, y, w, h, 12).fill({ color: 0xfff3dc }).stroke({ width: ink, color: OUTLINE });
    let at = (row ? x + w / 2 : y + h / 2) - (total * u) / 2;
    long.forEach((k, i) => {
      const along = at + (k * u) / 2;
      const since = t - (this.hopAt[i] ?? -9);
      const hop = since < 0.6 ? Math.sin((since / 0.6) * Math.PI) : 0;
      const cx = row ? along : mid;
      const cy = (row ? mid : along) - hop * u * 0.2;
      if (i === 0) {
        const s = u * 0.36;
        for (let n = 0; n < 4; n++) {
          const px = cx + ((n % 2) - 0.5) * s * 1.1;
          const py = cy + (n < 2 ? -0.5 : 0.5) * s * 1.1;
          g.circle(px, py, s / 2).fill({ color: PALETTE[0] }).stroke({ width: Math.max(1, u * 0.05), color: OUTLINE });
        }
      } else if (i < 4) {
        if (counts[i - 1] >= 2) g.circle(cx, cy, u * (0.52 + 0.04 * Math.sin(t * 6))).fill({ color: 0xffbe00, alpha: 0.75 });
        drawCandy(g, i as CandySize, ([0, 1, 2] as const)[i - 1], cx, cy, u * [0.74, 1, 0.92][i - 1] * (1 + hop * 0.25), { t, seed: i, happy: hop > 0 });
      } else {
        const r = u * 0.43 * (1 + hop * 0.3 + 0.05 * Math.sin(t * 3));
        drawGrand(g, cx, cy, r, t);
      }
      at += (k + gap) * u;
      if (i < 4) {
        const a = at - (gap * u) / 2;
        const s = u * 0.13;
        if (row) g.poly([a - s * 0.7, mid - s, a + s, mid, a - s * 0.7, mid + s]);
        else g.poly([mid - s, a - s * 0.7, mid, a + s, mid + s, a - s * 0.7]);
        g.fill({ color: OUTLINE });
      }
    });
  }
}

/** How much of the card the Jellies left take; the orders share the rest. */
const HEAD = 0.36;

/** The Jellies left, and the stage's bonus orders, in the Jelly counts' card: each candy wanted, how many are still to come, and a tick when it's done. */
export class OrdersView extends Container {
  private g = new Graphics();
  private labels: Text[] = [0, 1, 2, 3].map(() => {
    const t = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 14, fill: 0xffffff, stroke: { color: INK, width: 3, join: 'round' } } });
    t.anchor.set(0.5);
    return t;
  });
  private box = { x: 0, y: 0, w: 0, h: 0, pad: 0, row: true };
  private bumpAt = [-9, -9, -9];

  constructor() {
    super();
    this.addChild(this.g, ...this.labels);
  }

  layout(x: number, y: number, w: number, h: number, pad: number, row: boolean): void {
    this.box = { x, y, w, h, pad, row };
  }

  filled(i: number, t: number): void {
    this.bumpAt[i] = t;
  }

  /** The middle of order `i`'s slot, where a finished candy flies to. The Jellies left have the first slot, `i` -1. */
  spot(i: number, n: number): { x: number; y: number } {
    const { x, y, w, h, pad, row } = this.box;
    const at = i < 0 ? HEAD / 2 : HEAD + ((1 - HEAD) * (i + 0.5)) / n;
    return row ? { x: x + w * at, y: y + (h - pad) / 2 } : { x: x + w / 2, y: y + h * at };
  }

  update(game: Game, t: number): void {
    const g = this.g.clear();
    const { x, y, w, h, pad, row } = this.box;
    candyCard(g, x, y, w, h);
    const n = game.orders.length;
    const rest = 1 - HEAD;
    const cell = row ? Math.min(((w * rest) / n) * 0.95, (h - pad) * 0.72) : Math.min(w * 0.7, ((h * rest) / n) * 0.8);
    // the goal: every Jelly, with how many are left
    const head = this.spot(-1, n);
    const js = row ? Math.min(w * HEAD * 0.62, (h - pad) * 0.66) : Math.min(w * 0.62, h * HEAD * 0.66);
    const jx = head.x - js / 2;
    const jy = head.y - js * (row ? 0.68 : 0.62);
    g.translateTransform(jx, jy);
    drawJelly(g, (Math.floor(t / 1.6) % 3) as Color, js, t, 0, 'calm', 3);
    g.resetTransform();
    const count = this.labels[3];
    count.visible = true;
    count.style.fontSize = Math.max(13, js * 0.56);
    count.text = String(game.jellies);
    count.position.set(head.x, jy + js * 1.06);
    // and, past a line, the orders: a bonus
    if (row) g.moveTo(x + w * HEAD, y + (h - pad) * 0.2).lineTo(x + w * HEAD, y + (h - pad) * 0.8);
    else g.moveTo(x + w * 0.2, y + h * HEAD).lineTo(x + w * 0.8, y + h * HEAD);
    g.stroke({ width: 2, color: 0xffffff, alpha: 0.25, cap: 'round' });
    this.labels.slice(0, 3).forEach((l, i) => {
      const o = game.orders[i];
      l.visible = !!o;
      if (!o) return;
      const { x: cx, y: cy } = this.spot(i, n);
      const done = o.done >= o.need;
      const since = t - this.bumpAt[i];
      const b = since < 0.5 ? 1 + 0.4 * Math.exp(-since * 9) * Math.cos(since * 22) : 1;
      const s = cell * [0.58, 0.8, 0.96, 0.9][o.size - 1] * b;
      // "any color" goes round the three
      const color = o.color ?? ((Math.floor(t / 0.9) % 3) as Color);
      if (o.size === 4) drawGrand(g, cx, cy, s / 2, t, done ? 0.4 : 1);
      else drawCandy(g, o.size, color, cx, cy, s, { t, seed: i, happy: done, alpha: done ? 0.4 : 1 });
      const fs = Math.max(11, cell * 0.3);
      l.style.fontSize = fs;
      const left = o.need - o.done;
      l.text = done ? '' : left > 1 ? `×${left}` : '';
      l.position.set(cx + cell * 0.36, cy + cell * 0.32);
      if (done) {
        const k = cell * 0.3;
        g.circle(cx, cy, k).fill({ color: 0x2fd180 }).stroke({ width: 2, color: INK });
        g.moveTo(cx - k * 0.45, cy).lineTo(cx - k * 0.1, cy + k * 0.38).lineTo(cx + k * 0.5, cy - k * 0.36).stroke({ width: Math.max(2, k * 0.26), color: 0xffffff, cap: 'round', join: 'round' });
      }
    });
  }
}
