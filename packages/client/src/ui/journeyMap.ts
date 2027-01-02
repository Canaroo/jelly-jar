import { DUET, JOURNEY, JOURNEY_STAGES_PER_WORLD, JOURNEY_WORLDS, KITCHEN, KITCHEN_PER_WORLD, MIRROR, RAINBOW, RAINBOW_GATES, RAINBOW_WORLD, rainbowRevealed, worldGate, type JourneyStage } from '@jelly/core';
import { DUET_COLORS, DUET_GOLD, DUET_INK, DUET_NAME, DUET_THEME, MIRROR_COLORS, MIRROR_GLASS, MIRROR_INK, MIRROR_NAME, MIRROR_SILVER, RAINBOW_COLORS, RAINBOW_THEME, THEMES, mirrorTheme } from './stages';
import { duetShown, duetStars, journeyStars, mirrorShown, mirrorStars, kitchenStars, kitchenWorldOpen, mirrorWorldOpen, nextDuet, nextMirror, nextStage, rainbowStars, stageOpen, worldOpen, type JourneyProgress } from './profile';
import { C } from '../tokens';
import { WEAR } from './icons';

/**
 * The Journey map (2.0+): a tall, scrolling cartoon map, one band per world, drawn as if with a playful marker.
 * Built as one SVG from the progress on this device. See docs/design/single-player-review.md, "Journey map look and feel".
 */

/** What each world is about, under its banner. */
export const WORLD_IDEAS = ['The basics', 'Meet the Toon Blobs', 'Sugar Rush', 'Medium speed', 'Bigger chains', 'Busy jars', 'Sweet tricks', 'Top speed', 'Night shift', 'The finale', 'The ultimate challenge', 'Two jars, one score'];
/** And each Candy Kitchen world (4.4+). */
export const KITCHEN_IDEAS = ['Match and merge', 'Pick the color', 'Let it roll', 'Shake the Jar', 'Every color', 'Big batches', 'Grand Pops', 'Make Drops count', 'Midnight snacks', 'The grand finale'];
/** What a stage's world is about. */
export const ideaOf = (st: JourneyStage): string => (st.kitchen ? KITCHEN_IDEAS : WORLD_IDEAS)[st.world];
export const SPEED_LABEL = { low: 'Slow', med: 'Medium', hi: 'Fast' } as const;

const INK = C.ink;
const GOLD = C.gold;
export const W = 412;
/** One world's band of the map: 650 for 3 jars before 3.24, taller for 5. */
export const BAND = 950;
/** The map's height: one band a world, plus Rainbow Ribbon's on top once it's revealed (set by mapSvg). */
let H = BAND * JOURNEY_WORLDS + 170;
/** Ten bands and the ground under them: the Candy Kitchen's map (kitchenMap.ts). Places are worked out from it. */
export function tenBands(): number {
  return (H = BAND * JOURNEY_WORLDS + 170);
}
const STAR = 'M0,-1 L0.29,-0.4 L0.95,-0.31 L0.47,0.15 L0.59,0.81 L0,0.5 L-0.59,0.81 L-0.47,0.15 L-0.95,-0.31 L-0.29,-0.4 Z';
/** Each world's drifting decorations. */
const MOTIF = ['cloud', 'bubble', 'leaf', 'fizz', 'slice', 'berry', 'puff', 'fizz', 'star', 'star', 'star'] as const;

export const baseOf = (w: number) => H - 110 - w * BAND;
const SPECIAL = JOURNEY_STAGES_PER_WORLD - 1;
const yOf = (w: number, s: number) => baseOf(w) - 175 - s * 160 - (s === SPECIAL ? 25 : 0);
// zigzag up the band; a world ends on the side the next one starts across from
const xOf = (w: number, s: number) => (w % 2 === 0 ? [118, 296, 118, 296, 128] : [294, 116, 294, 116, 284])[s];
/**
 * Mirror Manor's map (4.0+) is the Journey's seen in a mirror: left and right swapped and upside down, so you
 * start at the top and walk down. Its height is the ten worlds' alone (MIRROR_H).
 */
const MIRROR_H = BAND * JOURNEY_WORLDS + 170;
/** Room above the Journey's top band for the mirror at the end of the rainbow, once it's there. */
const DOOR_ROOM = 330;
/** Duet Hall's map (4.3+): one tall theatre, its eleven jars climbing from the footlights to the Grand Trio. */
const DUET_GAP = 158;
const DUET_H = 330 + DUET.length * DUET_GAP + 120;
export const posOf = (st: JourneyStage): [number, number] =>
  st.duet
    ? [st.twist ? W / 2 : st.stage % 2 ? 292 : 120, DUET_H - 330 - st.stage * DUET_GAP - (st.twist ? 30 : 0)]
    : st.mirrorOf !== undefined ? [W - xOf(st.world, st.stage), mTopOf(st.world) + 175 + st.stage * 160 + (st.stage === SPECIAL ? 25 : 0)] : [xOf(st.world, st.stage), yOf(st.world, st.stage)];
/** The top edge of Mirror world w's band: the Journey's band bottom, seen upside down. */
const mTopOf = (w: number) => 110 + w * BAND;

/** A tiny seeded random, so the decorations sit in the same places every time. */
export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export const f1 = (n: number) => n.toFixed(1);

export function star(x: number, y: number, r: number, fill: string, ink = INK, w = 0.34): string {
  // a fat marker-outlined star: the ink stroke is painted under the fill, so the outline is chunky but even
  return `<path d="${STAR}" transform="translate(${f1(x)},${f1(y)}) scale(${r})" fill="${fill}" stroke="${ink}" stroke-width="${w}" stroke-linejoin="round" paint-order="stroke"/>`;
}

export function starPill(cx: number, cy: number, n: number, reached: boolean): string {
  let out = `<rect x="${cx - 38}" y="${cy - 16}" width="76" height="32" rx="16" fill="${INK}" opacity=".78"/>`;
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 23;
    const y = cy + (i === 1 ? 0 : 2);
    out += reached && i < n
      ? star(x, y, 10, GOLD) + `<circle cx="${x - 3}" cy="${y - 3}" r="1.8" fill="${C.white}" opacity=".9"/>`
      : star(x, y, 9, reached ? C.indigo23 : C.night18, reached ? C.indigo58 : C.indigo37, 0.14);
  }
  return out;
}

function burst(x: number, y: number, r: number, n: number, fill: string): string {
  const p: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n;
    const rr = i % 2 === 0 ? r : r * 0.78;
    p.push(`${f1(x + rr * Math.cos(a))},${f1(y + rr * Math.sin(a))}`);
  }
  return `<polygon points="${p.join(' ')}" fill="${fill}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
}

type JarState = 'done' | 'current' | 'open' | 'ahead' | 'locked';

export function jar(st: JourneyStage, accent: string, state: JarState): string {
  const [x, y] = posOf(st);
  const special = !!st.twist;
  let body = { done: accent, current: C.white, open: C.grey87, ahead: C.blue62, locked: C.candy }[state];
  if (special && (state === 'ahead' || state === 'open')) body = C.gold85; // special jars stay golden before you reach them
  if (st.rainbow && state !== 'locked' && state !== 'current') body = state === 'done' ? 'url(#jrbw)' : C.white;
  const k = special ? 1.22 : 1;
  let out = `<g class="jjar" data-stage="${st.index}" role="button" aria-label="Stage ${st.label}${special ? ', special' : ''}">`;
  out += `<circle cx="${x}" cy="${y}" r="${62 * k}" fill="transparent"/>`; // a big, forgiving tap target
  if (state === 'current') out += `<circle cx="${x}" cy="${y}" r="${48 * k}" fill="${accent}" opacity=".35" class="jpulse"/>`;
  const mirror = st.mirrorOf !== undefined;
  const kitchen = !!st.kitchen;
  if (st.duet && !special) {
    // a Duet's second jar peeks out behind the first, in your reflection's blue
    const dim = state === 'locked' ? ' opacity=".5"' : '';
    out +=
      `<g${dim} transform="rotate(9 ${x + 14} ${y})"><g filter="url(#jmk)"><rect x="${x - 10}" y="${y - 44}" width="44" height="13" rx="6" fill="${INK}"/>` +
      `<rect x="${x - 15}" y="${y - 32}" width="56" height="54" rx="18" fill="${state === 'locked' ? C.candy : C.blue77}" stroke="${INK}" stroke-width="5"/></g></g>`;
  }
  if (mirror && !special) {
    // every Mirror jar hangs in its own little oval looking-glass, a glint across its glass
    const dim = state === 'locked' ? ' opacity=".5"' : '';
    out +=
      `<g${dim}><ellipse cx="${x}" cy="${y + 1}" rx="43" ry="53" fill="${INK}" filter="url(#jmk)"/>` +
      `<ellipse cx="${x}" cy="${y + 1}" rx="38" ry="48" fill="url(#jmglass)" stroke="url(#jmsv)" stroke-width="6"/>` +
      `<path d="M${x - 30},${y - 22} l16,-18" stroke="${C.white}" stroke-width="4" stroke-linecap="round" opacity=".55"/>` +
      `<circle cx="${x}" cy="${y - 53}" r="6" fill="url(#jmsv)" stroke="${INK}" stroke-width="3"/></g>`;
  }
  if (special) {
    const dim = state === 'locked' ? ' opacity=".45"' : '';
    out += `<g class="jspin" style="transform-origin:${x}px ${y + 2}px"${dim}>${burst(x, y + 2, 58, 14, st.rainbow ? 'url(#jrbw)' : st.duet ? 'url(#jdgd)' : mirror ? 'url(#jmsv)' : C.pink)}</g>`;
    out += `<g${dim}>${burst(x, y + 2, 46, 10, st.rainbow ? C.white : st.duet ? C.rose62 : mirror ? C.indigo61 : GOLD)}</g>`;
  }
  const w = 60 * k;
  const h = 56 * k;
  if (kitchen) {
    // a Candy Kitchen jar wears a candy for its knob: a Gumdrop, or a Jawbreaker on the special ones
    const ky = y - h / 2 - 11 * k;
    const col = state === 'locked' ? C.candy : [C.red, C.blue, C.yellow][st.index % 3];
    out += special
      ? `<g><circle cx="${x}" cy="${ky - 9}" r="15" fill="${col}" stroke="${INK}" stroke-width="4.5"/><path d="M${x - 12},${ky - 9} q6,-10 12,0 t12,0" fill="none" stroke="${C.white}" stroke-width="4" opacity="${state === 'locked' ? 0.25 : 1}"/></g>`
      : `<path d="M${x - 14},${ky + 2} q1,-21 14,-21 t14,21 z" fill="${col}" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/><path d="M${x - 6},${ky - 8} q2,-5 5,-6" fill="none" stroke="${C.white}" stroke-width="2.6" stroke-linecap="round" opacity="${state === 'locked' ? 0.3 : 0.9}"/>`;
  }
  out +=
    `<g filter="url(#jmk)"><rect x="${x - w / 2 + 4}" y="${y - h / 2 - 12 * k}" width="${w - 8}" height="${13 * k}" rx="6" fill="${INK}"/>` +
    `<rect x="${x - w / 2}" y="${y - h / 2 + 2}" width="${w}" height="${h}" rx="${20 * k}" fill="${body}" stroke="${INK}" stroke-width="5"/></g>` +
    `<rect x="${x - w / 2 + 9}" y="${y - h / 2 + 9}" width="${14 * k}" height="${8 * k}" rx="4" fill="${C.white}" opacity=".6"/>`;
  if (state === 'locked' && st.rainbow) {
    // a Rainbow stage shows the Journey stars it takes (or that the one before comes first)
    const need = RAINBOW_GATES[st.stage];
    out +=
      `<path d="M${x - 6},${y - 8} v-4 a6,6 0 0 1 12,0 v4" fill="none" stroke="${C.blue67}" stroke-width="3"/>` +
      `<rect x="${x - 9}" y="${y - 9}" width="18" height="12" rx="3" fill="${C.blue67}" stroke="${INK}" stroke-width="2"/>` +
      // 3.35+: white with an ink edge (it was ink on the locked jar's dark candy, and hard to read)
      `<text x="${x}" y="${y + 22}" text-anchor="middle" class="jnum" fill="${C.white}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" font-size="17">${need ? `${need}★` : st.label}</text>`;
  } else if (state === 'locked') {
    out +=
      `<rect x="${x - 9}" y="${y}" width="18" height="14" rx="3" fill="${C.blue67}" stroke="${INK}" stroke-width="2"/>` +
      `<path d="M${x - 6},${y} v-5 a6,6 0 0 1 12,0 v5" fill="none" stroke="${C.blue67}" stroke-width="3"/>`;
  } else {
    // on Mirror Manor's map the "M" goes without saying, and so does the Candy Kitchen's "K"
    out += `<text x="${x}" y="${y + 11}" text-anchor="middle" class="jnum" fill="${INK}" font-size="${16 * k}">${mirror || kitchen ? st.label.slice(1) : st.label}</text>`;
  }
  if (special) {
    // a ribbon across the jar's foot: the stage reads as SPECIAL even with no colour cues
    const ry = y + h / 2 + 4;
    out +=
      `<g filter="url(#jmk)"${state === 'locked' ? ' opacity=".6"' : ''}>` +
      `<path d="M${x - 58},${ry - 4} l-10,12 l10,12 h14 v-24 z" fill="${mirror ? C.indigo36 : C.pink49}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<path d="M${x + 58},${ry - 4} l10,12 l-10,12 h-14 v-24 z" fill="${mirror ? C.indigo36 : C.pink49}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>` +
      `<rect x="${x - 50}" y="${ry - 10}" width="100" height="26" rx="6" fill="${mirror ? C.indigo61 : C.pink65}" stroke="${INK}" stroke-width="4"/></g>` +
      `<text x="${x}" y="${ry + 9}" text-anchor="middle" class="jrib">${st.rainbow ? 'RAINBOW!' : st.duet ? 'FINALE!' : mirror ? 'MIRROR!' : 'SPECIAL!'}</text>`;
  }
  return out + '</g>';
}

/** The player's Ruby Jelly, hopping on the current stage. */
export function jelly(x: number, y: number, chef = false): string {
  return (
    `<g transform="translate(${x},${y})"><g class="jhop">` +
    `<ellipse cx="0" cy="30" rx="16" ry="4" fill="${C.black}" opacity=".3"/>` +
    `<path d="M-9,-14 L-6,-25 L-1,-14 L2,-28 L6,-14 L10,-24 L12,-12 Z" fill="${C.red}" stroke="${INK}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/>` +
    `<rect x="-19" y="-16" width="38" height="34" rx="14" fill="${C.red}" stroke="${INK}" stroke-width="4"/>` +
    `<circle cx="-7" cy="-1" r="5" fill="${C.white}"/><circle cx="7" cy="-1" r="5" fill="${C.white}"/>` +
    `<circle cx="-6" cy="0" r="2.4" fill="${INK}"/><circle cx="8" cy="0" r="2.4" fill="${INK}"/>` +
    `<path d="M-6,8 Q0,13 6,8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>${chef ? WEAR.chef : ''}</g></g>`
  );
}

/** Drifting, theme-matched decorations: they make each world's background feel alive. */
function motif(w: number, accent: string): string {
  const r = rand(w * 7 + 3);
  const u = (a: number, b: number) => a + (b - a) * r();
  const base = baseOf(w);
  const kind = MOTIF[w];
  let out = '';
  for (let i = 0; i < 16; i++) {
    const x = u(16, W - 16);
    const y = u(base - BAND + 50, base - 70);
    const s = u(6, 13);
    const dl = `animation-delay:-${u(0, 9).toFixed(1)}s`;
    if (kind === 'cloud') out += `<g class="jdrift" style="${dl}" opacity=".4" fill="${C.white}"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s)}"/><circle cx="${f1(x + s)}" cy="${f1(y + 2)}" r="${f1(s * 0.8)}"/><circle cx="${f1(x - s)}" cy="${f1(y + 3)}" r="${f1(s * 0.7)}"/></g>`;
    else if (kind === 'bubble' || kind === 'fizz') out += `<circle class="jrise" style="${dl}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(s * 0.8)}" fill="none" stroke="${kind === 'bubble' ? C.white : accent}" stroke-width="2.5" opacity=".45"/>`;
    else if (kind === 'leaf') out += `<g class="jsway" style="${dl};transform-origin:${f1(x)}px ${f1(y)}px"><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s)}" ry="${f1(s * 0.5)}" transform="rotate(${Math.round(u(-50, 50))} ${f1(x)} ${f1(y)})" fill="${accent}" opacity=".4"/></g>`;
    else if (kind === 'slice') out += `<g class="jsway" style="${dl};transform-origin:${f1(x)}px ${f1(y)}px" opacity=".4"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(s)}" fill="${accent}"/><path d="M${f1(x - s)},${f1(y)} h${f1(2 * s)} M${f1(x)},${f1(y - s)} v${f1(2 * s)}" stroke="${C.white}" stroke-width="1.5"/></g>`;
    else if (kind === 'berry' || kind === 'puff') out += `<circle class="jdrift" style="${dl}" cx="${f1(x)}" cy="${f1(y)}" r="${f1(s * 0.75)}" fill="${accent}" opacity=".35"/>`;
    else out += `<g class="jtwinkle" style="${dl};transform-origin:${f1(x)}px ${f1(y)}px">${star(x, y, s * 0.7, accent, 'none', 0)}</g>`;
  }
  return out;
}

export function road(points: [number, number][], lead = 0): string {
  let d = `M ${points[0][0]} ${points[0][1] + lead} L ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const my = (y0 + y1) / 2;
    d += ` C ${x0} ${my}, ${x1} ${my}, ${x1} ${y1}`;
  }
  return d;
}

export function stateOf(st: JourneyStage, p: JourneyProgress, current: number): JarState {
  if (st.kitchen) {
    if (!kitchenWorldOpen(st.world, p)) return 'locked';
    if (st.index === current) return 'current';
    if (p[st.id]) return 'done';
    return stageOpen(st.index, p) ? 'open' : 'ahead';
  }
  if (st.duet) {
    if (st.index === current) return 'current';
    if (p[st.id]) return 'done';
    return stageOpen(st.index, p) ? 'open' : 'locked';
  }
  if (st.mirrorOf !== undefined) {
    if (!mirrorWorldOpen(st.world, p)) return 'locked';
    if (st.index === current) return 'current';
    if (p[st.id]) return 'done';
    return stageOpen(st.index, p) ? 'open' : 'ahead';
  }
  if (st.rainbow) {
    if (st.index === current) return 'current';
    if (p[st.id]) return 'done';
    return stageOpen(st.index, p) ? 'open' : 'locked';
  }
  if (!worldOpen(st.world, p)) return 'locked';
  if (st.index === current) return 'current';
  if (p[st.id]) return 'done';
  return stageOpen(st.index, p) ? 'open' : 'ahead';
}

/** Why a Rainbow stage is still shut, for a toast (null: it's open). */
export function rainbowLock(st: JourneyStage, p: JourneyProgress): string | null {
  if (stageOpen(st.index, p)) return null;
  if (st.stage > 0 && !p[RAINBOW[st.stage - 1].id]) return `Clear ${RAINBOW[st.stage - 1].label} first`;
  const need = RAINBOW_GATES[st.stage];
  return `Collect ${need} Journey ★ to open ${st.label} (you have ${journeyStars(p)})`;
}

/** Rainbow Ribbon is on the map: 10-5 has been cleared. */
export const rainbowShown = (p: JourneyProgress): boolean => rainbowRevealed((id) => !!p[id]);

/** Why a world is still shut, for its banner (null: it's open). */
export function worldLock(world: number, p: JourneyProgress): string | null {
  if (worldOpen(world, p)) return null;
  const need = worldGate(world);
  if (journeyStars(p) < need) return `Collect ${need} ★ to open`;
  return `Clear ${JOURNEY[world * JOURNEY_STAGES_PER_WORLD - 1].label} to open`;
}

/** Why a Mirror world is still shut, for its banner (null: it's open). Its gates are the Journey's, on Mirror stars. */
export function mirrorLock(world: number, p: JourneyProgress): string | null {
  if (mirrorWorldOpen(world, p)) return null;
  const need = worldGate(world);
  if (mirrorStars(p) < need) return `Collect ${need} mirror ★ to open`;
  return `Clear ${MIRROR[world * JOURNEY_STAGES_PER_WORLD - 1].label} to open`;
}

/** Why a Candy Kitchen world is still shut, for its banner (null: it's open). The Journey's gates, on Kitchen stars. */
export function kitchenLock(world: number, p: JourneyProgress): string | null {
  if (kitchenWorldOpen(world, p)) return null;
  const need = worldGate(world);
  if (kitchenStars(p) < need) return `Collect ${need} Kitchen ★ to open`;
  return `Clear ${KITCHEN[world * KITCHEN_PER_WORLD - 1].label} to open`;
}

/** A beaten stage's flag (2.7+): who passed you there, and their score. */
export interface MapFlag {
  rival: string;
  rivalScore: number;
  crown: boolean;
}

/** Friendly taunts from whoever passed you (one per stage, changing day to day). */
const TAUNTS = ['Beat me!', 'Too slow!', 'Come and get it!', 'Your move!', 'Catch me!', 'Nice try!'];
const escSvg = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The skull flag planted on a beaten stage, flapping, with the rival's taunt in a bubble; or being yanked out. */
export function skullFlag(st: JourneyStage, f: MapFlag | null, yank: boolean): string {
  const [x, y] = posOf(st);
  const k = st.twist ? 1.22 : 1;
  const d = x > W / 2 ? 1 : -1; // the cloth flies away from the jar, on the side the star pill isn't
  const px = x + d * 40 * k;
  const top = y - 62 * k;
  const skull =
    `<circle cx="${d * 19}" cy="11" r="7" fill="${C.white}"/><rect x="${d * 19 - 4}" y="14" width="8" height="5" rx="1.5" fill="${C.white}"/>` +
    `<circle cx="${d * 19 - 2.6}" cy="10.5" r="1.9" fill="${INK}"/><circle cx="${d * 19 + 2.6}" cy="10.5" r="1.9" fill="${INK}"/>` +
    `<path d="M${d * 19 - 9},20 l18,6 M${d * 19 + 9},20 l-18,6" stroke="${C.white}" stroke-width="2.6" stroke-linecap="round"/>`;
  const cloth = `<path d="M0,0 Q${d * 20},-5 ${d * 38},1 L${d * 36},27 Q${d * 18},22 0,28 Z" fill="${INK}" stroke="${C.white}" stroke-width="2"/>`;
  let out = `<g class="${yank ? 'jyank' : 'jskull'}" style="transform-origin:${px}px ${y + 16}px">`;
  out += `<line x1="${px}" y1="${y + 16}" x2="${px}" y2="${top - 4}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
  out += `<line x1="${px}" y1="${y + 16}" x2="${px}" y2="${top - 4}" stroke="${C.orange69}" stroke-width="2.5" stroke-linecap="round"/>`;
  out += `<circle cx="${px}" cy="${top - 6}" r="4" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>`;
  out += `<g transform="translate(${px},${top})"><g class="jflap" style="transform-origin:0 14px">${cloth}${skull}</g></g></g>`;
  if (yank || !f) return out;
  // the rival's taunt: a speech bubble above the jar, its tail on the flag
  const day = Math.floor(Date.now() / 86400000);
  const taunt = f.crown ? 'Mine now! 👑' : TAUNTS[(st.index * 7 + day) % TAUNTS.length];
  const text = `${taunt} ${f.rival} ${f.rivalScore.toLocaleString('en-US')}`;
  const bw = Math.min(W - 16, 26 + text.length * 7.4);
  const bx = Math.max(8 + bw / 2, Math.min(W - 8 - bw / 2, x));
  const by = y - 92 * k; // clear of the next world's banner above a special stage
  out +=
    `<g class="jtaunt">` +
    `<path d="M${px - d * 6},${by + 13} L${px + d * 2},${top - 10} L${px + d * 10},${by + 13} Z" fill="${C.white}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    `<rect x="${bx - bw / 2}" y="${by - 16}" width="${bw}" height="30" rx="15" fill="${C.white}" stroke="${INK}" stroke-width="3"/>` +
    `<text x="${bx}" y="${by + 4}" text-anchor="middle" class="jtauntt"><tspan class="jtt">${escSvg(taunt)}</tspan> <tspan class="jtn">${escSvg(f.rival)} ${f.rivalScore.toLocaleString('en-US')}</tspan></text></g>`;
  return out;
}

/** "Next up!", hand-lettered, with a curly marker arrow into the current jar at (cx, cy). */
export function nextUp(cx: number, cy: number): string {
  const left = cx > W / 2;
  const nx = left ? cx - 160 : cx + 56;
  const ny = cy - 40;
  return (
    `<text x="${nx}" y="${ny}" class="jhand" transform="rotate(${left ? -8 : 8} ${nx} ${ny})">Next up!</text>` +
      (left
        ? `<path d="M${nx + 70},${ny + 14} C ${nx + 92},${ny + 60} ${cx - 90},${ny + 70} ${cx - 42},${cy + 6}" fill="none" stroke="${C.white}" stroke-width="4.5" stroke-linecap="round" filter="url(#jmk)"/>` +
          `<path d="M${cx - 58},${cy - 2} L${cx - 41},${cy + 7} L${cx - 50},${cy + 22}" fill="none" stroke="${C.white}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="M${nx + 40},${ny + 14} C ${nx + 20},${ny + 60} ${cx + 90},${ny + 70} ${cx + 42},${cy + 6}" fill="none" stroke="${C.white}" stroke-width="4.5" stroke-linecap="round" filter="url(#jmk)"/>` +
          `<path d="M${cx + 58},${cy - 2} L${cx + 41},${cy + 7} L${cx + 50},${cy + 22}" fill="none" stroke="${C.white}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`)
  );
}

/** The whole map as SVG markup, and where the current stage sits on it. */
export function mapSvg(p: JourneyProgress, flags: Record<string, MapFlag> = {}, yanked: string[] = []): { svg: string; height: number; focusY: number; current: number } {
  const current = nextStage(p);
  const rainbow = rainbowShown(p);
  const door = rainbow && mirrorShown(p);
  H = BAND * (JOURNEY_WORLDS + (rainbow ? 1 : 0)) + 170 + (door ? DOOR_ROOM : 0);
  const shown = rainbow ? [...JOURNEY, ...RAINBOW] : [...JOURNEY];
  const pts = shown.map(posOf);
  const parts: string[] = [
    `<defs><filter id="jmk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>`,
    ...[...THEMES, RAINBOW_THEME].map((t, w) => `<linearGradient id="jg${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.top}"/><stop offset="1" stop-color="${t.bottom}"/></linearGradient>`),
    `<linearGradient id="jrbw" x1="0" y1="0" x2="1" y2="1">${RAINBOW_COLORS.map((c, i) => `<stop offset="${(i / (RAINBOW_COLORS.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`,
    mirrorDefs(),
    '</defs>',
  ];
  if (rainbow) parts.push(rainbowBand());
  if (door) parts.push(mirrorDoorRoom());
  for (let w = 0; w < JOURNEY_WORLDS; w++) {
    const base = baseOf(w);
    const t = THEMES[w];
    parts.push(`<rect x="0" y="${base - BAND}" width="${W}" height="${BAND + 2}" fill="url(#jg${w})"/>`, motif(w, t.accent));
    parts.push(`<ellipse cx="${W / 2}" cy="${base - BAND / 2 + 10}" rx="188" ry="350" fill="${t.accent}" opacity=".13"/>`);
  }
  // the candy road: the walked part bright, the road ahead a little paler (Rainbow Ribbon's part is its own, below)
  const jn = JOURNEY.length;
  const jpts = pts.slice(0, jn);
  const jcur = Math.min(current, jn - 1);
  for (const [d, op] of [
    [road(jpts.slice(0, jcur + 1), 140), 1],
    [current < jn ? road(jpts.slice(jcur)) : '', 0.72],
  ] as const) {
    if (!d) continue;
    parts.push(
      `<g opacity="${op}"><path d="${d}" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round" filter="url(#jmk)"/>` +
        `<path d="${d}" fill="none" stroke="${C.grey98}" stroke-width="20" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="${C.pink}" stroke-width="20" stroke-dasharray="12 14"/></g>`,
    );
  }
  // the rainbow road: from 10-5 up through R-1..R-5, a ribbon of the six colors
  if (rainbow) {
    const d = road(pts.slice(jn - 1));
    parts.push(
      `<g class="jrbroad"><path d="${d}" fill="none" stroke="${INK}" stroke-width="34" stroke-linecap="round" filter="url(#jmk)"/>` +
        RAINBOW_COLORS.map((c, i) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${26 - i * 4}" stroke-linecap="round"/>`).join('') +
        `</g>`,
    );
  }
  // the mirror at the end of the rainbow (4.0+): a silver path from R-5 up to it
  if (door) {
    const [x0, y0] = pts[pts.length - 1];
    const d = road([[x0, y0], [W / 2, DOOR_Y + 120]]);
    parts.push(
      `<g class="jmdpath"><path d="${d}" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round" filter="url(#jmk)"/>` +
        `<path d="${d}" fill="none" stroke="url(#jmsv)" stroke-width="20" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="${C.indigo61}" stroke-width="20" stroke-dasharray="4 18" stroke-linecap="round" opacity=".7"/></g>`,
    );
  }
  // marker arrows halfway along each stretch, pointing the way up
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const a = (Math.atan2(0.75 * (y1 - y0), 1.5 * (x1 - x0)) * 180) / Math.PI;
    parts.push(`<path d="M-6,-8 L5,0 L-6,8" transform="translate(${(x0 + x1) / 2},${(y0 + y1) / 2}) rotate(${Math.round(a)})" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="${i <= current ? 1 : 0.7}"/>`);
  }
  for (let w = 0; w < JOURNEY_WORLDS; w++) {
    const base = baseOf(w);
    const t = THEMES[w];
    const lock = worldLock(w, p);
    const stages = JOURNEY.filter((s) => s.world === w);
    const got = stages.reduce((n, s) => n + (p[s.id]?.stars ?? 0), 0);
    if (lock) parts.push(`<rect x="0" y="${base - BAND}" width="${W}" height="${BAND}" fill="${C.bg}" opacity=".4"/>`);
    const by = base - 52;
    const tilt = w % 2 === 0 ? -1.5 : 1.5;
    parts.push(
      `<g transform="rotate(${tilt} ${W / 2} ${by})"><rect x="64" y="${by - 26}" width="${W - 128}" height="52" rx="14" fill="${INK}" stroke="${t.accent}" stroke-width="4" filter="url(#jmk)"/>` +
        `<text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${t.accent}">WORLD ${w + 1} · ${t.name.toUpperCase()}</text>` +
        `<text x="${W / 2}" y="${by + 17}" text-anchor="middle" class="jws" fill="${lock ? GOLD : C.text}">${lock ? `🔒 ${lock}` : `${WORLD_IDEAS[w]} · ${got}/${stages.length * 3} ★`}</text></g>`,
    );
    for (const st of stages) {
      const state = stateOf(st, p, current);
      parts.push(jar(st, t.accent, state));
      const [x, y] = posOf(st);
      const sx = st.twist ? x + (x > W / 2 ? -118 : 118) : x + (x > W / 2 ? 78 : -78);
      parts.push(starPill(sx, y + 4, p[st.id]?.stars ?? 0, !!p[st.id] && state !== 'locked'));
    }
  }
  if (door) parts.push(mirrorDoor(p));
  if (rainbow) {
    parts.push(rainbowBanner(p));
    for (const st of RAINBOW) {
      const state = stateOf(st, p, current);
      parts.push(jar(st, RAINBOW_THEME.accent, state));
      const [x, y] = posOf(st);
      parts.push(starPill(x + (x > W / 2 ? -118 : 118), y + 4, p[st.id]?.stars ?? 0, !!p[st.id]));
    }
  }
  // skull flags on stages where someone passed you (2.7+), and the ones you just took back, pulled out
  for (const st of shown) {
    if (flags[st.id] && (st.rainbow || worldOpen(st.world, p))) parts.push(skullFlag(st, flags[st.id], false));
    else if (yanked.includes(st.id)) parts.push(skullFlag(st, null, true));
  }
  // "Next up!": hand-lettered, with a curly marker arrow into the current jar, and your Jelly hopping on it
  const [cx, cy] = pts[current];
  parts.push(jelly(cx, cy - 64));
  parts.push(nextUp(cx, cy));
  return { svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin meet">${parts.join('')}</svg>`, height: H, focusY: cy, current };
}

/**
 * Rainbow Ribbon's band at the top of the map (3.33+): a deep violet sky with big rainbow arcs and twinkles, and its
 * banner. Drawn first, so the road and its jars sit on it.
 */
function rainbowBand(): string {
  const w = RAINBOW_WORLD;
  const base = baseOf(w);
  const t = RAINBOW_THEME;
  let out = `<g class="jrband"><rect x="0" y="${base - BAND}" width="${W}" height="${BAND + 2}" fill="url(#jg${w})"/>`;
  // big soft arcs across the band, one per color
  for (const [cy, r, op] of [[base - 140, 300, 0.22], [base - 620, 260, 0.16]] as const) {
    out += RAINBOW_COLORS.map((c, i) => `<path class="jrarc" d="M${W / 2 - (r - i * 14)},${cy} a${r - i * 14},${r - i * 14} 0 0 1 ${2 * (r - i * 14)},0" fill="none" stroke="${c}" stroke-width="12" opacity="${op}"/>`).join('');
  }
  return out + motif(w, t.accent) + '</g>';
}

/** Rainbow Ribbon's banner, drawn over its road like every world's. */
function rainbowBanner(p: JourneyProgress): string {
  const w = RAINBOW_WORLD;
  const t = RAINBOW_THEME;
  const base = baseOf(w);
  let out = '';
  const by = base - 52;
  out +=
    `<g transform="rotate(1.5 ${W / 2} ${by})"><rect x="54" y="${by - 26}" width="${W - 108}" height="52" rx="14" fill="${INK}" stroke="url(#jrbw)" stroke-width="5" filter="url(#jmk)"/>` +
    `<text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${t.accent}">SECRET WORLD · ${t.name.toUpperCase()}</text>` +
    `<text x="${W / 2}" y="${by + 17}" text-anchor="middle" class="jws" fill="${C.text}">${WORLD_IDEAS[w]} · ${rainbowStars(p)}/${RAINBOW.length * 3} ★</text></g>`;
  return out;
}

/* ---------------------------------------------------------------- Mirror Manor (4.0+) ------------------------------------------------------------ */

/** The silver of the looking-glass frames, the cool glass, and each Mirror world's sky (its Journey sky upside down). */
function mirrorDefs(): string {
  const stops = (cs: readonly string[]) => cs.map((c, i) => `<stop offset="${(i / (cs.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('');
  return (
    `<linearGradient id="jmsv" x1="0" y1="0" x2="1" y2="1">${stops(MIRROR_SILVER)}</linearGradient>` +
    `<linearGradient id="jmglass" x1="0" y1="0" x2="1" y2="1">${stops(MIRROR_GLASS)}</linearGradient>` +
    `<linearGradient id="jmiri" x1="0" y1="0" x2="1" y2="0">${stops(MIRROR_COLORS)}</linearGradient>` +
    THEMES.map((_, w) => {
      const t = mirrorTheme(w);
      return `<linearGradient id="jm${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.top}"/><stop offset="1" stop-color="${t.bottom}"/></linearGradient>`;
    }).join('')
  );
}

/** Where the magic mirror's centre sits on the Journey's map (map units from the top). */
const DOOR_Y = 175;

/** The room above Rainbow Ribbon: a moonlit lilac hall, sparkling, where the mirror hangs. */
function mirrorDoorRoom(): string {
  const r = rand(1111);
  const top = baseOf(RAINBOW_WORLD) - BAND;
  let out = `<g class="jmroom"><rect x="0" y="0" width="${W}" height="${top + 2}" fill="url(#jm9)"/>`;
  out += `<ellipse cx="${W / 2}" cy="${DOOR_Y}" rx="200" ry="170" fill="${C.indigo89}" opacity=".12"/>`;
  for (let i = 0; i < 14; i++) out += `<g class="jtwinkle" style="animation-delay:-${(r() * 3).toFixed(1)}s;transform-origin:${f1(16 + r() * (W - 32))}px ${f1(20 + r() * (top - 40))}px">${glint(16 + r() * (W - 32), 20 + r() * (top - 40), 5 + r() * 6)}</g>`;
  return out + '</g>';
}

/** A four-point mirror glint. */
function glint(x: number, y: number, s: number, fill: string = C.white): string {
  return `<path d="M${f1(x)},${f1(y - s)} Q${f1(x + s * 0.18)},${f1(y - s * 0.18)} ${f1(x + s)},${f1(y)} Q${f1(x + s * 0.18)},${f1(y + s * 0.18)} ${f1(x)},${f1(y + s)} Q${f1(x - s * 0.18)},${f1(y + s * 0.18)} ${f1(x - s)},${f1(y)} Q${f1(x - s * 0.18)},${f1(y - s * 0.18)} ${f1(x)},${f1(y - s)} Z" fill="${fill}" opacity=".8"/>`;
}

/** Your Jelly as the mirror shows it: red turned blue, looking back the other way. */
function reflectedJelly(x: number, y: number, k = 1): string {
  return (
    `<g transform="translate(${x},${y}) scale(${-k},${k})">` +
    `<path d="M-9,-14 L-6,-25 L-1,-14 L2,-28 L6,-14 L10,-24 L12,-12 Z" fill="${C.blue}" stroke="${INK}" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/>` +
    `<rect x="-19" y="-16" width="38" height="34" rx="14" fill="${C.blue}" stroke="${INK}" stroke-width="4"/>` +
    `<circle cx="-7" cy="-1" r="5" fill="${C.white}"/><circle cx="7" cy="-1" r="5" fill="${C.white}"/>` +
    `<circle cx="-6" cy="0" r="2.4" fill="${INK}"/><circle cx="8" cy="0" r="2.4" fill="${INK}"/>` +
    `<path d="M-6,8 Q0,13 6,8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/></g>`
  );
}

/**
 * The magic mirror at the end of the rainbow: a tall oval looking-glass in a silver frame with a little crown, your
 * Jelly's reflection waving from inside, and its sign. Tapping it steps through to Mirror Manor.
 */
function mirrorDoor(p: JourneyProgress): string {
  const x = W / 2;
  const y = DOOR_Y;
  const rx = 70;
  const ry = 92;
  let out = `<g class="jdoor" role="button" aria-label="Step through the mirror to ${MIRROR_NAME}">`;
  out += `<rect x="${x - 150}" y="${y - ry - 40}" width="300" height="${2 * ry + 130}" fill="transparent"/>`;
  out += `<ellipse cx="${x}" cy="${y}" rx="${rx + 30}" ry="${ry + 30}" fill="${C.indigo89}" opacity=".22" class="jpulse"/>`;
  // the frame: ink, silver, a scalloped edge of little silver beads
  out += `<g filter="url(#jmk)"><ellipse cx="${x}" cy="${y}" rx="${rx + 14}" ry="${ry + 14}" fill="${INK}"/></g>`;
  out += `<ellipse cx="${x}" cy="${y}" rx="${rx + 8}" ry="${ry + 8}" fill="url(#jmsv)" stroke="${INK}" stroke-width="3"/>`;
  for (let i = 0; i < 18; i++) {
    const a = (Math.PI * 2 * i) / 18;
    out += `<circle cx="${f1(x + (rx + 13) * Math.cos(a))}" cy="${f1(y + (ry + 13) * Math.sin(a))}" r="5" fill="url(#jmsv)" stroke="${INK}" stroke-width="2.5"/>`;
  }
  out += `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#jmglass)" stroke="${INK}" stroke-width="4"/>`;
  out += `<ellipse class="jdshine" cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#jmiri)" opacity=".28"/>`;
  out += reflectedJelly(x + 4, y + 22, 1.35);
  out += `<path d="M${x - 44},${y - 40} l30,-34 M${x - 40},${y - 14} l16,-18" stroke="${C.white}" stroke-width="6" stroke-linecap="round" opacity=".7"/>`;
  // a little crown on top, and feet below
  out += `<path d="M${x - 24},${y - ry - 12} l-6,-26 l16,12 l14,-22 l14,22 l16,-12 l-6,26 z" fill="url(#jmsv)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
  out += `<circle cx="${x}" cy="${y - ry - 30}" r="5" fill="${C.indigo61}" stroke="${INK}" stroke-width="2.5"/>`;
  out += `<path d="M${x - 40},${y + ry + 6} q-10,22 -26,24 M${x + 40},${y + ry + 6} q10,22 26,24" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`;
  out += `<path d="M${x - 40},${y + ry + 6} q-10,22 -26,24 M${x + 40},${y + ry + 6} q10,22 26,24" fill="none" stroke="${MIRROR_INK}" stroke-width="3.5" stroke-linecap="round"/>`;
  out += glint(x + 52, y - 60, 12) + glint(x - 58, y + 50, 8);
  // its sign
  const sy = y + ry + 46;
  const got = mirrorStars(p);
  out +=
    `<g transform="rotate(-2 ${x} ${sy})"><rect x="${x - 128}" y="${sy - 24}" width="256" height="50" rx="14" fill="${INK}" stroke="url(#jmsv)" stroke-width="5" filter="url(#jmk)"/>` +
    `<text x="${x}" y="${sy - 2}" text-anchor="middle" class="jwt" fill="${MIRROR_INK}">${MIRROR_NAME.toUpperCase()}</text>` +
    `<text x="${x}" y="${sy + 17}" text-anchor="middle" class="jws" fill="${C.text}">${got ? `${got}/${MIRROR.length * 3} ★ · tap to step in` : 'Tap the mirror to step through!'}</text></g>`;
  return out + '</g>';
}

/** Mirror world w's drifting decorations: glints twinkling and little hand mirrors swaying. */
function mirrorMotif(w: number, accent: string): string {
  const r = rand(w * 13 + 5);
  const u = (a: number, b: number) => a + (b - a) * r();
  const top = mTopOf(w);
  let out = '';
  for (let i = 0; i < 14; i++) {
    const x = u(16, W - 16);
    const y = u(top + 70, top + BAND - 50);
    const s = u(6, 12);
    const dl = `animation-delay:-${u(0, 9).toFixed(1)}s`;
    if (i % 3 === 0) {
      // a little hand mirror
      out +=
        `<g class="jsway" style="${dl};transform-origin:${f1(x)}px ${f1(y)}px" opacity=".42"><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s)}" ry="${f1(s * 1.3)}" fill="none" stroke="${C.white}" stroke-width="2.5"/>` +
        `<path d="M${f1(x)},${f1(y + s * 1.3)} v${f1(s * 1.1)}" stroke="${C.white}" stroke-width="3" stroke-linecap="round"/>` +
        `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s * 0.7)}" ry="${f1(s)}" fill="${accent}" opacity=".35"/></g>`;
    } else out += `<g class="jtwinkle" style="${dl};transform-origin:${f1(x)}px ${f1(y)}px">${glint(x, y, s * 0.8, i % 2 ? C.white : accent)}</g>`;
  }
  // slanted streaks of light across the band, as on a big pane of glass
  for (let i = 0; i < 3; i++) {
    const y0 = top + 120 + i * 300 + u(-30, 30);
    out += `<path d="M-20,${f1(y0 + 120)} L${W + 20},${f1(y0 - 60)} l0,${f1(u(18, 34))} L-20,${f1(y0 + 150)} Z" fill="${C.white}" opacity=".05"/>`;
  }
  return out;
}

/**
 * Mirror Manor's whole map (4.0+): the Journey's map seen in the mirror. Its ten bands run top to bottom in their
 * upside-down skies, the road zigzags the other way, every jar hangs in a looking-glass, and each world's banner
 * shows its own reflection. Same shape as mapSvg's result.
 */
export function mirrorMapSvg(p: JourneyProgress, flags: Record<string, MapFlag> = {}, yanked: string[] = []): { svg: string; height: number; focusY: number; current: number } {
  const current = nextMirror(p);
  const hall = duetShown(p);
  H = MIRROR_H + (hall ? HALL_ROOM : 0);
  const pts = MIRROR.map(posOf);
  const k0 = current - MIRROR[0].index;
  const parts: string[] = [`<defs><filter id="jmk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="11"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>${mirrorDefs()}${duetDefs()}</defs>`];
  // the hall's top: where you stepped in
  parts.push(`<rect x="0" y="0" width="${W}" height="${mTopOf(0) + 2}" fill="url(#jm0)"/>`);
  for (let w = 0; w < JOURNEY_WORLDS; w++) {
    const top = mTopOf(w);
    const t = mirrorTheme(w);
    parts.push(`<rect x="0" y="${top}" width="${W}" height="${BAND + 2}" fill="url(#jm${w})"/>`, mirrorMotif(w, t.accent));
    parts.push(`<ellipse cx="${W / 2}" cy="${top + BAND / 2 - 10}" rx="188" ry="350" fill="${t.accent}" opacity=".12"/>`);
  }
  parts.push(`<rect x="0" y="${mTopOf(JOURNEY_WORLDS)}" width="${W}" height="${H - mTopOf(JOURNEY_WORLDS)}" fill="url(#jm9)"/>`);
  if (hall) {
    // past the last jar (4.3+): the silver road runs on to a little theatre
    const [x0, y0] = pts[pts.length - 1];
    const d = road([[x0, y0], [W / 2, HALL_Y - 110]]);
    parts.push(
      `<g class="jhallroom"><rect x="0" y="${HALL_Y - 196}" width="${W}" height="${H - HALL_Y + 196}" fill="url(#jdsky)"/>` +
        `<path d="${d}" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round" filter="url(#jmk)"/>` +
        `<path d="${d}" fill="none" stroke="url(#jdgd)" stroke-width="20" stroke-linecap="round"/></g>`,
    );
  }
  // the hall's silver frame, down both edges
  for (const x of [7, W - 7]) parts.push(`<path d="M${x},0 V${H}" stroke="${INK}" stroke-width="12" filter="url(#jmk)"/><path d="M${x},0 V${H}" stroke="url(#jmsv)" stroke-width="6"/>`);
  // the silver road: the walked part bright, the road ahead paler; it comes in from the top
  const cur = Math.max(0, k0);
  for (const [d, op] of [
    [road(pts.slice(0, cur + 1), -mTopOf(0) - 60), 1],
    [cur < pts.length - 1 ? road(pts.slice(cur)) : '', 0.72],
  ] as const) {
    if (!d) continue;
    parts.push(
      `<g opacity="${op}"><path d="${d}" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round" filter="url(#jmk)"/>` +
        `<path d="${d}" fill="none" stroke="url(#jmsv)" stroke-width="20" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="${C.indigo61}" stroke-width="20" stroke-dasharray="12 14" opacity=".75"/></g>`,
    );
  }
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const a = (Math.atan2(0.75 * (y1 - y0), 1.5 * (x1 - x0)) * 180) / Math.PI;
    parts.push(`<path d="M-6,-8 L5,0 L-6,8" transform="translate(${(x0 + x1) / 2},${(y0 + y1) / 2}) rotate(${Math.round(a)})" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="${i <= cur ? 1 : 0.7}"/>`);
  }
  for (let w = 0; w < JOURNEY_WORLDS; w++) {
    const top = mTopOf(w);
    const t = mirrorTheme(w);
    const lock = mirrorLock(w, p);
    const stages = MIRROR.filter((s) => s.world === w);
    const got = stages.reduce((n, s) => n + (p[s.id]?.stars ?? 0), 0);
    if (lock) parts.push(`<rect x="0" y="${top}" width="${W}" height="${BAND}" fill="${C.bg}" opacity=".4"/>`);
    const by = top + 52;
    const tilt = w % 2 === 0 ? 1.5 : -1.5;
    const title = `MIRROR ${w + 1} · ${t.name.toUpperCase()}`;
    // the banner, and under it its reflection, upside down and fading
    parts.push(
      `<g transform="rotate(${tilt} ${W / 2} ${by})">` +
        `<g opacity=".2" transform="matrix(1,0,0,-1,0,${2 * (by + 30)})"><text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${t.accent}">${title}</text></g>` +
        `<rect x="64" y="${by - 26}" width="${W - 128}" height="52" rx="14" fill="${INK}" stroke="url(#jmsv)" stroke-width="5" filter="url(#jmk)"/>` +
        `<text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${t.accent}">${title}</text>` +
        `<text x="${W / 2}" y="${by + 17}" text-anchor="middle" class="jws" fill="${lock ? MIRROR_INK : C.text}">${lock ? `🔒 ${lock}` : `${WORLD_IDEAS[w]} · ${got}/${stages.length * 3} ★`}</text></g>`,
    );
    for (const st of stages) {
      const state = stateOf(st, p, current);
      parts.push(jar(st, t.accent, state));
      const [x, y] = posOf(st);
      const sx = st.twist ? x + (x > W / 2 ? -118 : 118) : x + (x > W / 2 ? 78 : -78);
      parts.push(starPill(sx, y + 4, p[st.id]?.stars ?? 0, !!p[st.id] && state !== 'locked'));
    }
  }
  for (const st of MIRROR) {
    if (flags[st.id] && mirrorWorldOpen(st.world, p)) parts.push(skullFlag(st, flags[st.id], false));
    else if (yanked.includes(st.id)) parts.push(skullFlag(st, null, true));
  }
  if (hall) parts.push(hallDoor(p));
  // "Next up!" and your reflection hopping on the current jar
  const [cx, cy] = posOf(MIRROR[Math.max(0, k0)]);
  parts.push(`<g transform="translate(0,${cy - 64})"><g class="jhop">${reflectedJelly(cx, 0)}</g></g>`);
  parts.push(nextUp(cx, cy));
  return { svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin meet" class="jmirror">${parts.join('')}</svg>`, height: H, focusY: cy, current };
}

/* ---------------------------------------------------------------- Duet Hall (4.3+) ------------------------------------------------------------ */

/** Room below Mirror Manor's last band for the theatre, and where its stage's middle sits. */
const HALL_ROOM = 400;
const HALL_Y = MIRROR_H + 130;
/** Where the theatre stands on Mirror Manor's map (map units), for the reveal's scroll. */
export const hallY = HALL_Y;

function duetDefs(): string {
  const stops = (cs: readonly string[]) => cs.map((c, i) => `<stop offset="${(i / (cs.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('');
  return (
    `<linearGradient id="jdgd" x1="0" y1="0" x2="1" y2="1">${stops(DUET_GOLD)}</linearGradient>` +
    `<linearGradient id="jdsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${DUET_THEME.top}"/><stop offset="1" stop-color="${DUET_THEME.bottom}"/></linearGradient>` +
    `<linearGradient id="jdcur" x1="0" y1="0" x2="1" y2="0">${stops([C.rose44, C.red50, C.rose44, C.red50, C.rose44])}</linearGradient>`
  );
}

/** One velvet curtain, gathered to its side with a gold tie. `d` 1: hangs on the left, -1: on the right. */
function curtain(x: number, y: number, w: number, h: number, d: 1 | -1): string {
  const X = (k: number) => f1(x + d * w * k);
  return (
    `<path d="M${X(0)},${y} L${X(1)},${y} Q${X(0.95)},${y + h * 0.42} ${X(0.36)},${y + h * 0.6} Q${X(0.6)},${y + h * 0.8} ${X(0.5)},${y + h} L${X(0)},${y + h} Z" fill="url(#jdcur)" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>` +
    `<path d="M${X(0)},${y + h * 0.58} L${X(0.4)},${y + h * 0.6}" stroke="${GOLD}" stroke-width="6" stroke-linecap="round"/>`
  );
}

/** The two of you on stage: your Jelly and its reflection, hopping in turn. */
function pair(x: number, y: number, k = 1): string {
  return `<g transform="translate(${x},${y}) scale(${k})">${jelly(-27, 0)}<g transform="translate(27,0)"><g class="jhop" style="animation-delay:-.35s">${reflectedJelly(0, 0)}</g></g></g>`;
}

/** The little theatre at the foot of Mirror Manor: your reflection has stepped out of the glass. Tap it to go in. */
function hallDoor(p: JourneyProgress): string {
  const x = W / 2;
  const y = HALL_Y;
  const got = duetStars(p);
  const sy = y + 138;
  return (
    `<g class="jhall" role="button" aria-label="Go in to ${DUET_NAME}"><rect x="${x - 150}" y="${y - 110}" width="300" height="290" fill="transparent"/>` +
    `<g filter="url(#jmk)"><path d="M${x - 132},${y + 98} V${y - 30} Q${x - 132},${y - 104} ${x},${y - 104} Q${x + 132},${y - 104} ${x + 132},${y - 30} V${y + 98} Z" fill="url(#jdgd)" stroke="${INK}" stroke-width="6"/></g>` +
    `<path d="M${x - 116},${y + 84} V${y - 26} Q${x - 116},${y - 88} ${x},${y - 88} Q${x + 116},${y - 88} ${x + 116},${y - 26} V${y + 84} Z" fill="${DUET_THEME.bottom}" stroke="${INK}" stroke-width="4"/>` +
    `<path d="M${x - 50},${y - 80} L${x - 84},${y + 82} H${x + 10} Z" fill="${C.red}" opacity=".3"/><path d="M${x + 50},${y - 80} L${x + 84},${y + 82} H${x - 10} Z" fill="${C.blue}" opacity=".3"/>` +
    pair(x, y + 46, 1.3) +
    curtain(x - 114, y - 50, 62, 134, 1) +
    curtain(x + 114, y - 50, 62, 134, -1) +
    Array.from({ length: 9 }, (_, i) => `<circle class="jtwinkle" style="animation-delay:-${(i * 0.3).toFixed(1)}s" cx="${x - 104 + i * 26}" cy="${y + 91}" r="5" fill="${C.gold97}" stroke="${INK}" stroke-width="2.5"/>`).join('') +
    `<g transform="rotate(-2 ${x} ${sy})"><rect x="${x - 128}" y="${sy - 24}" width="256" height="50" rx="14" fill="${INK}" stroke="url(#jdgd)" stroke-width="5" filter="url(#jmk)"/>` +
    `<text x="${x}" y="${sy - 2}" text-anchor="middle" class="jwt" fill="${DUET_INK}">${DUET_NAME.toUpperCase()}</text>` +
    `<text x="${x}" y="${sy + 17}" text-anchor="middle" class="jws" fill="${C.text}">${got ? `${got}/${DUET.length * 3} ★ · tap to go in` : 'Your reflection wants to play!'}</text></g></g>`
  );
}

/** Duet Hall's whole map (4.3+). Same shape as mapSvg's result. */
export function duetMapSvg(p: JourneyProgress, flags: Record<string, MapFlag> = {}, yanked: string[] = []): { svg: string; height: number; focusY: number; current: number } {
  const current = nextDuet(p);
  H = DUET_H;
  const cur = current - DUET[0].index;
  const pts = DUET.map(posOf);
  const parts: string[] = [
    `<defs><filter id="jmk" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="5"/><feDisplacementMap in="SourceGraphic" scale="3.2"/></filter>${duetDefs()}${mirrorDefs()}</defs>`,
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#jdsky)"/>`,
  ];
  // two spotlights, swaying: red for you, blue for your reflection
  for (const [x, col, dl] of [[70, C.red, 0], [W - 70, C.blue, 3]] as const)
    for (let y = 0; y < H; y += 620) parts.push(`<g class="jsway" style="animation-delay:-${dl}s;transform-origin:${x}px ${y}px"><path d="M${x - 14},${y} h28 L${W / 2 + (x < W / 2 ? 150 : 20)},${y + 560} H${W / 2 - (x < W / 2 ? 20 : 150)} Z" fill="${col}" opacity=".13"/></g>`);
  // music notes and hearts drifting up from the footlights
  const r = rand(77);
  for (let i = 0; i < 30; i++) {
    const x = 34 + r() * (W - 68);
    const y = 60 + r() * (H - 200);
    const col = DUET_COLORS[i % DUET_COLORS.length];
    const s = 0.7 + r() * 0.6;
    const art = i % 3
      ? `<path d="M-4,8 v-20 l13,-4 v19" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="-8" cy="8" rx="5" ry="4" fill="${col}"/><ellipse cx="5" cy="4" rx="5" ry="4" fill="${col}"/>`
      : `<path d="M0,10 C-15,-1 -8,-13 0,-5 C8,-13 15,-1 0,10 Z" fill="${col}"/>`;
    parts.push(`<g transform="translate(${f1(x)},${f1(y)}) scale(${s.toFixed(2)})" opacity=".34"><g class="jdrift" style="animation-delay:-${(r() * 9).toFixed(1)}s">${art}</g></g>`);
  }
  // velvet curtains down both sides, and the stage's gold edge
  for (const [x, d] of [[0, 1], [W, -1]] as const) {
    let e = `M${x},0 `;
    for (let y = 0; y < H; y += 90) e += `Q${x + d * 34},${y + 45} ${x + d * 20},${y + 90} `;
    parts.push(`<path d="${e}L${x},${H} Z" fill="url(#jdcur)" stroke="${INK}" stroke-width="4"/>`);
  }
  // the road: gold, the walked part bright
  for (const [d, op] of [
    [road(pts.slice(0, cur + 1), 150), 1],
    [cur < pts.length - 1 ? road(pts.slice(cur)) : '', 0.6],
  ] as const) {
    if (!d) continue;
    parts.push(
      `<g opacity="${op}"><path d="${d}" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round" filter="url(#jmk)"/>` +
        `<path d="${d}" fill="none" stroke="${C.red}" stroke-width="20" stroke-linecap="round"/>` +
        `<path d="${d}" fill="none" stroke="${C.blue}" stroke-width="20" stroke-dasharray="14 14"/>` +
        `<path d="${d}" fill="none" stroke="${C.gold90}" stroke-width="4" stroke-linecap="round" opacity=".8"/></g>`,
    );
  }
  // the banner over the footlights, the two of you beside it
  const by = H - 92;
  parts.push(
    `<g transform="rotate(-1.5 ${W / 2} ${by})"><rect x="54" y="${by - 26}" width="${W - 108}" height="52" rx="14" fill="${INK}" stroke="url(#jdgd)" stroke-width="5" filter="url(#jmk)"/>` +
      `<text x="${W / 2}" y="${by - 3}" text-anchor="middle" class="jwt" fill="${DUET_INK}">${DUET_NAME.toUpperCase()}</text>` +
      `<text x="${W / 2}" y="${by + 17}" text-anchor="middle" class="jws" fill="${C.text}">${WORLD_IDEAS[DUET[0].world]} · ${duetStars(p)}/${DUET.length * 3} ★</text></g>`,
  );
  for (let i = 0; i < 12; i++) parts.push(`<circle class="jtwinkle" style="animation-delay:-${(i * 0.25).toFixed(2)}s" cx="${28 + i * 32.4}" cy="${H - 26}" r="8" fill="${C.gold97}" stroke="${INK}" stroke-width="3"/>`);
  for (const st of DUET) {
    parts.push(jar(st, DUET_THEME.accent, stateOf(st, p, current)));
    const [x, y] = posOf(st);
    if (st.twist) parts.push(starPill(x, y + 78, p[st.id]?.stars ?? 0, !!p[st.id]));
    else {
      parts.push(starPill(x + (x > W / 2 ? -92 : 100), y + 4, p[st.id]?.stars ?? 0, !!p[st.id]));
      parts.push(`<text x="${x}" y="${y + 50}" text-anchor="middle" class="jws" fill="${DUET_INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${st.duet!.name}</text>`);
    }
    if (flags[st.id] && stageOpen(st.index, p)) parts.push(skullFlag(st, flags[st.id], false));
    else if (yanked.includes(st.id)) parts.push(skullFlag(st, null, true));
  }
  const [cx, cy] = pts[Math.max(0, cur)];
  parts.push(pair(cx, cy - (DUET[cur]?.twist ? 84 : 72), 0.8));
  return { svg: `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin meet" class="jduet">${parts.join('')}</svg>`, height: H, focusY: cy, current };
}

/** Where the mirror hangs on the Journey's map (map units), for the reveal's scroll. */
export const doorY = DOOR_Y;

/** Where a stage's jar sits down the map (map units). */
export const stageY = (st: JourneyStage): number => posOf(st)[1];
