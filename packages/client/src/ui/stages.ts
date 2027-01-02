/**
 * The ten stage themes. Display level n (1-based) uses theme ((n-1) mod 10).
 * Hues walk gradually round the color wheel (sky → sea → meadow → lime → citrus → berry → candy → grape → night → galaxy)
 * and get a touch darker each step, so every level looks clearly new but never jumps; after 10 it wraps to a bright morning.
 */
import { jellyCount, levelSpeedFactor, maxJellyRow } from '@jelly/core';

export interface Theme {
  name: string;
  /** Gradient top → bottom. */
  top: string;
  bottom: string;
  /** Rim, card and highlight color. */
  accent: string;
  /** Tiled SVG motif that drifts behind the jar. */
  motif: string;
  /** Music key offset in semitones. */
  key: number;
  /** A full CSS background in place of the top → bottom gradient (Rainbow Ribbon). */
  sky?: string;
}

const svg = (body: string, size = 120) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>${body}</svg>`)}")`;

const a = (c: string, o: number) => `fill='${c}' fill-opacity='${o}'`;

const MOTIFS = {
  clouds: svg(
    `<g ${a('#fff', 0.13)}><circle cx='30' cy='38' r='11'/><circle cx='44' cy='32' r='14'/><circle cx='58' cy='39' r='10'/><rect x='22' y='38' width='44' height='10' rx='5'/></g>` +
      `<g ${a('#fff', 0.08)}><circle cx='86' cy='92' r='7'/><circle cx='96' cy='88' r='9'/><circle cx='105' cy='93' r='6'/><rect x='80' y='92' width='30' height='7' rx='3.5'/></g>`,
  ),
  bubbles: svg(
    `<g fill='none' stroke='#fff' stroke-opacity='0.16' stroke-width='2'><circle cx='28' cy='30' r='12'/><circle cx='84' cy='70' r='7'/><circle cx='50' cy='96' r='4'/><circle cx='100' cy='22' r='5'/></g>` +
      `<g ${a('#fff', 0.2)}><circle cx='24' cy='25' r='3'/><circle cx='82' cy='67' r='2'/></g>`,
  ),
  leaves: svg(
    `<g ${a('#d8ffe6', 0.14)}><path d='M30 50 C30 30 50 22 60 22 C60 36 52 52 30 50Z'/><path d='M84 100 C84 84 100 78 108 78 C108 90 100 102 84 100Z'/></g>` +
      `<g stroke='#d8ffe6' stroke-opacity='0.14' stroke-width='2' fill='none'><path d='M30 50 L52 30'/><path d='M84 100 L102 84'/></g>`,
  ),
  fizz: svg(
    `<g ${a('#fff', 0.17)}><path d='M30 20 l3 9 9 3 -9 3 -3 9 -3 -9 -9 -3 9 -3z'/><path d='M88 74 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z'/></g>` +
      `<g ${a('#fff', 0.12)}><circle cx='70' cy='30' r='3'/><circle cx='22' cy='90' r='4'/><circle cx='104' cy='108' r='2.5'/></g>`,
  ),
  citrus: svg(
    `<g><circle cx='36' cy='40' r='16' ${a('#fff3c8', 0.14)}/><g stroke='#fff3c8' stroke-opacity='0.2' stroke-width='2'><path d='M36 26 V54 M22 40 H50 M26 30 L46 50 M46 30 L26 50'/></g>` +
      `<circle cx='92' cy='96' r='9' ${a('#fff3c8', 0.11)}/></g>`,
  ),
  berries: svg(
    `<g ${a('#ffd6e0', 0.15)}><circle cx='30' cy='44' r='9'/><circle cx='44' cy='48' r='9'/><circle cx='37' cy='58' r='9'/><circle cx='90' cy='96' r='7'/></g>` +
      `<g ${a('#b8ffcf', 0.16)}><path d='M34 34 q3 -8 10 -6 q-4 4 -10 6z'/><path d='M88 88 q2 -6 8 -5 q-3 3 -8 5z'/></g>`,
  ),
  hearts: svg(
    `<g ${a('#ffe3f6', 0.16)}><path d='M34 52 C14 38 22 22 34 32 C46 22 54 38 34 52Z'/><path d='M90 104 C78 96 82 86 90 92 C98 86 102 96 90 104Z'/></g>` +
      `<g ${a('#fff', 0.12)}><circle cx='96' cy='30' r='3'/><circle cx='20' cy='96' r='2.5'/></g>`,
  ),
  grape: svg(
    `<g ${a('#e7d8ff', 0.14)}><circle cx='26' cy='28' r='6'/><circle cx='38' cy='28' r='6'/><circle cx='32' cy='38' r='6'/><circle cx='44' cy='38' r='6'/><circle cx='38' cy='48' r='6'/></g>` +
      `<g fill='none' stroke='#e7d8ff' stroke-opacity='0.16' stroke-width='2'><circle cx='90' cy='88' r='8'/><circle cx='78' cy='108' r='4'/></g>`,
  ),
  stars: svg(
    `<g ${a('#fff', 0.2)}><path d='M34 22 l4 10 11 1 -8 7 3 11 -10 -6 -10 6 3 -11 -8 -7 11 -1z'/></g>` +
      `<g ${a('#fff', 0.22)}><circle cx='90' cy='40' r='1.6'/><circle cx='70' cy='92' r='2'/><circle cx='104' cy='100' r='1.4'/><circle cx='18' cy='86' r='1.8'/></g>` +
      `<path d='M92 70 a10 10 0 1 0 8 14 a8 8 0 1 1 -8 -14z' ${a('#fff', 0.12)}/>`,
  ),
  sprinkles: svg(
    `<g stroke-width='4' stroke-linecap='round' stroke-opacity='0.4'>` +
      `<path d='M20 24 l10 4' stroke='#ff2a55'/><path d='M70 20 l4 10' stroke='#0088ff'/><path d='M100 50 l-9 5' stroke='#ffbe00'/>` +
      `<path d='M40 70 l8 -6' stroke='#7fe7f0'/><path d='M88 98 l10 2' stroke='#ff9fe0'/><path d='M22 104 l3 -10' stroke='#8ff0b8'/></g>` +
      `<g ${a('#fff', 0.25)}><circle cx='60' cy='48' r='1.5'/><circle cx='108' cy='14' r='1.3'/></g>`,
  ),
};

export const THEMES: Theme[] = [
  { name: 'Cloud Shelf', top: '#3b7fd1', bottom: '#17325f', accent: '#9fd3ff', motif: MOTIFS.clouds, key: 0 },
  { name: 'Bubble Lagoon', top: '#1f9aa8', bottom: '#0f3e52', accent: '#7fe7f0', motif: MOTIFS.bubbles, key: 2 },
  { name: 'Mint Meadow', top: '#2f9e6e', bottom: '#12402f', accent: '#8ff0b8', motif: MOTIFS.leaves, key: 4 },
  { name: 'Lime Fizz', top: '#8aa62a', bottom: '#2f3f10', accent: '#d8f56a', motif: MOTIFS.fizz, key: 5 },
  { name: 'Citrus Grove', top: '#d0802a', bottom: '#4a2410', accent: '#ffc46b', motif: MOTIFS.citrus, key: 7 },
  { name: 'Berry Patch', top: '#c23a5a', bottom: '#451327', accent: '#ff8fab', motif: MOTIFS.berries, key: 9 },
  { name: 'Cotton Candy', top: '#c0569e', bottom: '#3f1740', accent: '#ff9fe0', motif: MOTIFS.hearts, key: 7 },
  { name: 'Grape Soda', top: '#7a4bc4', bottom: '#26144a', accent: '#c9a6ff', motif: MOTIFS.grape, key: 5 },
  { name: 'Blueberry Night', top: '#3b3f9e', bottom: '#10123a', accent: '#a6b4ff', motif: MOTIFS.stars, key: 3 },
  { name: 'Sprinkle Galaxy', top: '#24184a', bottom: '#07061a', accent: '#ffbe00', motif: MOTIFS.sprinkles, key: 1 },
];

/** Rainbow Ribbon's colors, top to bottom of the ribbon (3.33+). */
export const RAINBOW_COLORS = ['#ff5a7a', '#ff9f43', '#ffd84d', '#5fe08a', '#4cc3ff', '#9b7bff'];

// the ribbon's colors as CSS variables (--rb1 … --rb6), for the stylesheet's rainbow touches
if (typeof document !== 'undefined') RAINBOW_COLORS.forEach((c, i) => document.documentElement.style.setProperty(`--rb${i + 1}`, c));

/** Rainbow Ribbon (3.33+), the secret world after the Journey: not one of the ten, so Endless's cycle is unchanged. */
export const RAINBOW_THEME: Theme = {
  name: 'Rainbow Ribbon',
  top: '#5a2f9e',
  bottom: '#120a2e',
  accent: '#ff9de2',
  motif: svg(
    `<g fill='none' stroke-width='5' stroke-linecap='round' stroke-opacity='0.28'>` +
      RAINBOW_COLORS.map((c, i) => `<path d='M${8 + i * 2} ${60 + i * 6} q50 -46 104 0' stroke='${c}'/>`).join('') +
      `</g><g ${a('#fff', 0.3)}><circle cx='22' cy='18' r='1.8'/><circle cx='98' cy='16' r='1.4'/><circle cx='60' cy='108' r='2'/></g>`,
  ),
  key: 2,
  sky: `radial-gradient(ellipse at 50% 22%, #ff9de255 0%, transparent 55%), radial-gradient(ellipse at 50% 30%, #5a2f9e 0%, #120a2e 85%)`,
};

/**
 * Mirror Manor (4.0+), the last secret world: an enchanted house of mirrors. Its silver glass shimmers through
 * these, a cool lilac-to-mint sheen like light on an old looking-glass.
 */
export const MIRROR_COLORS = ['#ffffff', '#dfe6ff', '#c9a6ff', '#9ff3e0', '#a6b4ff', '#ffd6f0'];
export const MIRROR_NAME = 'Mirror Manor';
/** The silver of the looking-glass frames, corner to corner. */
export const MIRROR_SILVER = ['#ffffff', '#c8d0ec', '#f4f1ff', '#9aa3c7', '#e4dcff', '#9ff3e0', '#ffffff'];
/** The cool glass inside them. */
export const MIRROR_GLASS = ['#eef2ff', '#b9c6ef', '#e4dcff', '#9ff3e0', '#cfd5f2'];
/** A deep looking-glass at night (the party's big mirror, the share card's): indigo, violet, teal. */
export const MIRROR_DEEP = ['#3a3f8a', '#6b5bb8', '#2a6a78'];
/** Silver-white writing on the mirror's signs. */
export const MIRROR_INK = '#dfe6ff';

// Mirror Manor's colors as CSS variables, for the stylesheet's mirror touches
if (typeof document !== 'undefined') {
  const vars: Record<string, string> = { mv1: '#ffffff', mv2: '#c8d0ec', mv3: '#f4f1ff', mv4: '#9aa3c7', mv5: '#e4dcff', mlilac: '#c9a6ff', mmint: '#9ff3e0', md1: MIRROR_DEEP[0], md2: MIRROR_DEEP[1], md3: MIRROR_DEEP[2], md4: '#2a2466' };
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(`--${k}`, v);
}

/** A drifting motif of mirror glints (four-point sparkles) and little oval looking-glasses in ornate frames. */
const MIRROR_MOTIF = svg(
  `<g fill='none' stroke='#fff' stroke-opacity='0.2' stroke-width='2'><ellipse cx='32' cy='38' rx='11' ry='15'/><ellipse cx='32' cy='38' rx='7' ry='11' stroke-opacity='0.12'/><path d='M32 53 v8 M26 61 h12'/></g>` +
    `<path d='M24 30 l10 -6' stroke='#fff' stroke-opacity='0.22' stroke-width='2.5' stroke-linecap='round'/>` +
    `<g ${a('#fff', 0.24)}><path d='M90 74 l2.5 8 8 2.5 -8 2.5 -2.5 8 -2.5 -8 -8 -2.5 8 -2.5z'/><path d='M100 20 l1.5 5 5 1.5 -5 1.5 -1.5 5 -1.5 -5 -5 -1.5 5 -1.5z'/></g>` +
    `<g ${a('#e4dcff', 0.2)}><circle cx='64' cy='104' r='2'/><circle cx='14' cy='96' r='1.6'/></g>`,
);

/**
 * A Mirror Manor world's look: the Journey world's own colors seen in the mirror, its sky turned upside down (the
 * light below, the dark above), with a silvery sheen across it and the glints drifting by.
 */
export function mirrorTheme(world: number): Theme {
  const t = THEMES[Math.max(0, Math.min(THEMES.length - 1, world))];
  return {
    name: t.name,
    top: t.bottom,
    bottom: t.top,
    accent: t.accent,
    motif: MIRROR_MOTIF,
    key: (t.key + 12 - 5) % 12, // the world's tune, a fourth down: familiar, but turned around
    sky:
      `repeating-linear-gradient(115deg, #ffffff00 0 70px, #ffffff0d 70px 96px, #ffffff00 96px 120px, #ffffff08 120px 132px), ` +
      `radial-gradient(ellipse at 50% 72%, ${t.top} 0%, ${t.bottom} 85%)`,
  };
}

/**
 * Duet Hall (4.3+): the little theatre behind the last mirror, where your reflection steps out to play with you. Plum
 * velvet, footlight gold, and two spotlights crossing: a red one for you, a blue one for your reflection.
 */
export const DUET_NAME = 'Duet Hall';
export const DUET_COLORS = ['#ff5a7c', '#ffb3c8', '#ffe27a', '#ffffff', '#9fd3ff', '#3aa4ff'];
/** The gold of its frames and signs, corner to corner. */
export const DUET_GOLD = ['#fff6d0', '#ffd34d', '#e59b00', '#ffe27a', '#fff0b8'];
export const DUET_INK = '#ffe9b8';
if (typeof document !== 'undefined') {
  const vars: Record<string, string> = { du1: '#ff5a7c', du2: '#3aa4ff', du3: '#ffe27a', du4: '#fff6d0', du5: '#5c1f4a', du6: '#1d0d2b' };
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(`--${k}`, v);
}
export const DUET_THEME: Theme = {
  name: DUET_NAME,
  top: '#7a2a5c',
  bottom: '#1d0d2b',
  accent: '#ffc2d4',
  motif: svg(
    `<g fill='none' stroke='#ffe27a' stroke-opacity='0.24' stroke-width='3' stroke-linecap='round'><path d='M26 44 v-22 l16 -4 v22'/><path d='M84 96 v-20'/></g>` +
      `<g ${a('#ffe27a', 0.26)}><ellipse cx='22' cy='45' rx='5' ry='4'/><ellipse cx='38' cy='41' rx='5' ry='4'/><ellipse cx='80' cy='97' rx='5' ry='4'/></g>` +
      `<g ${a('#ff5a7c', 0.24)}><path d='M92 34 c-6 -9 -16 -1 0 10 c16 -11 6 -19 0 -10z'/></g><g ${a('#9fd3ff', 0.24)}><path d='M34 88 c-5 -8 -14 -1 0 9 c14 -10 5 -17 0 -9z'/></g>`,
  ),
  key: 5,
  sky: `radial-gradient(ellipse 60% 75% at 18% 40%, #ff5a7c55 0%, transparent 70%), radial-gradient(ellipse 60% 75% at 82% 40%, #3aa4ff4d 0%, transparent 70%), radial-gradient(ellipse at 50% 30%, #7a2a5c 0%, #1d0d2b 85%)`,
};

/**
 * The Candy Kitchen Journey (4.4+): ten kitchens of its own, from a mint soda counter to the Grand Kitchen. The tunes
 * are the Journey's, world for world, in other keys.
 */
export const KITCHEN_NAME = 'Candy Kitchen Journey';
/** Its peppermint stripes, the gingerbread road and its icing, and the chef's whites. */
export const KITCHEN_ROAD = { bread: '#c9793a', crust: '#8a4a1e', icing: '#fff6ea' };
const swirl = (x: number, y: number, r: number, o: number) =>
  `<g stroke='#fff' stroke-opacity='${o}' stroke-width='2.5' fill='none'><circle cx='${x}' cy='${y}' r='${r}'/><path d='M${x - r} ${y} q${r / 2} ${-r * 0.7} ${r} 0 t${r} 0'/></g>`;
const KITCHEN_MOTIFS = {
  gumdrops: svg(`<g ${a('#fff', 0.15)}><path d='M18 48 q2 -28 16 -28 t16 28 q-16 7 -32 0z'/><path d='M80 102 q1 -18 11 -18 t11 18 q-11 5 -22 0z'/></g><g ${a('#fff', 0.2)}><circle cx='28' cy='34' r='2'/><circle cx='36' cy='40' r='2'/><circle cx='88' cy='95' r='1.6'/></g>`),
  bonbons: svg(`<g ${a('#ffe3ec', 0.17)}><circle cx='36' cy='36' r='12'/><path d='M24 36 l-13 -8 v16z M48 36 l13 -8 v16z'/><circle cx='88' cy='94' r='8'/><path d='M80 94 l-9 -6 v12z M96 94 l9 -6 v12z'/></g>`),
  bowling: svg(swirl(34, 36, 14, 0.2) + swirl(90, 94, 9, 0.16) + `<g ${a('#fff', 0.14)}><path d='M84 18 q7 0 5 9 q-1 5 3 12 q3 12 -3 16 h-10 q-6 -4 -3 -16 q4 -7 3 -12 q-2 -9 5 -9z'/></g>`),
  shakes: svg(`<g ${a('#fff', 0.15)}><path d='M20 30 h28 l-5 32 h-18z'/><circle cx='27' cy='26' r='7'/><circle cx='40' cy='25' r='8'/></g><path d='M38 20 l7 -14' stroke='#fff' stroke-opacity='0.24' stroke-width='3'/><g ${a('#fff', 0.14)}><circle cx='92' cy='90' r='7'/><circle cx='106' cy='70' r='3'/></g>`),
  taffy: svg(`<g fill='none' stroke='#ffe0ff' stroke-opacity='0.18' stroke-width='7' stroke-linecap='round'><path d='M10 30 q14 -16 28 0 t28 0 t28 0'/><path d='M30 92 q11 -12 22 0 t22 0 t22 0' stroke-width='5'/></g>`),
  waffles: svg(`<g fill='none' stroke='#ffe9b8' stroke-opacity='0.2' stroke-width='3'><rect x='16' y='18' width='38' height='38' rx='7'/><path d='M29 18 v38 M41 18 v38 M16 31 h38 M16 43 h38'/><rect x='78' y='82' width='24' height='24' rx='5'/><path d='M90 82 v24 M78 94 h24'/></g>`),
  chocolate: svg(`<g ${a('#ffd9b8', 0.13)}><path d='M0 0 h120 v10 q-6 0 -6 9 t-9 9 t-9 -12 t-10 -4 v22 q0 9 -8 9 t-8 -9 v-14 q-5 -6 -10 0 t-10 4 t-9 -4 q-6 -2 -6 8 v20 q0 8 -8 8 t-8 -8 v-26 q0 -8 -9 -6z'/><circle cx='86' cy='96' r='5'/><circle cx='30' cy='100' r='3'/></g>`),
  licorice: svg(`<g fill='none' stroke='#ffb3bd' stroke-opacity='0.2' stroke-width='4' stroke-linecap='round'><path d='M34 36 m0 0 a4 4 0 0 1 7 4 a9 9 0 0 1 -16 -4 a14 14 0 0 1 26 -2 a18 18 0 0 1 -8 20'/><path d='M76 84 l28 18 M104 84 l-28 18'/></g>`),
  pantry: svg(`<g ${a('#fff', 0.13)}><rect x='20' y='30' width='26' height='30' rx='7'/><rect x='23' y='22' width='20' height='6' rx='3'/></g><path d='M92 70 a12 12 0 1 0 10 17 a10 10 0 1 1 -10 -17z' ${a('#fff', 0.17)}/><g ${a('#fff', 0.24)}><circle cx='78' cy='26' r='1.8'/><circle cx='104' cy='40' r='1.4'/><circle cx='34' cy='96' r='1.8'/></g>`),
  grand: svg(`<g ${a('#ffe27a', 0.2)}><path d='M34 20 l4 10 11 1 -8 7 3 11 -10 -6 -10 6 3 -11 -8 -7 11 -1z'/></g><g ${a('#fff', 0.15)}><path d='M78 104 v-10 a9 9 0 0 1 2 -17 a11 11 0 0 1 20 0 a9 9 0 0 1 2 17 v10z'/></g><g ${a('#fff', 0.22)}><circle cx='96' cy='30' r='1.8'/><circle cx='24' cy='88' r='2'/></g>`),
};
export const KITCHEN_THEMES: Theme[] = [
  { name: 'Gumdrop Counter', top: '#36a08c', bottom: '#103c38', accent: '#a8f5dc', motif: KITCHEN_MOTIFS.gumdrops, key: 3 },
  { name: 'Bonbon Bakery', top: '#d9688c', bottom: '#4b1833', accent: '#ffc4d8', motif: KITCHEN_MOTIFS.bonbons, key: 5 },
  { name: 'Jawbreaker Alley', top: '#3a6cc8', bottom: '#14234e', accent: '#a5d2ff', motif: KITCHEN_MOTIFS.bowling, key: 7 },
  { name: 'Milkshake Bar', top: '#de8263', bottom: '#532326', accent: '#ffd5bd', motif: KITCHEN_MOTIFS.shakes, key: 8 },
  { name: 'Taffy Pull', top: '#ab55b8', bottom: '#39184a', accent: '#f6bcff', motif: KITCHEN_MOTIFS.taffy, key: 10 },
  { name: 'Waffle Works', top: '#c48a34', bottom: '#472810', accent: '#ffdf9a', motif: KITCHEN_MOTIFS.waffles, key: 0 },
  { name: 'Chocolate Falls', top: '#80492f', bottom: '#24110c', accent: '#f5bd94', motif: KITCHEN_MOTIFS.chocolate, key: 10 },
  { name: 'Licorice Lane', top: '#4b5568', bottom: '#11151d', accent: '#ff9aa6', motif: KITCHEN_MOTIFS.licorice, key: 8 },
  { name: 'Midnight Pantry', top: '#343f86', bottom: '#0b0f2e', accent: '#bccaff', motif: KITCHEN_MOTIFS.pantry, key: 6 },
  { name: 'The Grand Kitchen', top: '#96263f', bottom: '#240917', accent: '#ffd75e', motif: KITCHEN_MOTIFS.grand, key: 4 },
];

/** Theme numbers for the backdrop: 0–9 the ten worlds, 10 Rainbow Ribbon, 11–20 Mirror Manor's worlds, 21 Duet Hall, 22–31 the Candy Kitchen's. */
export const MIRROR_THEME_BASE = THEMES.length + 1;
export const DUET_THEME_INDEX = MIRROR_THEME_BASE + THEMES.length;
export const KITCHEN_THEME_BASE = DUET_THEME_INDEX + 1;

/** A Journey world's theme: 0–9 the ten, 10 Rainbow Ribbon, 11–20 Mirror Manor's ten, 21 Duet Hall, 22–31 the Candy Kitchen's. */
export const worldTheme = (world: number): Theme => (world >= KITCHEN_THEME_BASE ? KITCHEN_THEMES[world - KITCHEN_THEME_BASE] : world === DUET_THEME_INDEX ? DUET_THEME : world >= MIRROR_THEME_BASE ? mirrorTheme(world - MIRROR_THEME_BASE) : world >= THEMES.length ? RAINBOW_THEME : THEMES[world]);

/** A stage's theme number (for worldTheme and the backdrop): Mirror Manor's stages wear their mirror world's. */
export const stageThemeIndex = (st: { world: number; mirrorOf?: number; duet?: unknown; kitchen?: unknown }): number => (st.kitchen ? KITCHEN_THEME_BASE + st.world : st.duet ? DUET_THEME_INDEX : st.mirrorOf !== undefined ? MIRROR_THEME_BASE + st.world : st.world);
/** A stage's theme. */
export const stageTheme = (st: { world: number; mirrorOf?: number; duet?: unknown; kitchen?: unknown }): Theme => worldTheme(stageThemeIndex(st));

export interface StageInfo {
  /** 1-based, what the player sees. */
  display: number;
  theme: Theme;
  themeIndex: number;
  /** 1 for levels 1–10, 2 for 11–20 … */
  lap: number;
  jellies: number;
  /** Highest row Jellies start on, 1-based. */
  rows: number;
  speed: number;
}

/** Everything the UI shows about an internal (0-based) level. */
export function stageInfo(level: number): StageInfo {
  const themeIndex = level % THEMES.length;
  return {
    display: level + 1,
    theme: THEMES[themeIndex],
    themeIndex,
    lap: Math.floor(level / THEMES.length) + 1,
    jellies: jellyCount(level),
    rows: maxJellyRow(level) + 1,
    speed: levelSpeedFactor(level),
  };
}

export const hexNum = (h: string) => parseInt(h.slice(1), 16);
