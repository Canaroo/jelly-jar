import { Container, Graphics, Text } from 'pixi.js';
import type { CandySize, Color, Game } from '@jelly/core';
import { INK, OUTLINE, PALETTE, mix, pip } from './jelly';
import { DISPLAY_FONT, candyCard } from './theme';

/** How a candy feels right now. `gulp` opens its mouth wide (0–1, while it grows and gobbles). */
export interface CandyFace {
  t: number;
  seed?: number;
  gulp?: number;
  happy?: boolean;
  worried?: boolean;
  alpha?: number;
}

/**
 * The Candy Kitchen's candies (trial), centred on (x, y) and `s` px across: a sugared Gumdrop dome, a wrapped Bonbon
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

/**
 * What merges into what, always on screen (like the ring of fruit in watermelon games): 4 pills make a Gumdrop, two of a
 * candy make the next, two Jawbreakers pop. A step glows while the jar holds a pair of it, and hops when one is made.
 * Under the jar on a phone; down the side in landscape.
 */
export class MergeLadder extends Container {
  private g = new Graphics();
  private box = { x: 0, y: 0, w: 0, h: 0 };
  private hopAt = [-9, -9, -9, -9];

  constructor() {
    super();
    this.addChild(this.g);
  }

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
    candyCard(g, x, y, w, h);
    const row = w > h;
    // the steps' widths in units of the strip's depth: 4 pills, three pairs growing in size, and the pop
    const wide = row ? [1, 1.35, 1.72, 1.9, 0.95] : [1, 1, 1.1, 1.25, 1];
    const gap = row ? 0.3 : 0.3;
    const total = wide.reduce((a, b) => a + b, 0) + gap * 4;
    const u = Math.min((row ? h : w * 0.62) * 0.86, ((row ? w : h) * 0.95) / total);
    let at = (row ? x + w / 2 : y + h / 2) - (total * u) / 2;
    const mid = row ? y + h / 2 : x + w / 2;
    wide.forEach((k, i) => {
      const c = at + (k * u) / 2;
      const cx = row ? c : mid;
      const since = t - (this.hopAt[i] ?? -9);
      const hop = since < 0.6 ? Math.sin((since / 0.6) * Math.PI) : 0;
      const cy = (row ? mid : c) - hop * u * 0.14;
      if (i > 0 && i < 4 && counts[i - 1] >= 2) {
        const gw = (row ? k * u : u * 1.5) + u * 0.14;
        g.roundRect(cx - gw / 2, mid - (row ? u * 0.54 : mid - c + u * 0.54), gw, u * 1.08, u * 0.3).fill({ color: 0xffe27a, alpha: 0.2 + 0.12 * Math.sin(t * 5) });
      }
      if (i === 0) {
        const s = u * 0.44;
        for (let n = 0; n < 4; n++) {
          const px = cx + ((n % 2) - 0.5) * s * 1.08;
          const py = cy + (n < 2 ? -0.5 : 0.5) * s * 1.08;
          g.circle(px, py, s / 2).fill({ color: PALETTE[0] }).stroke({ width: Math.max(1, u * 0.04), color: OUTLINE });
          pip(g, 0, px, py, s * 0.18, INK, 0.4);
        }
      } else if (i < 4) {
        const size = i as CandySize;
        const s = u * [0.68, 0.84, 0.94][i - 1];
        const d = s * [0.48, 0.48, 0.47][i - 1] * (1 - hop * 0.35);
        // different colors on purpose: any two of a size will do
        drawCandy(g, size, 0, cx - d, cy, s, { t, seed: i, happy: hop > 0 });
        drawCandy(g, size, [1, 2, 1][i - 1] as Color, cx + d, cy, s, { t, seed: i + 5, happy: hop > 0 });
      } else {
        const r = u * 0.44 * (1 + hop * 0.3 + 0.05 * Math.sin(t * 3));
        g.star(cx, cy, 9, r, r * 0.62, t * 0.4).fill({ color: 0xffd34d }).stroke({ width: Math.max(1.5, u * 0.05), color: OUTLINE, join: 'round' });
        g.star(cx, cy, 9, r * 0.5, r * 0.3, -t * 0.4).fill({ color: 0xffffff });
      }
      at += (k + gap) * u;
      if (i < 4) {
        const a = at - (gap * u) / 2;
        const s = u * 0.13;
        if (row) g.poly([a - s * 0.8, mid - s, a + s, mid, a - s * 0.8, mid + s]);
        else g.poly([mid - s, a - s * 0.8, mid, a + s, mid + s, a - s * 0.8]);
        g.fill({ color: 0xffffff, alpha: 0.75 });
      }
    });
  }
}

/** The stage's orders, in the Jelly counts' card: each candy wanted, how many are still to come, and a tick when it's done. */
export class OrdersView extends Container {
  private g = new Graphics();
  private labels: Text[] = [0, 1, 2].map(() => {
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

  /** The middle of order `i`'s slot, where a finished candy flies to. */
  spot(i: number, n: number): { x: number; y: number } {
    const { x, y, w, h, pad, row } = this.box;
    return row ? { x: x + (w * (i + 0.5)) / n, y: y + (h - pad) / 2 } : { x: x + w / 2, y: y + (h * (i + 0.5)) / n };
  }

  update(game: Game, t: number): void {
    const g = this.g.clear();
    const { x, y, w, h, pad, row } = this.box;
    candyCard(g, x, y, w, h);
    const n = game.orders.length;
    const cell = row ? Math.min((w / n) * 0.9, (h - pad) * 0.92) : Math.min(w * 0.8, (h / n) * 0.8);
    this.labels.forEach((l, i) => {
      const o = game.orders[i];
      l.visible = !!o;
      if (!o) return;
      const { x: cx, y: cy } = this.spot(i, n);
      const done = o.done >= o.need;
      const since = t - this.bumpAt[i];
      const b = since < 0.5 ? 1 + 0.4 * Math.exp(-since * 9) * Math.cos(since * 22) : 1;
      const s = cell * [0.58, 0.8, 0.96][o.size - 1] * b;
      // "any color" goes round the three
      const color = o.color ?? ((Math.floor(t / 0.9) % 3) as Color);
      drawCandy(g, o.size, color, cx, cy, s, { t, seed: i, happy: done, alpha: done ? 0.4 : 1 });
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
