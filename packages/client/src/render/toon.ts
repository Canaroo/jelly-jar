import type { Graphics } from 'pixi.js';
import type { ToonKind } from '@jelly/core';
import { INK, mix, star } from './jelly';

/**
 * Toon Blobs, drawn in unit space (0..c) like a Jelly. Each is colorless (charcoal, porcelain, silver-lilac)
 * so it never reads as a Red, Blue or Yellow, with a bold silhouette that still reads at ~40 px:
 * Boom-Boom a grumpy round bomb with a sputtering fuse and boxing gloves, Zap-Zany a buck-toothed spark plug
 * in a crooked cowboy hat with its beam arrow, Ka-Poof a winking blob in a big magician's top hat.
 */
export const TOON_NAME: Record<ToonKind, string> = { boom: 'Boom-Boom', zap: 'Zap-Zany', slick: 'Ka-Poof' };
/** What each blob says as it parachutes in. */
export const TOON_ARRIVAL: Record<ToonKind, string> = { boom: 'Coming in hot!', zap: 'New sheriff in town!', slick: 'For my next trick…' };
export const TOON_TINT: Record<ToonKind, number> = { boom: 0xff6a3d, zap: 0x7cf0ff, slick: 0xd9b8ff };

export interface ToonLook {
  t: number;
  /** 0→1 through its big moment (0 when idle). */
  fire: number;
  /** Eyes follow this direction (-1..1). */
  look: { x: number; y: number };
}

function eye(g: Graphics, x: number, y: number, r: number, look: { x: number; y: number }, c: number): void {
  g.circle(x, y, r).fill({ color: 0xffffff }).stroke({ width: c * 0.025, color: INK });
  g.circle(x + look.x * r * 0.4, y + look.y * r * 0.4, r * 0.48).fill({ color: INK });
  g.circle(x + look.x * r * 0.4 - r * 0.18, y + look.y * r * 0.4 - r * 0.2, r * 0.16).fill({ color: 0xffffff });
}

export function drawToon(g: Graphics, kind: ToonKind, c: number, o: ToonLook): void {
  if (kind === 'boom') drawBoom(g, c, o);
  else if (kind === 'zap') drawZap(g, c, o);
  else drawSlick(g, c, o);
}

function drawBoom(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire, look } = o;
  const cx = c * 0.5;
  const cy = c * 0.56;
  const r = c * 0.36;
  const hot = fire;
  const body = mix(0x2d3140, 0xe0283c, hot);
  // gloves behind the body
  const punch = Math.sin(t * 5) * c * 0.02;
  g.circle(cx - r * 1.02 - punch, cy + r * 0.25, c * 0.12).fill({ color: 0xff3b4f }).stroke({ width: c * 0.025, color: INK });
  g.circle(cx + r * 1.02 + punch, cy + r * 0.25, c * 0.12).fill({ color: 0xff3b4f }).stroke({ width: c * 0.025, color: INK });
  g.circle(cx, cy, r).fill({ color: body }).stroke({ width: c * 0.035, color: INK });
  g.ellipse(cx - r * 0.35, cy - r * 0.45, r * 0.32, r * 0.18).fill({ color: 0xffffff, alpha: 0.28 });
  // soot smudge
  g.ellipse(cx + r * 0.42, cy + r * 0.48, r * 0.22, r * 0.12).fill({ color: 0x000000, alpha: 0.3 });
  // fuse cap and fuse
  g.roundRect(cx + r * 0.25, cy - r * 1.12, r * 0.42, r * 0.3, r * 0.08).fill({ color: 0x8a93a8 }).stroke({ width: c * 0.025, color: INK });
  const fx = cx + r * 0.62;
  const fy = cy - r * 1.32;
  g.moveTo(cx + r * 0.46, cy - r * 1.1).quadraticCurveTo(cx + r * 0.6, cy - r * 1.45, fx, fy).stroke({ width: c * 0.04, color: 0xc9a46a, cap: 'round' });
  // sputtering spark
  const sp = 0.7 + 0.3 * Math.sin(t * 31) + hot * 0.6;
  star(g, fx, fy, c * 0.09 * sp, 0xffd34d);
  star(g, fx, fy, c * 0.045 * sp, 0xffffff);
  // furrowed brows + grumpy eyes + frown
  const ey = cy - r * 0.08;
  eye(g, cx - r * 0.38, ey, r * 0.24, look, c);
  eye(g, cx + r * 0.38, ey, r * 0.24, look, c);
  g.moveTo(cx - r * 0.66, ey - r * 0.42).lineTo(cx - r * 0.14, ey - r * 0.22).stroke({ width: c * 0.05, color: INK, cap: 'round' });
  g.moveTo(cx + r * 0.66, ey - r * 0.42).lineTo(cx + r * 0.14, ey - r * 0.22).stroke({ width: c * 0.05, color: INK, cap: 'round' });
  g.moveTo(cx - r * 0.25, cy + r * 0.5).quadraticCurveTo(cx, cy + r * 0.32, cx + r * 0.25, cy + r * 0.5).stroke({ width: c * 0.04, color: 0xffffff, cap: 'round' });
  if (hot > 0.3) {
    // kettle-steam ears
    for (const s of [-1, 1]) {
      const a = (t * 3 + (s > 0 ? 0.5 : 0)) % 1;
      g.circle(cx + s * (r * 1.05 + a * c * 0.15), cy - r * 0.6 - a * c * 0.3, c * (0.05 + a * 0.06)).fill({ color: 0xffffff, alpha: 0.7 * (1 - a) * hot });
    }
  }
}

function drawZap(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire, look } = o;
  const cx = c * 0.5;
  // hex nut base, porcelain body, copper tip hidden under the hat
  g.roundRect(cx - c * 0.24, c * 0.74, c * 0.48, c * 0.18, c * 0.04).fill({ color: 0x9aa4b8 }).stroke({ width: c * 0.03, color: INK });
  g.roundRect(cx - c * 0.2, c * 0.3, c * 0.4, c * 0.48, c * 0.14).fill({ color: mix(0xf4f1e8, 0xcff8ff, fire) }).stroke({ width: c * 0.035, color: INK });
  g.roundRect(cx - c * 0.14, c * 0.34, c * 0.07, c * 0.36, c * 0.03).fill({ color: 0xffffff, alpha: 0.6 });
  // prong ears with harmless static between them
  for (const s of [-1, 1]) g.moveTo(cx + s * c * 0.2, c * 0.42).lineTo(cx + s * c * 0.33, c * 0.33).stroke({ width: c * 0.035, color: 0x9aa4b8, cap: 'round' });
  const jit = (k: number) => Math.sin(t * 40 + k) * c * 0.03;
  g.moveTo(cx - c * 0.33, c * 0.33)
    .lineTo(cx - c * 0.36, c * 0.24 + jit(1))
    .lineTo(cx - c * 0.3, c * 0.2 + jit(2))
    .stroke({ width: c * 0.025, color: 0x7cf0ff, alpha: 0.6 + 0.4 * Math.sin(t * 23) });
  g.moveTo(cx + c * 0.33, c * 0.33)
    .lineTo(cx + c * 0.37, c * 0.24 + jit(3))
    .lineTo(cx + c * 0.3, c * 0.2 + jit(4))
    .stroke({ width: c * 0.025, color: 0x7cf0ff, alpha: 0.6 + 0.4 * Math.sin(t * 19) });
  // wide eyes and buck teeth
  eye(g, cx - c * 0.08, c * 0.47, c * 0.075, look, c);
  eye(g, cx + c * 0.08, c * 0.47, c * 0.075, look, c);
  g.moveTo(cx - c * 0.09, c * 0.6).quadraticCurveTo(cx, c * 0.67, cx + c * 0.09, c * 0.6).stroke({ width: c * 0.03, color: INK, cap: 'round' });
  g.rect(cx - c * 0.045, c * 0.615, c * 0.04, c * 0.05).fill({ color: 0xffffff }).stroke({ width: c * 0.015, color: INK });
  g.rect(cx + c * 0.005, c * 0.615, c * 0.04, c * 0.05).fill({ color: 0xffffff }).stroke({ width: c * 0.015, color: INK });
  // crooked ten-gallon hat
  const tilt = -0.18 + Math.sin(t * 2) * 0.05;
  const hx = cx;
  const hy = c * 0.28;
  const rotp = (x: number, y: number) => [hx + (x - hx) * Math.cos(tilt) - (y - hy) * Math.sin(tilt), hy + (x - hx) * Math.sin(tilt) + (y - hy) * Math.cos(tilt)];
  const brim = [
    [cx - c * 0.36, hy + c * 0.02],
    [cx - c * 0.28, hy - c * 0.04],
    [cx + c * 0.28, hy - c * 0.04],
    [cx + c * 0.36, hy + c * 0.02],
    [cx + c * 0.26, hy + c * 0.05],
    [cx - c * 0.26, hy + c * 0.05],
  ].flatMap(([x, y]) => rotp(x, y));
  const crown = [
    [cx - c * 0.18, hy - c * 0.03],
    [cx - c * 0.16, hy - c * 0.2],
    [cx - c * 0.05, hy - c * 0.16],
    [cx, hy - c * 0.22],
    [cx + c * 0.05, hy - c * 0.16],
    [cx + c * 0.16, hy - c * 0.2],
    [cx + c * 0.18, hy - c * 0.03],
  ].flatMap(([x, y]) => rotp(x, y));
  g.poly(crown).fill({ color: 0xb07a45 }).stroke({ width: c * 0.03, color: INK, join: 'round' });
  g.poly(brim).fill({ color: 0x8f5d31 }).stroke({ width: c * 0.03, color: INK, join: 'round' });
  // a glowing + badge on the hat band: it zaps its row and its column
  const [ax, ay] = rotp(cx, hy - c * 0.09);
  const glow = 0.75 + 0.25 * Math.sin(t * 6);
  const L = c * 0.06;
  const col = mix(0x7cf0ff, 0xffd34d, fire);
  g.circle(ax, ay, c * 0.085).fill({ color: INK, alpha: 0.55 });
  g.moveTo(ax - L, ay).lineTo(ax + L, ay).moveTo(ax, ay - L).lineTo(ax, ay + L).stroke({ width: c * 0.04, color: col, alpha: glow, cap: 'round' });
}

function drawSlick(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire, look } = o;
  const cx = c * 0.5;
  const base = c * 0.9;
  const wob = Math.sin(t * 4) * 0.03;
  const w = c * (0.36 + wob);
  const h = c * (0.4 - wob);
  // rubbery body
  g.ellipse(cx, base - h * 0.95, w, h).fill({ color: mix(0xd8d2ec, 0xffffff, fire * 0.5) }).stroke({ width: c * 0.035, color: INK });
  g.ellipse(cx - w * 0.4, base - h * 1.45, w * 0.25, h * 0.12).fill({ color: 0xffffff, alpha: 0.6 });
  // winking: one open eye, one happy arc; the wink switches sides now and then
  const winkL = Math.sin(t * 0.9) > 0;
  const ey = base - h * 1.05;
  const ex = w * 0.38;
  if (winkL) g.moveTo(cx - ex - c * 0.06, ey).quadraticCurveTo(cx - ex, ey - c * 0.05, cx - ex + c * 0.06, ey).stroke({ width: c * 0.035, color: INK, cap: 'round' });
  else eye(g, cx - ex, ey, c * 0.07, look, c);
  if (!winkL) g.moveTo(cx + ex - c * 0.06, ey).quadraticCurveTo(cx + ex, ey - c * 0.05, cx + ex + c * 0.06, ey).stroke({ width: c * 0.035, color: INK, cap: 'round' });
  else eye(g, cx + ex, ey, c * 0.07, look, c);
  // sly grin
  g.moveTo(cx - w * 0.35, base - h * 0.62).quadraticCurveTo(cx + w * 0.05, base - h * 0.35, cx + w * 0.42, base - h * 0.7).stroke({ width: c * 0.035, color: INK, cap: 'round' });
  // white bow tie
  const by = base - h * 0.15;
  g.poly([cx, by, cx - c * 0.12, by - c * 0.06, cx - c * 0.12, by + c * 0.06]).fill({ color: 0xffffff }).stroke({ width: c * 0.02, color: INK });
  g.poly([cx, by, cx + c * 0.12, by - c * 0.06, cx + c * 0.12, by + c * 0.06]).fill({ color: 0xffffff }).stroke({ width: c * 0.02, color: INK });
  g.circle(cx, by, c * 0.025).fill({ color: 0xffffff }).stroke({ width: c * 0.02, color: INK });
  // oversized top hat, tipped up to peek out (and flipped over when it goes off)
  const tip = Math.max(0, Math.sin(t * 1.3)) ** 6 * c * 0.08 + fire * c * 0.1;
  const hy = base - h * 1.75 - tip;
  const flip = fire > 0.4;
  if (flip) {
    g.roundRect(cx - c * 0.17, hy - c * 0.02, c * 0.34, c * 0.26, c * 0.03).fill({ color: 0x1c1a26 }).stroke({ width: c * 0.03, color: INK });
    g.roundRect(cx - c * 0.25, hy - c * 0.06, c * 0.5, c * 0.07, c * 0.03).fill({ color: 0x1c1a26 }).stroke({ width: c * 0.03, color: INK });
  } else {
    g.roundRect(cx - c * 0.25, hy, c * 0.5, c * 0.07, c * 0.03).fill({ color: 0x1c1a26 }).stroke({ width: c * 0.03, color: INK });
    g.roundRect(cx - c * 0.17, hy - c * 0.26, c * 0.34, c * 0.28, c * 0.03).fill({ color: 0x1c1a26 }).stroke({ width: c * 0.03, color: INK });
    g.rect(cx - c * 0.17, hy - c * 0.06, c * 0.34, c * 0.05).fill({ color: 0xff5ab4 });
  }
  // tiny wand, twirling
  const wa = t * 3;
  const wx = cx + w * 1.05;
  const wy = base - h * 0.8;
  g.moveTo(wx, wy).lineTo(wx + Math.cos(wa) * c * 0.14, wy + Math.sin(wa) * c * 0.14).stroke({ width: c * 0.03, color: INK, cap: 'round' });
  g.circle(wx + Math.cos(wa) * c * 0.14, wy + Math.sin(wa) * c * 0.14, c * 0.022).fill({ color: 0xffffff });
}

/** Striped candy parachute above a falling blob (unit space; the blob's top is at y=0). */
export function drawParachute(g: Graphics, c: number, t: number, open: number): void {
  const cx = c * 0.5;
  const sway = Math.sin(t * 3) * c * 0.05;
  const top = -c * 0.95;
  const r = c * 0.55 * open;
  if (r < 1) return;
  // strings
  for (const k of [-1, 0, 1]) g.moveTo(cx + k * c * 0.18, c * 0.2).lineTo(cx + sway + k * r * 0.95, top + r * 0.05).stroke({ width: 1, color: 0xffffff, alpha: 0.7 });
  // canopy: candy-striped half dome
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = Math.PI + (i / n) * Math.PI;
    const a1 = Math.PI + ((i + 1) / n) * Math.PI;
    g.moveTo(cx + sway, top + r * 0.05)
      .arc(cx + sway, top + r * 0.05, r, a0, a1)
      .closePath()
      .fill({ color: i % 2 ? 0xffffff : 0xff6fb5 });
  }
  g.moveTo(cx + sway - r, top + r * 0.05).arc(cx + sway, top + r * 0.05, r, Math.PI, 0).stroke({ width: c * 0.03, color: INK });
}
