/**
 * The game's own pictures (3.0): ink-outlined icons drawn like the Journey map, and the Jellies themselves in a
 * few moods. They replace the menus' emoji, which looked different on every phone and clashed with the art.
 *
 * Every icon is an inline SVG string on a 28 × 28 grid (`icon('note')`), and every Jelly on a 48 × 48 grid
 * (`jelly(C.red, 'sleepy')`). They carry their own colours (from tokens.ts) and a 2.5px ink line.
 */
import { C } from '../tokens';
import { RAINBOW_COLORS } from './stages';

const INK = C.ink;
const W = C.white;
const S = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`;

export type Mood = 'awake' | 'sleepy' | 'run' | 'patch' | 'wow' | 'grin';

const EYES: Record<Mood, string> = {
  awake: `<circle cx="-7" cy="0" r="5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="7" cy="0" r="5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="-6" cy="1" r="2.3" fill="${INK}"/><circle cx="8" cy="1" r="2.3" fill="${INK}"/><path d="M-4 8 q4 4 8 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
  grin: `<path d="M-11 1 a4 4 0 0 1 8 0 M3 1 a4 4 0 0 1 8 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><path d="M-6 5 q6 8 12 0z" fill="${INK}"/>`,
  sleepy: `<path d="M-11 1 q4 3 8 0 M3 1 q4 3 8 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="0" cy="8" rx="2" ry="1.6" fill="${INK}"/>`,
  run: `<circle cx="-5" cy="-1" r="5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="9" cy="-1" r="5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="-3" cy="-1" r="2.3" fill="${INK}"/><circle cx="11" cy="-1" r="2.3" fill="${INK}"/><path d="M0 7 q5 5 10 0 z" fill="${INK}"/>`,
  wow: `<circle cx="-7" cy="-1" r="5.5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="7" cy="-1" r="5.5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="-7" cy="-1" r="1.8" fill="${INK}"/><circle cx="7" cy="-1" r="1.8" fill="${INK}"/><ellipse cx="0" cy="9" rx="3" ry="3.5" fill="${INK}"/>`,
  patch: `<circle cx="7" cy="0" r="5" fill="${W}" stroke="${INK}" stroke-width="2"/><circle cx="7" cy="1" r="2.3" fill="${INK}"/><path d="M-15 -9 L15 -5" stroke="${INK}" stroke-width="2"/><ellipse cx="-7" cy="0" rx="6" ry="5" fill="${INK}"/><path d="M-5 9 q5 -3 9 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
};

/** A Jelly's body and face, centred on 0,0 (for use inside another SVG). `extra` is drawn behind it. */
export function jellyG(color: string, mood: Mood = 'awake', extra = '', over = ''): string {
  return `<g>${extra}<rect x="-19" y="-17" width="38" height="34" rx="14" fill="${color}" stroke="${INK}" stroke-width="3"/><rect x="-12" y="-12" width="12" height="5" rx="2.5" fill="${W}" opacity=".55"/>${EYES[mood]}${over}</g>`;
}

/** Extras: things a Jelly can wear or do. */
export const WEAR = {
  zz: `<text x="13" y="-17" font-family="Fredoka, sans-serif" font-weight="700" font-size="11" fill="${INK}">z</text>`,
  bounce: `<path d="M-22 -14 l-3 -4 M22 -14 l3 -4 M0 -21 v-3" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`,
  speed: `<path d="M-30 -6 h-8 M-28 2 h-10 M-30 10 h-6" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  phones: `<path d="M-20 -4 a20 20 0 0 1 40 0" fill="none" stroke="${INK}" stroke-width="3.5"/><rect x="-25" y="-6" width="8" height="13" rx="3" fill="${C.blue}" stroke="${INK}" stroke-width="2.5"/><rect x="17" y="-6" width="8" height="13" rx="3" fill="${C.blue}" stroke="${INK}" stroke-width="2.5"/>`,
  crown: `<path d="M-12 -16 l-2 -11 l7 6 l7 -9 l7 9 l7 -6 l-2 11z" fill="${C.gold}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`,
  // a chef's hat (4.4+): three puffs over a band
  chef: `<path d="M-11 -15 v-7 a7 7 0 0 1 1 -13 a9 8 0 0 1 20 0 a7 7 0 0 1 1 13 v7 q-11 4 -22 0z" fill="${C.white}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M-11 -20 q11 4 22 0" fill="none" stroke="${INK}" stroke-width="1.8"/>`,
};

/** A whole Jelly as its own SVG. */
export function jelly(color: string, mood: Mood = 'awake', extra = '', cls = 'jic', over = ''): string {
  return `<svg class="${cls}" viewBox="-24 -26 48 50" aria-hidden="true">${jellyG(color, mood, extra, over)}</svg>`;
}

/** The on/off switch (3.0): a Jelly asleep (off) or awake and bouncing (on). Both are drawn; CSS shows one. */
export function jellySwitch(color: string): string {
  return `<svg class="jsw" viewBox="-24 -24 48 46" aria-hidden="true"><g class="jsw-on">${jellyG(color, 'awake', WEAR.bounce)}</g><g class="jsw-off">${jellyG(C.sleep, 'sleepy', WEAR.zz)}</g></svg>`;
}

const ICONS = {
  chef: `<path d="M7 24 v-7 a6 6 0 0 1 -1 -11 a8.5 6.5 0 0 1 16 0 a6 6 0 0 1 -1 11 v7z" fill="${W}" ${S}/><path d="M7 19.5 h14 M12 16 v-3 M16 16 v-3" fill="none" ${S}/>`,
  taffy: `<path d="M6 14 C10 9 12 17 14 14 S18 11 22 14" fill="none" stroke="${C.ink}" stroke-width="9" stroke-linecap="round"/><path d="M6 14 C10 9 12 17 14 14 S18 11 22 14" fill="none" stroke="${C.pink}" stroke-width="5" stroke-linecap="round"/><circle cx="5" cy="14" r="4.5" fill="${C.red}" ${S}/><circle cx="23" cy="14" r="4.5" fill="${C.blue}" ${S}/>`,
  syrup: `<path d="M14 3 C18 9 22 12 22 17 a8 8 0 0 1 -16 0 C6 12 10 9 14 3z" fill="${C.gold}" ${S}/><path d="M10 17 a4 4 0 0 0 3 4" fill="none" stroke="${W}" stroke-width="2" stroke-linecap="round"/>`,
  choco: `<path d="M3 9 q5.5 -5 11 0 t11 0 v13 h-22z" fill="${C.orange45}" ${S}/><path d="M9 17 h9 m-4 -4 l4 4 l-4 4" fill="none" stroke="${W}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  rope: `<circle cx="14" cy="14" r="9" fill="${C.red}" ${S}/><path d="M5 11 q9 6 18 0 M5 18 q9 -6 18 0" fill="none" stroke="${C.ink}" stroke-width="3.6" stroke-linecap="round"/>`,
  bowl: `<circle cx="11" cy="17" r="8.5" fill="${C.blue}" ${S}/><path d="M2.5 17 q4 -6 8.5 0 t8.5 0" fill="none" stroke="${W}" stroke-width="2.6"/><path d="M22 4 q4 0 2.6 5 q-.6 3 1 7 q1.4 6 -1.6 8 h-4 q-3 -2 -1.6 -8 q1.6 -4 1 -7 q-1.4 -5 2.6 -5z" fill="${W}" ${S}/>`,
  shakejar: `<rect x="6" y="8" width="16" height="17" rx="5" fill="${C.pink}" ${S}/><rect x="8" y="3" width="12" height="5" rx="2" fill="${C.gold}" ${S}/><path d="M2.5 11 v7 M25.5 11 v7" ${S}/>`,
  gift: `<rect x="4" y="12" width="20" height="13" rx="2" fill="${C.pink}" ${S}/><rect x="2.5" y="8" width="23" height="6" rx="2" fill="${C.red}" ${S}/><path d="M14 8 v17" stroke="${C.gold}" stroke-width="4"/><path d="M14 8 C8 8 6 2 10 2 C13 2 14 6 14 8 C14 6 15 2 18 2 C22 2 20 8 14 8z" fill="${C.gold}" ${S}/>`,
  note: `<path d="M10 22 V6 l12 -3 v15" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="7" cy="22" rx="5" ry="4" fill="${C.pink}" ${S}/><ellipse cx="19" cy="19" rx="5" ry="4" fill="${C.pink}" ${S}/>`,
  flame: `<path d="M14 3 C20 10 24 13 24 19 a10 9 0 0 1 -20 0 c0 -5 3 -7 5 -10 c1 3 2 4 4 5 c0 -4 0 -7 1 -11z" fill="${C.orange66}" ${S}/><path d="M14 15 c3 3 5 4 5 7 a5 4 0 0 1 -10 0 c0 -2 2 -3 2 -5 c1 1 2 1 3 -2z" fill="${C.yellow}"/>`,
  speaker: `<path d="M4 11 h6 l7 -6 v18 l-7 -6 h-6z" fill="${C.mint}" ${S}/><path d="M20 10 q3 4 0 8 M23 7 q6 7 0 14" fill="none" ${S}/>`,
  mute: `<path d="M4 11 h6 l7 -6 v18 l-7 -6 h-6z" fill="${C.mint}" ${S}/><path d="M3 3 L25 25" stroke="${C.red}" stroke-width="3.5" stroke-linecap="round"/>`,
  voice: `<path d="M4 6 h20 a2 2 0 0 1 2 2 v10 a2 2 0 0 1 -2 2 h-12 l-6 5 v-5 h-2 a2 2 0 0 1 -2 -2 v-10 a2 2 0 0 1 2 -2z" fill="${C.gold}" ${S}/><path d="M9 13 h1 M14 13 h1 M19 13 h1" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  buzz: `<rect x="9" y="4" width="11" height="20" rx="3" fill="${C.blue}" ${S}/><path d="M4 9 l-2 3 l2 3 M25 9 l2 3 l-2 3" fill="none" ${S}/>`,
  ghost: `<rect x="6" y="3" width="16" height="10" rx="5" fill="${C.red}" ${S}/><rect x="6" y="15" width="16" height="10" rx="5" fill="none" stroke="${INK}" stroke-width="2.2" stroke-dasharray="3 3"/>`,
  flick: `<path d="M14 3 v18 m-6 -6 l6 7 l6 -7" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 4 l3 3 M22 4 l-3 3" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  hold: `<circle cx="14" cy="15" r="9" fill="${C.blue77}" ${S}/><path d="M10 13 l4 4 l4 -4" fill="none" ${S}/><path d="M14 2 v3 M5 5 l2 2 M23 5 l-2 2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  pad: `<rect x="3" y="7" width="22" height="15" rx="7" fill="${C.plum80}" ${S}/><path d="M8 14.5 h6 M11 11.5 v6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><circle cx="19" cy="12.5" r="1.8" fill="${INK}"/><circle cx="21" cy="16.5" r="1.8" fill="${INK}"/>`,
  hand: `<path d="M9 24 q-4 -3 -4 -9 v-2 a2 2 0 0 1 4 0 v1 v-8 a2 2 0 0 1 4 0 v6 v-8 a2 2 0 0 1 4 0 v8 v-6 a2 2 0 0 1 4 0 v12 q0 6 -7 6z" fill="${C.gold}" ${S}/>`,
  globe: `<circle cx="14" cy="14" r="10.5" fill="${C.blue77}" ${S}/><path d="M8 8 q4 2 3 6 q-1 3 2 5 M18 5 q-2 4 2 6 q3 1 4 4" fill="${C.mint}" ${S}/>`,
  play: `<path d="M8 5 l14 9 l-14 9z" fill="${W}" ${S}/>`,
  retry: `<path d="M21 9 a9 9 0 1 0 2 8" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><path d="M23 3 v7 h-7" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  map: `<path d="M3 7 l7 -3 l8 3 l7 -3 v17 l-7 3 l-8 -3 l-7 3z" fill="${C.mint}" ${S}/><path d="M10 4 v17 M18 7 v17" stroke="${INK}" stroke-width="2"/>`,
  book: `<path d="M14 7 q-5 -3 -11 -1 v16 q6 -2 11 1 q5 -3 11 -1 v-16 q-6 -2 -11 1z" fill="${C.gold}" ${S}/><path d="M14 7 v16" stroke="${INK}" stroke-width="2"/>`,
  share: `<path d="M5 13 v9 a2 2 0 0 0 2 2 h14 a2 2 0 0 0 2 -2 v-9" fill="none" ${S}/><path d="M14 17 V4 m-5 5 l5 -5 l5 5" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  save: `<path d="M5 4 h14 l4 4 v15 a1 1 0 0 1 -1 1 h-17 a1 1 0 0 1 -1 -1 v-18 a1 1 0 0 1 1 -1z" fill="${C.blue77}" ${S}/><rect x="9" y="4" width="9" height="6" fill="${W}" ${S}/><rect x="8" y="15" width="12" height="9" fill="${W}" ${S}/>`,
  stop: `<rect x="5" y="5" width="18" height="18" rx="4" fill="${C.red}" ${S}/>`,
  crown: `<path d="M4 21 l-1 -13 l6 5 l5 -8 l5 8 l6 -5 l-1 13z" fill="${C.gold}" ${S}/><circle cx="14" cy="16" r="2" fill="${C.red}"/>`,
  flag: `<path d="M7 25 V4" ${S}/><path d="M7 5 h15 l-4 5 l4 5 h-15z" fill="${C.red}" ${S}/>`,
  start: `<path d="M7 25 V4" ${S}/><path d="M7 5 h16 v10 h-16z" fill="${W}" ${S}/><path d="M7 5 h4 v5 h-4z M15 5 h4 v5 h-4z M11 10 h4 v5 h-4z M19 10 h4 v5 h-4z" fill="${INK}"/>`,
  lock: `<rect x="5" y="12" width="18" height="13" rx="3" fill="${C.gold}" ${S}/><path d="M9 12 v-3 a5 5 0 0 1 10 0 v3" fill="none" stroke="${INK}" stroke-width="3"/>`,
  candy: `<path d="M3 9 l5 3 l-5 4z M25 9 l-5 3 l5 4z" fill="${C.pink}" ${S}/><circle cx="14" cy="12.5" r="7" fill="${C.red}" ${S}/><path d="M10 10 q4 -3 8 2" fill="none" stroke="${W}" stroke-width="2" stroke-linecap="round"/>`,
  chain: `<rect x="2" y="9" width="13" height="10" rx="5" fill="none" stroke="${INK}" stroke-width="3"/><rect x="13" y="9" width="13" height="10" rx="5" fill="${C.yellow}" fill-opacity=".001" stroke="${C.blue}" stroke-width="3"/>`,
  bolt: `<path d="M16 2 l-10 14 h7 l-2 10 l11 -15 h-7z" fill="${C.yellow}" ${S}/>`,
  boom: `<path d="M14 2 l3 6 l7 -2 l-3 6 l6 3 l-7 2 l2 7 l-7 -4 l-4 6 l-1 -7 l-7 0 l5 -5 l-4 -6 l7 1z" fill="${C.orange66}" ${S}/><circle cx="14" cy="14" r="3.5" fill="${C.yellow}"/>`,
  balloon: `<ellipse cx="14" cy="11" rx="8" ry="9" fill="${C.pink}" ${S}/><path d="M14 20 q-2 3 1 7" fill="none" stroke="${INK}" stroke-width="2"/><path d="M10 7 q2 -2 4 -1" fill="none" stroke="${W}" stroke-width="2" stroke-linecap="round"/>`,
  /** A tap: a fingertip dot with two ripples (3.1: the home tip). */
  tap: `<circle cx="14" cy="16" r="5" fill="${C.pink}" ${S}/><path d="M6.5 10.5 a9 9 0 0 1 15 0 M3 7 a13.5 13.5 0 0 1 22 0" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  target: `<circle cx="14" cy="14" r="11" fill="${C.red}" ${S}/><circle cx="14" cy="14" r="7" fill="${W}" ${S}/><circle cx="14" cy="14" r="3" fill="${C.red}" ${S}/>`,
  sparkle: `<path d="M12 3 q1 7 8 8 q-7 1 -8 8 q-1 -7 -8 -8 q7 -1 8 -8z" fill="${C.mint}" ${S}/><path d="M22 16 q.5 3 3.5 3.5 q-3 .5 -3.5 3.5 q-.5 -3 -3.5 -3.5 q3 -.5 3.5 -3.5z" fill="${C.yellow}" ${S}/>`,
  star: `<path d="M14 2.5 L17.3 10 L25 10.6 L19 15.6 L21 23.5 L14 19 L7 23.5 L9 15.6 L3 10.6 L10.7 10Z" fill="${C.gold}" ${S}/>`,
  // the stage twists
  castle: `<path d="M4 25 V10 h4 v3 h3 v-3 h6 v3 h3 v-3 h4 v15z" fill="${C.pink}" ${S}/><path d="M11 25 v-6 a3 3 0 0 1 6 0 v6" fill="${INK}"/>`,
  paint: `<path d="M14 3 a11 10 0 1 0 0 21 c2 0 2 -2 1 -3 c-1 -2 0 -3 2 -3 h3 a4 4 0 0 0 4 -4 c0 -6 -5 -11 -10 -11z" fill="${C.cream}" ${S}/><circle cx="8" cy="12" r="2.4" fill="${C.red}"/><circle cx="12" cy="7.5" r="2.4" fill="${C.yellow}"/><circle cx="18" cy="8" r="2.4" fill="${C.blue}"/>`,
  tower: `<path d="M10 25 l1 -15 h6 l1 15z" fill="${C.blue77}" ${S}/><path d="M9 10 l5 -7 l5 7z" fill="${C.red}" ${S}/>`,
  wind: `<path d="M3 10 h14 a3.5 3.5 0 1 0 -3.5 -3.5 M3 16 h19 a3.5 3.5 0 1 1 -3.5 3.5 M3 22 h8" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
  heart: `<path d="M14 24 C4 17 2 12 4 8 a5.5 5.5 0 0 1 10 -1 a5.5 5.5 0 0 1 10 1 c2 4 0 9 -10 16z" fill="${C.pink}" ${S}/>`,
  moon: `<path d="M18 3 a11 11 0 1 0 7 17 a9 9 0 0 1 -7 -17z" fill="${C.gold}" ${S}/>`,
  firework: `<path d="M14 2 v6 M14 20 v6 M2 14 h6 M20 14 h6 M5.5 5.5 l4 4 M18.5 18.5 l4 4 M5.5 22.5 l4 -4 M18.5 9.5 l4 -4" stroke="${C.red}" stroke-width="3" stroke-linecap="round"/><circle cx="14" cy="14" r="3.5" fill="${C.yellow}" ${S}/>`,
  // Rainbow Ribbon (3.33+)
  rainbow: `<path d="M3 21 a11 11 0 0 1 22 0" fill="none" stroke="${RAINBOW_COLORS[0]}" stroke-width="3"/><path d="M6.5 21 a7.5 7.5 0 0 1 15 0" fill="none" stroke="${RAINBOW_COLORS[2]}" stroke-width="3"/><path d="M10 21 a4 4 0 0 1 8 0" fill="none" stroke="${RAINBOW_COLORS[4]}" stroke-width="3"/><path d="M1.5 21 h25" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`,
  budget: `<rect x="4" y="5" width="20" height="18" rx="4" fill="${W}" ${S}/><path d="M9 11 h10 M9 16 h6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="19" r="5" fill="${C.red}" ${S}/><path d="M20 16.5 v3 l1.6 1" fill="none" stroke="${W}" stroke-width="1.8" stroke-linecap="round"/>`,
  chameleon: `<circle cx="9" cy="10" r="5.5" fill="${C.red}" ${S}/><circle cx="19" cy="10" r="5.5" fill="${C.blue}" ${S}/><circle cx="14" cy="19" r="5.5" fill="${C.yellow}" ${S}/><path d="M12 6 q2 -3 4 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  relay: `<rect x="2" y="9" width="7" height="14" rx="2" fill="${C.pink}" ${S}/><rect x="10.5" y="7" width="7" height="16" rx="2" fill="${C.mint}" ${S}/><rect x="19" y="5" width="7" height="18" rx="2" fill="${C.gold}" ${S}/>`,
} as const;

export type IconName = keyof typeof ICONS;

/** One icon as its own SVG. */
export function icon(name: IconName, cls = 'ic'): string {
  return `<svg class="${cls}" viewBox="0 0 28 28" aria-hidden="true">${ICONS[name]}</svg>`;
}

/** The speeds, as Jellies: sleepy, awake, running. */
export function speedJelly(sp: 'low' | 'med' | 'hi', cls = 'jic'): string {
  return sp === 'low' ? jelly(C.blue, 'sleepy', WEAR.zz, cls) : sp === 'med' ? jelly(C.yellow, 'awake', '', cls) : jelly(C.red, 'run', WEAR.speed, cls);
}
