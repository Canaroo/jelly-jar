import type { Graphics } from 'pixi.js';
import { VISIBLE_H, W, type Feel } from '@jelly/core';
import { OUTLINE, mix } from './jelly';

/** What the Candy Kitchen's worlds add to the jar in their last two stages (4.7+). */
export const LICORICE = 0x3a2230;
const SYRUP = 0xe8951c;
const WAFFLE = 0xc98a45;
const COCOA = 0x7a4326;

/** Behind the pieces: the syrup pockets, or the chocolate running along the jar. */
export function drawFeel(g: Graphics, feel: Feel, c: number, t: number): void {
  if (feel.kind === 'chocolate') {
    // soft bands of chocolate, each a wave that runs the way the candy goes, with little arrowheads riding along
    const dir = feel.dir ?? 1;
    const w = W * c;
    for (let b = 0; b < 5; b++) {
      const y = (1.6 + b * ((VISIBLE_H - 2) / 5)) * c;
      const th = c * 0.62;
      const at = (x: number) => y + Math.sin((x / c) * 0.9 - t * 1.5 * dir + b * 1.7) * c * 0.2;
      g.moveTo(0, at(0));
      for (let x = c / 2; x <= w + 0.1; x += c / 2) g.lineTo(x, at(x));
      for (let x = w; x >= -0.1; x -= c / 2) g.lineTo(x, at(x) + th);
      g.closePath().fill({ color: COCOA, alpha: 0.5 });
      for (let i = 0; i < 2; i++) {
        const u = (((t * 0.16 + b * 0.37 + i * 0.5) % 1) + 1) % 1;
        const x = (dir > 0 ? u : 1 - u) * w;
        const my = at(x) + th / 2;
        const s = c * 0.15;
        g.moveTo(x - s * dir, my - s).lineTo(x + s * dir, my).lineTo(x - s * dir, my + s).stroke({ width: c * 0.09, color: 0xffe3c2, alpha: 0.75 * Math.sin(u * Math.PI), cap: 'round', join: 'round' });
      }
    }
    return;
  }
  feel.pockets?.forEach((p, i) => {
    // a square pocket pressed into waffle, brimming with syrup (a round blob looked like one more Jelly)
    const x = p.x * c;
    const y = (VISIBLE_H - p.y - 1) * c;
    const e = c * 0.03;
    const s = c - e * 2;
    g.roundRect(x + e, y + e, s, s, c * 0.14).fill({ color: WAFFLE }).stroke({ width: Math.max(1.5, c * 0.05), color: OUTLINE });
    const m = c * 0.16;
    g.roundRect(x + m, y + m, c - m * 2, c - m * 2, c * 0.12).fill({ color: mix(SYRUP, OUTLINE, 0.25) });
    const lap = Math.sin(t * 1.8 + i * 1.9) * c * 0.02;
    g.roundRect(x + m, y + m + c * 0.07 + lap, c - m * 2, c - m * 2 - c * 0.07 - lap, c * 0.1).fill({ color: SYRUP });
    g.moveTo(x + c * 0.3, y + c * 0.42 + lap).quadraticCurveTo(x + c * 0.42, y + c * 0.33 + lap, x + c * 0.56, y + c * 0.4 + lap).stroke({ width: c * 0.06, color: 0xfff0c2, alpha: 0.9, cap: 'round' });
  });
}

/** Licorice ropes: two twisted bands across each pair of candies, with a knot between them. */
export function drawRopes(g: Graphics, tied: readonly { rope: number; size: number; x: number; y: number }[], c: number, t: number): void {
  for (const rope of new Set(tied.map((q) => q.rope))) {
    const pair = tied.filter((q) => q.rope === rope).sort((a, b) => a.x - b.x);
    const l = pair[0];
    const r = pair[pair.length - 1];
    const reach = (l.size * c) / 2;
    const x0 = l.x - reach * 0.86;
    const x1 = r.x + reach * 0.86;
    const my = (l.y + r.y) / 2;
    const tug = Math.sin(t * 2.2 + rope) * c * 0.03;
    for (const d of [-1, 1]) {
      const y0 = l.y + d * reach * 0.52;
      const y1 = r.y + d * reach * 0.52;
      const path = () => g.moveTo(x0, y0).quadraticCurveTo((x0 + l.x) / 2 + c * 0.3, y0 + d * c * 0.16 + tug, (l.x + r.x) / 2, my + d * c * 0.12).quadraticCurveTo((x1 + r.x) / 2 - c * 0.3, y1 + d * c * 0.16 + tug, x1, y1);
      path().stroke({ width: c * 0.27, color: OUTLINE, cap: 'round' });
      path().stroke({ width: c * 0.17, color: mix(LICORICE, 0xff5a7a, 0.28), cap: 'round' });
      path().stroke({ width: c * 0.05, color: 0xffb3c8, alpha: 0.75, cap: 'round' });
    }
    const kx = (l.x + r.x) / 2;
    for (const d of [-1, 1]) g.ellipse(kx + d * c * 0.24, my - c * 0.06, c * 0.2, c * 0.14).fill({ color: mix(LICORICE, 0xff5a7a, 0.28) }).stroke({ width: Math.max(1.5, c * 0.05), color: OUTLINE });
    g.circle(kx, my, c * 0.14).fill({ color: mix(LICORICE, 0xff5a7a, 0.45) }).stroke({ width: Math.max(1.5, c * 0.05), color: OUTLINE });
  }
}

/** A strand of taffy pulling two candies together: fat where it holds on, thin in the middle. `k` 1 → 0 as they meet. */
export function drawTaffy(g: Graphics, a: { x: number; y: number }, b: { x: number; y: number }, ca: number, cb: number, s: number, k: number): void {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / d;
  const ny = (b.x - a.x) / d;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const strand = (fat: number, thin: number) =>
    g.moveTo(a.x + nx * fat, a.y + ny * fat).quadraticCurveTo(mx + nx * thin, my + ny * thin, b.x + nx * fat, b.y + ny * fat)
      .lineTo(b.x - nx * fat, b.y - ny * fat).quadraticCurveTo(mx - nx * thin, my - ny * thin, a.x - nx * fat, a.y - ny * fat).closePath();
  const thin = s * (0.02 + 0.14 * (1 - k));
  strand(s * 0.34 + 2, thin + 2).fill({ color: OUTLINE });
  strand(s * 0.34, thin).fill({ color: mix(mix(ca, cb, 0.5), 0xffffff, 0.45) });
}
