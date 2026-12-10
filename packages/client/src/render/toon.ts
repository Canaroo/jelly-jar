import type { Graphics } from 'pixi.js';
import type { ToonKind } from '@jelly/core';
import { INK, mix, star } from './jelly';

/**
 * Toon Blobs, drawn in unit space (0..c) like a Jelly. Each is colorless (charcoal, porcelain, silver-lilac)
 * so it never reads as a Red, Blue or Yellow, with a bold silhouette that still reads at ~40 px:
 * Boom-Boom a grumpy round bomb with a sputtering fuse and boxing gloves, Zap-Zany a buck-toothed spark plug
 * in a crooked cowboy hat with its beam arrow, Ka-Poof a winking blob in a big magician's top hat,
 * Squish-O a smug gunmetal squeezebox with brass plates, Dizzy-Tick a pewter twin-bell alarm clock with spiral eyes,
 * Copy-Cat a striped mime chameleon in a beret whose eyes take on the color around it.
 */
/** What each blob does, in a few words: its name tag the first time it shows up in a run (1.41). */
export const TOON_DOES: Record<ToonKind, string> = {
  boom: 'blasts everything around it',
  zap: 'zaps its whole row and column',
  slick: 'makes one color vanish',
  squish: 'slams the whole jar down',
  tick: 'freezes time for 3 Drops',
  copy: 'paints its neighbours one color',
};

export const TOON_NAME: Record<ToonKind, string> = { boom: 'Boom-Boom', zap: 'Zap-Zany', slick: 'Ka-Poof', squish: 'Squish-O', tick: 'Dizzy-Tick', copy: 'Copy-Cat' };
export const TOON_TINT: Record<ToonKind, number> = { boom: 0xff6a3d, zap: 0x7cf0ff, slick: 0xd9b8ff, squish: 0xe2b664, tick: 0x9ff3e0, copy: 0x9dffb0 };

export interface ToonLook {
  t: number;
  /** 0→1 through its big moment (0 when idle). */
  fire: number;
  /** Eyes follow this direction (-1..1). */
  look: { x: number; y: number };
  /** Copy-Cat: the color its eyes and beret take on (the most common one around it); omitted: none. */
  accent?: number;
}

function eye(g: Graphics, x: number, y: number, r: number, look: { x: number; y: number }, c: number): void {
  g.circle(x, y, r).fill({ color: 0xffffff }).stroke({ width: c * 0.025, color: INK });
  g.circle(x + look.x * r * 0.4, y + look.y * r * 0.4, r * 0.48).fill({ color: INK });
  g.circle(x + look.x * r * 0.4 - r * 0.18, y + look.y * r * 0.4 - r * 0.2, r * 0.16).fill({ color: 0xffffff });
}

export function drawToon(g: Graphics, kind: ToonKind, c: number, o: ToonLook): void {
  if (kind === 'boom') drawBoom(g, c, o);
  else if (kind === 'zap') drawZap(g, c, o);
  else if (kind === 'slick') drawSlick(g, c, o);
  else if (kind === 'squish') drawSquish(g, c, o);
  else if (kind === 'tick') drawTick(g, c, o);
  else drawCopy(g, c, o);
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

function drawSquish(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire, look } = o;
  const cx = c * 0.5;
  const base = c * 0.95;
  // the bellows breathe in time; when it goes off they pull wide open (the jar stretches it tall on top of that)
  const k = fire ? 1 + fire * 0.08 : 1 + Math.sin(t * 4) * 0.05;
  const Y = (v: number) => base - (base - c * v) * k;
  const metal = mix(0x5b6472, 0x7a8494, fire);
  const brass = 0xd4a64e;
  // bottom plate, bellows, top plate
  g.roundRect(cx - c * 0.4, Y(0.86), c * 0.8, base - Y(0.86), c * 0.04).fill({ color: brass }).stroke({ width: c * 0.03, color: INK });
  const top = Y(0.36);
  const bot = Y(0.86);
  const n = 5;
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) pts.push(cx - c * (i % 2 ? 0.33 : 0.38), top + ((bot - top) * i) / n);
  for (let i = n; i >= 0; i--) pts.push(cx + c * (i % 2 ? 0.33 : 0.38), top + ((bot - top) * i) / n);
  g.poly(pts).fill({ color: metal }).stroke({ width: c * 0.03, color: INK, join: 'round' });
  for (let i = 1; i < n; i++) {
    const y = top + ((bot - top) * i) / n;
    const w = i % 2 ? 0.33 : 0.38;
    g.moveTo(cx - c * w, y).lineTo(cx + c * w, y).stroke({ width: c * 0.018, color: 0x343a46, alpha: 0.8 });
  }
  g.rect(cx - c * 0.28, top + c * 0.02, c * 0.06, bot - top - c * 0.04).fill({ color: 0xffffff, alpha: 0.18 });
  g.roundRect(cx - c * 0.44, Y(0.27), c * 0.88, top - Y(0.27) + c * 0.02, c * 0.05).fill({ color: brass }).stroke({ width: c * 0.03, color: INK });
  // rivets on the top plate
  for (const sx of [-0.36, 0.36]) g.circle(cx + c * sx, Y(0.31), c * 0.022).fill({ color: 0x8a6a2a });
  // a weightlifter's belt with a "10 T" plate: two bars and a dot
  const by = Y(0.74);
  g.rect(cx - c * 0.35, by - c * 0.04, c * 0.7, c * 0.08).fill({ color: 0x3a2a20 }).stroke({ width: c * 0.02, color: INK });
  g.roundRect(cx - c * 0.1, by - c * 0.06, c * 0.2, c * 0.12, c * 0.02).fill({ color: brass }).stroke({ width: c * 0.02, color: INK });
  g.rect(cx - c * 0.06, by - c * 0.03, c * 0.025, c * 0.06).fill({ color: INK });
  g.circle(cx + c * 0.03, by, c * 0.025).stroke({ width: c * 0.015, color: INK });
  // heavy-lidded, unimpressed eyes; one brow up. Going off: wide open and determined, brows down
  const ey = Y(0.5);
  const er = c * 0.075;
  for (const s of [-1, 1]) {
    const ex = cx + s * c * 0.14;
    eye(g, ex, ey, er, look, c);
    // the lid covers the top `lid` share of the eye
    const lid = fire ? 0.12 : 0.52;
    const R = er * 1.06;
    const ly = ey - R + 2 * R * lid;
    const w = Math.sqrt(Math.max(0, R * R - (ly - ey) ** 2));
    g.moveTo(ex - w, ly).arc(ex, ey, R, Math.atan2(ly - ey, -w), Math.atan2(ly - ey, w)).closePath().fill({ color: metal });
    g.moveTo(ex - w, ly).lineTo(ex + w, ly).stroke({ width: c * 0.025, color: INK, cap: 'round' });
    const raise = fire ? -0.04 : s > 0 ? 0.07 + Math.max(0, Math.sin(t * 0.8)) * 0.04 : 0;
    const tilt = fire ? s * 0.04 : 0;
    g.moveTo(ex - c * 0.08, ey - c * (0.12 + raise) - tilt * c).lineTo(ex + c * 0.08, ey - c * (0.12 + raise) + tilt * c).stroke({ width: c * 0.035, color: INK, cap: 'round' });
  }
  // smug half-smile (gritted teeth when it goes off)
  const my = Y(0.62);
  if (fire) {
    g.roundRect(cx - c * 0.1, my - c * 0.025, c * 0.2, c * 0.05, c * 0.015).fill({ color: 0xffffff }).stroke({ width: c * 0.02, color: INK });
    g.moveTo(cx, my - c * 0.025).lineTo(cx, my + c * 0.025).stroke({ width: c * 0.012, color: INK });
  } else g.moveTo(cx - c * 0.08, my).quadraticCurveTo(cx + c * 0.02, my + c * 0.02, cx + c * 0.1, my - c * 0.035).stroke({ width: c * 0.03, color: INK, cap: 'round' });
  // a little wheeze puff at the end of each out-breath
  const ph = (t * 4) / (Math.PI * 2);
  const a = ph % 1;
  if (!fire && a > 0.55) {
    const u = (a - 0.55) / 0.45;
    g.circle(cx + c * (0.46 + u * 0.12), Y(0.3) - u * c * 0.15, c * (0.03 + u * 0.05)).fill({ color: 0xffffff, alpha: 0.6 * (1 - u) });
  }
}

/** An Archimedean spiral (hypnotic eye), turning with `spin`. */
function spiral(g: Graphics, x: number, y: number, r: number, spin: number, c: number): void {
  const pts: number[] = [];
  const turns = 2.5;
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const a = u * turns * Math.PI * 2 + spin;
    pts.push(x + Math.cos(a) * r * u, y + Math.sin(a) * r * u);
  }
  g.poly(pts, false).stroke({ width: c * 0.018, color: INK, cap: 'round' });
}

function drawTick(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire } = o;
  const cx = c * 0.5;
  const cy = c * 0.6;
  const r = c * 0.3;
  const brass = 0xe0b54a;
  // ringing: the bells and hammer go to a blur
  const ring = fire ? Math.sin(t * 70) * c * 0.03 * Math.min(1, fire * 2) : Math.max(0, Math.sin(t * 9)) ** 8 * Math.sin(t * 60) * c * 0.01;
  // feet
  for (const s of [-1, 1]) g.moveTo(cx + s * r * 0.55, cy + r * 0.8).lineTo(cx + s * r * 0.8, cy + r * 1.08).stroke({ width: c * 0.05, color: INK, cap: 'round' });
  // bells and hammer
  for (const s of [-1, 1]) {
    const bx = cx + s * r * 0.7 + ring * s;
    const by = cy - r * 0.95;
    if (fire) g.circle(bx - ring * 2 * s, by, c * 0.1).fill({ color: brass, alpha: 0.35 });
    g.moveTo(bx - c * 0.1, by + c * 0.03).arc(bx, by + c * 0.03, c * 0.1, Math.PI, 0).closePath().fill({ color: brass }).stroke({ width: c * 0.025, color: INK });
    g.circle(bx - c * 0.03, by - c * 0.03, c * 0.02).fill({ color: 0xffffff, alpha: 0.7 });
  }
  g.moveTo(cx, cy - r * 0.95).lineTo(cx + ring * 2, cy - r * 1.3).stroke({ width: c * 0.025, color: INK });
  g.circle(cx + ring * 2, cy - r * 1.3, c * 0.03).fill({ color: brass }).stroke({ width: c * 0.015, color: INK });
  // winding key on its back
  const kx = cx + r * 0.95;
  const kt = t * (fire ? 18 : 1.5);
  g.moveTo(kx, cy).lineTo(kx + c * 0.08, cy).stroke({ width: c * 0.03, color: INK });
  g.ellipse(kx + c * 0.1, cy, c * 0.025, c * 0.07 * Math.abs(Math.cos(kt))).fill({ color: brass }).stroke({ width: c * 0.015, color: INK });
  // pewter case and its face
  g.circle(cx, cy, r).fill({ color: mix(0xb9c0cc, 0xfff2c0, fire * 0.6) }).stroke({ width: c * 0.035, color: INK });
  g.circle(cx, cy, r * 0.8).fill({ color: 0xfbfaf4 }).stroke({ width: c * 0.02, color: 0x8f96a3 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.moveTo(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7).lineTo(cx + Math.cos(a) * r * 0.77, cy + Math.sin(a) * r * 0.77).stroke({ width: c * 0.012, color: 0x8f96a3 });
  }
  g.ellipse(cx - r * 0.45, cy - r * 0.6, r * 0.2, r * 0.1).fill({ color: 0xffffff, alpha: 0.5 });
  // spiral eyes, spinning the wrong way; the hands are its eyebrows (they whirl when it goes off)
  const ey = cy - r * 0.05;
  const spin = -t * (fire ? 16 : 3);
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.33;
    g.circle(ex, ey, r * 0.22).fill({ color: 0xffffff }).stroke({ width: c * 0.02, color: INK });
    spiral(g, ex, ey, r * 0.19, spin * s, c);
  }
  const hand = fire ? t * 20 : Math.sin(t * 2) * 0.15;
  g.moveTo(cx, ey - r * 0.38).lineTo(cx - r * 0.5 * Math.cos(0.35 + hand), ey - r * 0.38 - r * 0.5 * Math.sin(0.35 + hand)).stroke({ width: c * 0.03, color: INK, cap: 'round' });
  g.moveTo(cx, ey - r * 0.38).lineTo(cx + r * 0.38 * Math.cos(0.35 - hand * 1.3), ey - r * 0.38 - r * 0.38 * Math.sin(0.35 - hand * 1.3)).stroke({ width: c * 0.03, color: INK, cap: 'round' });
  g.circle(cx, ey - r * 0.38, c * 0.018).fill({ color: INK });
  // a nervous little "o" of a mouth (wide open when it goes off)
  g.ellipse(cx, cy + r * 0.45, r * (0.1 + fire * 0.06), r * (0.08 + fire * 0.12)).fill({ color: INK });
}

function drawCopy(g: Graphics, c: number, o: ToonLook): void {
  const { t, fire, look } = o;
  const cx = c * 0.5;
  const accent = o.accent ?? 0x9aa4b8;
  const cy = c * 0.62;
  const rx = c * 0.3;
  const ry = c * 0.3;
  const charcoal = 0x2d3140;
  // curled chameleon tail behind it
  const tx = cx + rx * 0.9;
  const ty = cy + ry * 0.55;
  const curl = 0.2 * Math.sin(t * 2);
  g.moveTo(tx - c * 0.05, ty)
    .quadraticCurveTo(tx + c * 0.2, ty + c * 0.02, tx + c * 0.16, ty - c * 0.12)
    .arc(tx + c * 0.1, ty - c * 0.12, c * 0.06, curl, Math.PI * 1.6 + curl)
    .stroke({ width: c * 0.05, color: INK, cap: 'round' });
  g.moveTo(tx - c * 0.05, ty)
    .quadraticCurveTo(tx + c * 0.2, ty + c * 0.02, tx + c * 0.16, ty - c * 0.12)
    .arc(tx + c * 0.1, ty - c * 0.12, c * 0.06, curl, Math.PI * 1.6 + curl)
    .stroke({ width: c * 0.025, color: 0xf4f4f6, cap: 'round' });
  // mime-shirt body: white with charcoal stripes
  g.ellipse(cx, cy, rx, ry).fill({ color: 0xf4f4f6 });
  for (let i = -2; i <= 2; i++) {
    const y = cy + i * ry * 0.34 + ry * 0.12;
    const h = ry * 0.12;
    const yy = Math.max(-1, Math.min(1, (y - cy) / ry));
    const half = rx * Math.sqrt(1 - yy * yy) * 0.97;
    if (half > c * 0.03) g.roundRect(cx - half, y - h / 2, half * 2, h, h / 2).fill({ color: charcoal });
  }
  g.ellipse(cx, cy, rx, ry).stroke({ width: c * 0.035, color: INK });
  // white gloves: pressing on an invisible wall (idle), thrown up in a ta-da (going off)
  for (const s of [-1, 1]) {
    const up = fire ? -c * 0.28 * Math.min(1, fire * 2) : 0;
    const push = fire ? 0 : Math.sin(t * 2.2 + (s > 0 ? 0 : 1.6)) * c * 0.03;
    const hx = cx + s * (rx + c * 0.06) + push * s;
    const hy = cy + c * (s > 0 ? -0.02 : 0.05) + up;
    g.roundRect(hx - c * 0.07, hy - c * 0.09, c * 0.14, c * 0.16, c * 0.06).fill({ color: 0xffffff }).stroke({ width: c * 0.025, color: INK });
    for (let f = 0; f < 3; f++) g.moveTo(hx - c * 0.04 + f * c * 0.04, hy - c * 0.09).lineTo(hx - c * 0.04 + f * c * 0.04, hy - c * 0.03).stroke({ width: c * 0.012, color: INK });
  }
  // a tiny beret, tinted
  const bx = cx - c * 0.02;
  const byy = cy - ry * 0.98;
  g.ellipse(bx, byy, c * 0.17, c * 0.06).fill({ color: mix(charcoal, accent, 0.55) }).stroke({ width: c * 0.025, color: INK });
  g.moveTo(bx + c * 0.02, byy - c * 0.06).lineTo(bx + c * 0.04, byy - c * 0.1).stroke({ width: c * 0.025, color: INK, cap: 'round' });
  // big googly chameleon eyes on turrets, each looking its own way, ringed in the borrowed color
  for (const s of [-1, 1]) {
    const ex = cx + s * c * 0.13;
    const ey = cy - ry * 0.35;
    const er = c * 0.095;
    g.circle(ex, ey, er * 1.25).fill({ color: mix(0xf4f4f6, accent, 0.7) }).stroke({ width: c * 0.025, color: INK });
    const blinking = Math.sin(t * 0.9 + (s > 0 ? 0 : 2.4)) > 0.985;
    if (blinking) g.moveTo(ex - er, ey).lineTo(ex + er, ey).stroke({ width: c * 0.03, color: INK, cap: 'round' });
    else {
      const own = s > 0 ? look : { x: Math.sin(t * 1.3) * 0.8, y: Math.cos(t * 0.9) * 0.5 };
      eye(g, ex, ey, er, own, c);
    }
  }
  // a smirk (a big "o" when it goes off)
  const my = cy + ry * 0.12;
  if (fire) g.ellipse(cx, my, c * 0.04, c * 0.05).fill({ color: INK });
  else g.moveTo(cx - c * 0.06, my).quadraticCurveTo(cx, my + c * 0.03, cx + c * 0.07, my - c * 0.02).stroke({ width: c * 0.025, color: INK, cap: 'round' });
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
