import type { Graphics } from 'pixi.js';
import type { Color, Link } from '@jelly/core';

export const PALETTE: Record<Color, number> = { 0: 0xff2a55, 1: 0x0088ff, 2: 0xffbe00 };
export const INK = 0x0b1020;
const TONGUE = 0xff7a9c;
/**
 * The sticker outline (3.2+): every piece in the jar has the same ink edge as the Jellies in the menus and on the
 * map. Drawn as an ink underlay just before each fill, so a feature (spikes, ears, antenna) joins its body with no
 * line across it, and a later neighbour's edge still separates it from the one before.
 */
export const OUTLINE = 0x17111f;
/** Outline width as a fraction of the cell. */
export const OUTLINE_W = 0.06;
const SWEAT = 0xbfe6ff;

export type Mood =
  | 'calm' // default: per-color eyes, blinks, looks around
  | 'worried' // a matching half hovers above
  | 'panic' // last of its color
  | 'surprised' // startled by a nearby pop / about to pop
  | 'glee' // you're in danger (or lost) and they love it
  | 'happy' // content squint
  | 'dizzy' // knocked out (sidebar specimen wiped out)
  | 'oof' // a Drop just landed on its head: eyes squeezed shut
  | 'sad' // watching a popped neighbour's ghost float away
  | 'relieved' // danger passed: eyes closed, a little "phew"
  | 'terror' // a Toon Blob is about to go off: huge eyes, pinprick pupils, screaming
  | 'awe' // it just went off: starry eyes, jaw on the floor
  | 'yawn' // bored (nobody's playing): eyes shut, big yawn
  | 'gum' // bored: puckered up, blowing a bubble-gum bubble
  | 'zoomies'; // Sugar Rush: starry eyes and a big grin

export interface Look {
  x: number;
  y: number;
}

const NO_LOOK: Look = { x: 0, y: 0 };

export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => {
    const x = (a >> s) & 255;
    const y = (b >> s) & 255;
    return Math.round(x + (y - x) * t) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

/**
 * Place a unit drawing (0..c) on screen: scale (sx, sy) and rotate `rot` around an anchor
 * given as a fraction of the cell (0.5, 1 = bottom-center for squash; 0.5, 0.5 = center).
 */
export function placeUnit(
  g: Graphics,
  px: number,
  py: number,
  c: number,
  sx: number,
  sy: number,
  rot = 0,
  ax = 0.5,
  ay = 1,
): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const a = cos * sx;
  const b = sin * sx;
  const cc = -sin * sy;
  const d = cos * sy;
  const Ax = ax * c;
  const Ay = ay * c;
  g.setTransform(a, b, cc, d, px + Ax - (a * Ax + cc * Ay), py + Ay - (b * Ax + d * Ay));
}

/** Colorblind pips: Red = diamond, Blue = circle, Yellow = triangle. */
export function pip(g: Graphics, color: Color, cx: number, cy: number, r: number, fill: number, alpha: number): void {
  if (color === 0) g.poly([cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy]);
  else if (color === 1) g.circle(cx, cy, r * 0.85);
  else g.poly([cx, cy - r, cx + r, cy + r * 0.8, cx - r, cy + r * 0.8]);
  g.fill({ color: fill, alpha });
}

/**
 * How a half sits in the jar's depth (3.9+): the falling Drop is lifted to the front (a brighter shine), landed
 * halves step back a little toward the glass (a softer shine, a firmer shape mark), so the eye finds the Drop first
 * and the Jellies next. The Next box and anything see-through stay as they were.
 */
export type HalfTier = 'plain' | 'lift' | 'rest';
/** Landed halves are mixed this far toward the glass. */
export const REST_RECEDE = 0.11;
const REST_TOWARD = 0x161e2e;

/** Drop half in unit space (0..c). */
export function drawHalf(g: Graphics, color: Color, link: Link, c: number, alpha = 1, flash = 0, garbage = false, tier: HalfTier = 'plain'): void {
  const inset = c * 0.08;
  const s = c - inset * 2;
  const rest = tier === 'rest' && flash <= 0; // a matched half comes forward again as it flashes
  const own = rest ? mix(PALETTE[color], REST_TOWARD, REST_RECEDE) : PALETTE[color];
  const base = flash > 0 ? mix(own, 0xffffff, flash) : own;
  const shine = tier === 'lift' ? 0.7 : rest ? 0.35 : 0.5;
  const o = c * OUTLINE_W;
  // see-through halves (the next-but-one, fading ones) get a drawn edge instead, or the ink would show through
  if (alpha >= 1) {
    g.roundRect(inset - o, inset - o, s + o * 2, s + o * 2, s * 0.42 + o).fill({ color: OUTLINE });
    if (link === 'R') g.rect(c / 2, inset - o, c / 2, s + o * 2).fill({ color: OUTLINE });
    if (link === 'L') g.rect(0, inset - o, c / 2, s + o * 2).fill({ color: OUTLINE });
    if (link === 'U') g.rect(inset - o, 0, s + o * 2, c / 2).fill({ color: OUTLINE });
    if (link === 'D') g.rect(inset - o, c / 2, s + o * 2, c / 2).fill({ color: OUTLINE });
  }
  g.roundRect(inset, inset, s, s, s * 0.42).fill({ color: base, alpha });
  if (link === 'R') g.rect(c / 2, inset, c / 2, s).fill({ color: base, alpha });
  if (link === 'L') g.rect(0, inset, c / 2, s).fill({ color: base, alpha });
  if (link === 'U') g.rect(inset, 0, s, c / 2).fill({ color: base, alpha });
  if (link === 'D') g.rect(inset, c / 2, s, c / 2).fill({ color: base, alpha });
  g.roundRect(inset + s * 0.08, inset + s * 0.62, s * 0.84, s * 0.3, s * 0.15).fill({ color: 0x000000, alpha: 0.12 * alpha });
  g.roundRect(c * 0.22, c * 0.16, c * 0.28, c * 0.12, c * 0.06).fill({ color: 0xffffff, alpha: shine * alpha });
  g.circle(c * 0.62, c * 0.22, c * 0.035).fill({ color: 0xffffff, alpha: shine * alpha });
  if (alpha < 1) g.roundRect(inset - o / 2, inset - o / 2, s + o, s + o, s * 0.42 + o / 2).stroke({ width: o, color: OUTLINE, alpha });
  if (garbage) g.roundRect(inset + 2, inset + 2, s - 4, s - 4, s * 0.38).stroke({ width: 1.5, color: 0xffffff, alpha: 0.35 * alpha });
  pip(g, color, c / 2, c / 2 + c * 0.04, c * 0.13, 0x000000, (rest ? 0.4 : 0.32) * alpha);
}

/**
 * A whole Drop's outline in the unit space of half `a` (its partner lies the way `link` points): used for the
 * lifted Drop's shadow and its light edge, so neither shows a line across the seam.
 */
export function pillShape(g: Graphics, link: Link, c: number, grow: number): Graphics {
  const inset = c * 0.08 - grow;
  const s = c - inset * 2;
  const r = (c - c * 0.16) * 0.42 + grow;
  if (link === 'R') return g.roundRect(inset, inset, s + c, s, r);
  if (link === 'L') return g.roundRect(inset - c, inset, s + c, s, r);
  if (link === 'U') return g.roundRect(inset, inset - c, s, s + c, r);
  if (link === 'D') return g.roundRect(inset, inset, s, s + c, r);
  return g.roundRect(inset, inset, s, s, r);
}

function eyeWhite(g: Graphics, ex: number, ey: number, rx: number, ry: number, look: Look, pupil: number, c: number): void {
  g.ellipse(ex, ey, rx, ry).fill({ color: 0xffffff });
  const px = ex + look.x * (rx - pupil) * 0.8;
  const py = ey + look.y * (ry - pupil) * 0.8;
  g.circle(px, py, pupil).fill({ color: INK });
  g.circle(px - pupil * 0.35, py - pupil * 0.4, pupil * 0.32).fill({ color: 0xffffff, alpha: 0.9 });
  void c;
}

function arcEye(g: Graphics, ex: number, ey: number, r: number, up: boolean, c: number): void {
  if (up) g.moveTo(ex - r, ey + r * 0.35).arc(ex, ey + r * 0.35, r, Math.PI, 0);
  else g.moveTo(ex - r, ey - r * 0.35).arc(ex, ey - r * 0.35, r, 0, Math.PI);
  g.stroke({ width: c * 0.05, color: INK, cap: 'round' });
}

/** Jelly creature in unit space (0..c). Each color has its own silhouette and resting face. */
export function drawJelly(
  g: Graphics,
  color: Color,
  c: number,
  t: number,
  flash: number,
  mood: Mood,
  seed: number,
  look: Look = NO_LOOK,
  alpha = 1,
): void {
  const pale = mood === 'terror' ? mix(PALETTE[color], 0xffffff, 0.22) : PALETTE[color]; // the color drains from its face
  const base = flash > 0 ? mix(pale, 0xffffff, flash) : pale;
  const dark = mix(base, INK, 0.22);
  const inset = c * 0.07;
  const o = c * OUTLINE_W;
  const bodyY = inset + c * 0.08;
  const bodyW = c - inset * 2;
  const bodyH = c - inset * 2 - c * 0.08;

  // --- the ink edge (3.2+): features first, then the body, all before any colour
  // (see-through Jellies get a drawn edge on the body instead, or the ink would show through)
  if (alpha >= 1) {
    features(g, color, c, t, mood, seed, OUTLINE, OUTLINE, 1, o);
    g.roundRect(inset - o, bodyY - o, bodyW + o * 2, bodyH + o * 2, c * 0.36 + o).fill({ color: OUTLINE });
  }

  // --- silhouette features (behind the body)
  features(g, color, c, t, mood, seed, base, dark, alpha, 0);

  // --- body
  g.roundRect(inset, bodyY, bodyW, bodyH, c * 0.36).fill({ color: base, alpha });
  if (alpha < 1) g.roundRect(inset - o / 2, bodyY - o / 2, bodyW + o, bodyH + o, c * 0.36 + o / 2).stroke({ width: o, color: OUTLINE, alpha });
  bodyDetail(g, c, inset, mood, alpha);
  if (alpha < 1) return; // faded silhouettes skip the face
  // 3.9+: a thin light along the top-left of the body, so the Jellies glow a little against the glass and read
  // ahead of the landed Drops around them
  const r = c * 0.36;
  const lw = c * 0.035;
  g.moveTo(inset + lw / 2, bodyY + r + c * 0.12)
    .arc(inset + r, bodyY + r, r - lw / 2, Math.PI, Math.PI * 1.5)
    .lineTo(inset + r + c * 0.14, bodyY + lw / 2)
    .stroke({ width: lw, color: 0xffffff, alpha: 0.25, cap: 'round' });
  face(g, color, c, t, mood, seed, look);
}

/** A Jelly's silhouette features, in `fill` (and `dark` for the ears); `grow` > 0 draws them fattened, for the ink edge. */
function features(g: Graphics, color: Color, c: number, t: number, mood: Mood, seed: number, base: number, dark: number, alpha: number, grow: number): void {
  if (color === 0) {
    // Ruby Berry: spiky crown tuft that perks up when excited
    const perk = mood === 'terror' ? 0.12 + Math.sin(t * 40) * 0.03 : mood === 'surprised' || mood === 'panic' || mood === 'awe' || mood === 'zoomies' ? 0.06 : mood === 'dizzy' ? -0.06 : 0;
    for (const [x, h] of [[0.36, 0.16], [0.5, 0.22], [0.64, 0.16]] as const)
      {
        g.poly([c * (x - 0.07), c * 0.2, c * (x + (x - 0.5) * 0.3), c * (0.2 - h - perk), c * (x + 0.07), c * 0.2]);
        if (grow) g.stroke({ width: grow * 2, color: base, alpha, join: 'round' });
        else g.fill({ color: base, alpha });
      }
  } else if (color === 1) {
    // Cobalt Splash: droopy ears that flap up when startled
    const lift = mood === 'terror' ? 0.7 + Math.sin(t * 36) * 0.15 : mood === 'surprised' || mood === 'glee' || mood === 'awe' || mood === 'zoomies' ? 0.5 + (mood === 'zoomies' ? Math.sin(t * 3 + seed) * 0.08 : 0) : mood === 'panic' ? Math.sin(t * 24) * 0.4 : Math.sin(t * 1.3 + seed) * 0.08;
    for (const side of [-1, 1]) {
      g.ellipse(c * (0.5 + side * 0.38), c * (0.42 - lift * 0.14), c * 0.1 + grow, c * 0.2 + grow).fill({ color: dark, alpha });
    }
  } else {
    // Amber Citrus: antenna nub that sways and boings
    const sway = Math.sin(t * (mood === 'calm' ? 4 : mood === 'zoomies' ? 5 : 14) + seed) * c * (mood === 'calm' ? 0.05 : 0.08);
    g.moveTo(c * 0.5, c * 0.2).lineTo(c * 0.5 + sway, c * 0.04).stroke({ width: c * 0.05 + grow * 2, color: base, cap: 'round', alpha });
    g.circle(c * 0.5 + sway, c * 0.04, c * 0.07 + grow).fill({ color: mood === 'glee' && !grow ? 0xffffff : base, alpha });
  }
}

/** A Jelly body's shading, shine and (when cheerful) cheeks. */
function bodyDetail(g: Graphics, c: number, inset: number, mood: Mood, alpha: number): void {
  g.roundRect(inset + c * 0.04, c * 0.64, c - inset * 2 - c * 0.08, c * 0.26, c * 0.13).fill({ color: 0x000000, alpha: 0.13 * alpha });
  g.roundRect(c * 0.2, c * 0.2, c * 0.22, c * 0.09, c * 0.045).fill({ color: 0xffffff, alpha: 0.35 * alpha });
  if (mood === 'glee' || mood === 'happy' || mood === 'surprised' || mood === 'awe' || mood === 'zoomies') {
    // rosy cheeks
    g.ellipse(c * 0.22, c * 0.6, c * 0.07, c * 0.04).fill({ color: 0xffffff, alpha: 0.25 * alpha });
    g.ellipse(c * 0.78, c * 0.6, c * 0.07, c * 0.04).fill({ color: 0xffffff, alpha: 0.25 * alpha });
  }
}

/** A Jelly's eyes and mouth. */
function face(g: Graphics, color: Color, c: number, t: number, mood: Mood, seed: number, look: Look): void {

  // --- eyes
  const ey = c * 0.47;
  const eyes = [c * 0.34, c * 0.66];
  const blink = mood === 'calm' && (t * 0.33 + seed * 0.137) % 1 > 0.965;
  for (const ex of eyes) {
    switch (mood) {
      case 'happy':
      case 'glee':
        arcEye(g, ex, ey, c * 0.08, true, c);
        break;
      case 'dizzy': {
        const r = c * 0.06;
        const spin = t * 6;
        g.moveTo(ex + Math.cos(spin) * r, ey + Math.sin(spin) * r)
          .lineTo(ex - Math.cos(spin) * r, ey - Math.sin(spin) * r)
          .moveTo(ex + Math.cos(spin + Math.PI / 2) * r, ey + Math.sin(spin + Math.PI / 2) * r)
          .lineTo(ex - Math.cos(spin + Math.PI / 2) * r, ey - Math.sin(spin + Math.PI / 2) * r)
          .stroke({ width: c * 0.04, color: INK, cap: 'round' });
        break;
      }
      case 'surprised':
        eyeWhite(g, ex, ey - c * 0.02, c * 0.12, c * 0.13, look, c * 0.035, c);
        break;
      case 'yawn':
        arcEye(g, ex, ey + c * 0.02, c * 0.075, false, c);
        break;
      case 'terror': {
        // huge whites, pinprick pupils locked on the blob, brows shot up in fear
        const rx = c * 0.13;
        const ry = c * 0.15;
        eyeWhite(g, ex, ey - c * 0.02, rx, ry, { x: look.x + Math.sin(t * 45 + ex) * 0.1, y: look.y }, c * 0.022, c);
        const inner = ex < c / 2 ? 1 : -1;
        g.moveTo(ex - inner * c * 0.09, ey - c * 0.19)
          .lineTo(ex + inner * c * 0.07, ey - c * 0.25)
          .stroke({ width: c * 0.035, color: INK, cap: 'round' });
        break;
      }
      case 'zoomies':
      case 'awe': {
        // big shiny eyes with a star in each (Sugar Rush: starry-eyed with sugar)
        const rx = c * 0.135;
        const ry = c * 0.15;
        const pr = c * 0.075;
        const sx2 = ex + look.x * (rx - pr) * 0.6;
        const sy2 = ey - c * 0.02 + look.y * (ry - pr) * 0.6;
        g.ellipse(ex, ey - c * 0.02, rx, ry).fill({ color: 0xffffff });
        g.circle(sx2, sy2, pr).fill({ color: INK });
        star(g, sx2, sy2, c * 0.07 * (1 + Math.sin(t * 9 + ex) * 0.15), 0xffe27a);
        g.circle(sx2 - pr * 0.45, sy2 - pr * 0.5, pr * 0.22).fill({ color: 0xffffff });
        break;
      }
      case 'panic': {
        const jitter = Math.sin(t * 40 + ex) * 0.4;
        eyeWhite(g, ex, ey, c * 0.11, c * 0.11, { x: jitter, y: -0.6 }, c * 0.028, c);
        break;
      }
      case 'oof': {
        // squeezed shut: > <
        const s2 = ex < c / 2 ? 1 : -1;
        g.moveTo(ex - s2 * c * 0.07, ey - c * 0.06)
          .lineTo(ex + s2 * c * 0.06, ey)
          .lineTo(ex - s2 * c * 0.07, ey + c * 0.06)
          .stroke({ width: c * 0.045, color: INK, cap: 'round', join: 'round' });
        break;
      }
      case 'relieved':
        arcEye(g, ex, ey + c * 0.02, c * 0.075, false, c);
        break;
      case 'sad':
        eyeWhite(g, ex, ey + c * 0.01, c * 0.1, c * 0.1, look, c * 0.045, c);
        // droopy brows, high in the middle
        g.moveTo(ex - c * 0.08, ey - c * 0.11 + (ex < c / 2 ? c * 0.035 : -c * 0.015))
          .lineTo(ex + c * 0.08, ey - c * 0.11 + (ex < c / 2 ? -c * 0.015 : c * 0.035))
          .stroke({ width: c * 0.03, color: INK, cap: 'round' });
        break;
      case 'worried':
        eyeWhite(g, ex, ey, c * 0.1, c * 0.1, { x: look.x * 0.5, y: -0.8 }, c * 0.045, c);
        // tilted worry brows
        g.moveTo(ex - c * 0.08, ey - c * 0.12 + (ex < c / 2 ? c * 0.03 : -c * 0.01))
          .lineTo(ex + c * 0.08, ey - c * 0.12 + (ex < c / 2 ? -c * 0.01 : c * 0.03))
          .stroke({ width: c * 0.03, color: INK, cap: 'round' });
        break;
      default:
        if (blink) g.rect(ex - c * 0.08, ey, c * 0.16, c * 0.03).fill({ color: INK });
        else if (color === 1) eyeWhite(g, ex, ey, c * 0.11, c * 0.075, look, c * 0.04, c);
        else if (color === 2) {
          // Amber's happy crescents lean toward whatever it's looking at
          arcEye(g, ex + look.x * c * 0.02, ey + look.y * c * 0.015, c * 0.08, true, c);
        } else eyeWhite(g, ex, ey, c * 0.095, c * 0.095, look, c * 0.045, c);
    }
  }

  // --- mouth
  switch (mood) {
    case 'yawn':
      g.ellipse(c * 0.5, c * 0.72, c * 0.1, c * 0.13).fill({ color: INK });
      g.ellipse(c * 0.5, c * 0.8, c * 0.065, c * 0.04).fill({ color: TONGUE });
      break;
    case 'gum':
      g.circle(c * 0.5, c * 0.7, c * 0.035).fill({ color: INK });
      break;
    case 'zoomies':
    case 'glee':
      g.moveTo(c * 0.34, c * 0.62).arc(c * 0.5, c * 0.62, c * 0.16, 0, Math.PI).fill({ color: INK });
      g.ellipse(c * 0.5, c * 0.72, c * 0.07, c * 0.04).fill({ color: TONGUE });
      break;
    case 'happy':
      g.moveTo(c * 0.4, c * 0.65).arc(c * 0.5, c * 0.65, c * 0.1, 0, Math.PI).fill({ color: INK });
      break;
    case 'surprised':
      g.ellipse(c * 0.5, c * 0.71, c * 0.05, c * 0.065).fill({ color: INK });
      break;
    case 'terror': {
      // screaming: a tall wobbling mouth with a row of chattering teeth
      const open = c * (0.1 + Math.abs(Math.sin(t * 28)) * 0.025);
      g.ellipse(c * 0.5, c * 0.72, c * 0.085, open).fill({ color: INK });
      g.roundRect(c * 0.43, c * 0.72 - open + c * 0.01, c * 0.14, c * 0.035, c * 0.01).fill({ color: 0xffffff });
      break;
    }
    case 'awe':
      // jaw on the floor
      g.ellipse(c * 0.5, c * 0.76, c * 0.09, c * 0.13).fill({ color: INK });
      g.ellipse(c * 0.5, c * 0.84, c * 0.06, c * 0.04).fill({ color: TONGUE });
      break;
    case 'panic':
      g.ellipse(c * 0.5, c * 0.7, c * 0.07, c * 0.08 + Math.abs(Math.sin(t * 20)) * c * 0.025).fill({ color: INK });
      break;
    case 'worried':
      g.moveTo(c * 0.42, c * 0.72).quadraticCurveTo(c * 0.5, c * 0.66, c * 0.58, c * 0.72).stroke({ width: c * 0.035, color: INK, cap: 'round' });
      break;
    case 'oof':
      // gritted wobbly line
      g.moveTo(c * 0.38, c * 0.7)
        .lineTo(c * 0.44, c * 0.67)
        .lineTo(c * 0.5, c * 0.71)
        .lineTo(c * 0.56, c * 0.67)
        .lineTo(c * 0.62, c * 0.7)
        .stroke({ width: c * 0.03, color: INK, cap: 'round', join: 'round' });
      break;
    case 'sad':
      g.moveTo(c * 0.42, c * 0.72).quadraticCurveTo(c * 0.5, c * 0.65, c * 0.58, c * 0.72).stroke({ width: c * 0.03, color: INK, cap: 'round' });
      break;
    case 'relieved':
      // "phew": a small round exhale
      g.ellipse(c * 0.5, c * 0.69, c * 0.04, c * 0.035).fill({ color: INK });
      break;
    case 'dizzy':
      g.moveTo(c * 0.38, c * 0.7)
        .quadraticCurveTo(c * 0.44, c * 0.65, c * 0.5, c * 0.7)
        .quadraticCurveTo(c * 0.56, c * 0.75, c * 0.62, c * 0.7)
        .stroke({ width: c * 0.03, color: INK, cap: 'round' });
      break;
    default:
      // tiny resting smile, slightly different per color
      if (color !== 1) g.moveTo(c * 0.45, c * 0.66).quadraticCurveTo(c * 0.5, c * 0.7, c * 0.55, c * 0.66).stroke({ width: c * 0.025, color: INK, cap: 'round' });
  }

  // --- sweat
  if (mood === 'worried' || mood === 'panic' || mood === 'terror') {
    const sy = c * 0.22 + ((t * 1.6 + seed) % 1) * c * 0.2;
    g.moveTo(c * 0.86, sy - c * 0.1)
      .quadraticCurveTo(c * 0.95, sy, c * 0.86, sy + c * 0.04)
      .quadraticCurveTo(c * 0.77, sy, c * 0.86, sy - c * 0.1)
      .fill({ color: SWEAT, alpha: 0.9 });
  }
  pip(g, color, c / 2, c * 0.3, c * 0.085, 0xffffff, 0.6); // 0.06 before 3.9: about 3 px on a phone
}

/** Little 4-point sparkle star, centered. */
/**
 * December: a classic slouchy Santa hat, flopped to one side (`side` ±1) with a white trim band and pom-pom.
 * `squash`: something sits on it, so the cone is pressed flat and the pom-pom hangs down the side.
 */
export function santaHat(g: Graphics, c: number, t: number, seed: number, side = 1, squash = false): void {
  const X = (u: number) => c * (side > 0 ? u : 1 - u);
  // squashed: the cone above the brim is pressed flat by whatever sits on top
  const Y = (v: number) => c * (squash && v < 0.2 ? 0.2 - (0.2 - v) * 0.3 : v);
  const sway = Math.sin(t * 2.2 + seed) * 0.02;
  const red = 0xe8344a;
  const shade = 0xa8182e;
  // cone: rises from the brow, peaks, and slouches down over one side
  const tip = (squash ? [1.0 + sway * 0.5, 0.42] : [0.95 + sway, 0.2]) as readonly [number, number];
  g.moveTo(X(0.16), Y(0.22))
    .bezierCurveTo(X(0.14), Y(-0.12), X(0.3), Y(-0.34), X(0.54), Y(-0.3))
    .bezierCurveTo(X(0.78), Y(-0.26), X(0.9), Y(-0.06), X(tip[0]), Y(tip[1]))
    .bezierCurveTo(X(0.8), Y(0.04), X(0.72), Y(0.0), X(0.66), Y(0.04))
    .bezierCurveTo(X(0.74), Y(0.1), X(0.82), Y(0.16), X(0.84), Y(0.22))
    .closePath()
    .fill(red);
  // fold shadow under the flop
  g.moveTo(X(0.5), Y(-0.12)).bezierCurveTo(X(0.64), Y(-0.1), X(0.74), Y(-0.02), X(0.8), Y(0.06))
    .stroke({ width: c * 0.035, color: shade, cap: 'round', alpha: 0.55 });
  // fluffy trim band
  g.roundRect(c * 0.1, Y(0.12), c * 0.8, c * 0.15, c * 0.075).fill(0xffffff);
  for (const u of [0.2, 0.36, 0.52, 0.68, 0.82]) g.circle(X(u), Y(0.27), c * 0.014).fill(0xdfe6f2);
  // pom-pom
  g.circle(X(tip[0]), Y(tip[1] + 0.03), c * 0.085).fill(0xffffff);
  g.circle(X(tip[0] - 0.025), Y(tip[1]), c * 0.03).fill({ color: 0xeef3fb });
}

export function star(g: Graphics, x: number, y: number, r: number, color: number, alpha = 1): void {
  g.poly([x, y - r, x + r * 0.28, y - r * 0.28, x + r, y, x + r * 0.28, y + r * 0.28, x, y + r, x - r * 0.28, y + r * 0.28, x - r, y, x - r * 0.28, y - r * 0.28]).fill({
    color,
    alpha,
  });
}

export const easeOutBack = (x: number) => {
  const k = 1.70158;
  return 1 + (k + 1) * (x - 1) ** 3 + k * (x - 1) ** 2;
};
