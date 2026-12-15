/**
 * Jelly Jar design tokens: the one place the UI's colours, corner radii and shadows live.
 *
 * - `palette` names every colour by family and Lab lightness (`pink70` is a pink at L*70), so a
 *   bigger number is always a lighter shade. The stylesheet sees them as `--pink-70`.
 * - `roles` are the names the UI speaks (`--bg`, `--panel`, `--ink`, ...); each points at a palette colour.
 * - `C` holds both as hex for TS that draws SVG or inline styles (`C.red`, `C.night8`).
 * - See-through colours are written in CSS as `color-mix(in srgb, var(--x) 30%, transparent)`.
 *
 * The art in `ui/stages.ts` (world themes), `ui/podium.ts` (medals) and the Pixi renderer keep their
 * own colours. After editing this file run `npm run tokens -w @jelly/client` to rewrite tokens.css;
 * test/tokens.test.ts fails if the two drift apart or if a raw colour or radius slips into the UI.
 */

export const palette = {
  black: '#000000',
  blue92: '#dfe6ff', blue91: '#cfe7ff', blue86: '#cfd5f2', blue82: '#9fd3ff', blue81: '#bfc8e6', blue79: '#9fc4ff', blue77: '#7cc4ff', blue73: '#a9b3d6', blue69: '#4fb0ff', blue68: '#9aa8bd', blue67: '#9aa3c7', blue65: '#3aa4ff', blue62: '#8f94b4', blue60: '#4f8cff', blue57: '#0088ff', blue50: '#0077e0', blue34: '#00509c', blue22: '#26335a',
  gold97: '#fff6d0', gold95: '#fff0b8', gold93: '#f3e9d2', gold91: '#ffe14d', gold90: '#ffe27a', gold86: '#ffd34d', gold85: '#f2d27a', gold81: '#ffbe00', gold78: '#ffb300', gold70: '#e59b00', gold48: '#9a6a00', gold45: '#8a6400', gold27: '#5a3a00',
  green94: '#b8ffc9', green81: '#5fe07a', green80: '#4be08a', green74: '#3fcf6e', green47: '#2f7d4f',
  grey98: '#fff4fb', grey97: '#f4f7fc', grey96: '#eef2ff', grey95: '#f4f1e8', grey92: '#e9e4ff', grey87: '#d6d9ea', grey82: '#c3cede',
  indigo89: '#e4dcff', indigo72: '#b3abd6', indigo66: '#a59cc8', indigo61: '#a77bff', indigo58: '#8e86a8', indigo44: '#6c6488', indigo37: '#5a5370', indigo36: '#5b4a8f', indigo26: '#43356a', indigo23: '#3a3350', indigo22: '#3a2e5c',
  mint92: '#c9f2e3', mint90: '#9ff3e0',
  night21: '#3a2466', night18: '#2a2438', night17: '#1e2840', night16: '#2a2246', night15: '#2a1d52', night14: '#3a1630', night11: '#2a1240', night9: '#1c172e', night8: '#1a1030', night7: '#120d22', night6: '#17111f', night5: '#0b1020', night3: '#0c0818', night2: '#050812',
  orange84: '#ffc49e', orange78: '#ffb02e', orange77: '#f0b07a', orange73: '#ff9a3c', orange70: '#ff8f4a', orange69: '#c9a46a', orange68: '#d79a5c', orange66: '#ff7a3d', orange59: '#c97a3d', orange45: '#9c5a26', orange44: '#a0520c', orange16: '#3a2400',
  pink90: '#ffd6f0', pink81: '#ffb3e6', pink77: '#ff9fe0', pink74: '#ff8fe0', pink70: '#ff7ad9', pink65: '#ff5fc8', pink62: '#ff4fb8', pink49: '#c93a8e', pink45: '#b8338f',
  plum80: '#d9b8ff', plum23: '#4a2a5a',
  red76: '#ff9fb3', red65: '#ff6f8f', red62: '#ff5a7c', red60: '#ff4f6d', red56: '#ff2a55', red50: '#e81f4a', red35: '#a3132f',
  rose84: '#ffc0d4', rose62: '#ff5a8a', rose61: '#ff4f9a', rose44: '#c41f6a', rose15: '#4a0f22', rose7: '#2a0a16',
  white: '#ffffff',
  cream96: '#fff3dc', cream90: '#f6e0b8', cream82: '#d9cbb0',
} as const;

export type PaletteName = keyof typeof palette;

export const roles = {
  bg: 'night5',
  panel: 'night9',
  line: 'indigo22',
  text: 'grey96',
  muted: 'indigo66',
  red: 'red56',
  blue: 'blue57',
  yellow: 'gold81',
  pink: 'pink70',
  ink: 'night6',
  gold: 'gold86',
  candy: 'night16',
  candyLip: 'night7',
  // 3.0 jar labels: cream stickers with ink outlines
  cream: 'cream96',
  creamDeep: 'cream90',
  sleep: 'cream82',
  mint: 'mint90',
} as const satisfies Record<string, PaletteName>;

/** Every colour as hex, by palette name or role. */
export const C = {
  ...palette,
  ...(Object.fromEntries(Object.entries(roles).map(([r, p]) => [r, palette[p]])) as { [R in keyof typeof roles]: string }),
} as const;

/** Corner radii. Bigger cards take bigger corners; pills and dots use pill/round. */
export const radius = {
  2: '2px', 4: '4px', 6: '6px', 8: '8px', 10: '10px', 12: '12px', 14: '14px', 16: '16px', 18: '18px', 22: '22px', 26: '26px',
  pill: '999px', round: '50%',
} as const;

/** See-through version of a token, as CSS. */
export const mix = (name: string, pct: number): string => `color-mix(in srgb, var(--${name}) ${pct}%, transparent)`;

/** Shared shadows (one-off shadows stay in style.css, built from colour tokens). */
export const shadow = {
  /** the specular top edge on glass cards and candy buttons */
  spec: `inset 0 1px 0 ${mix('white', 12)}`,
  /** a soft lift under floating cards and toasts */
  lift: `0 8px 24px ${mix('black', 30)}`,
  /** the ink ledge under display text */
  ledgeText: `0 2px 0 ${mix('black', 30)}`,
  /** the ledge under chunky chips */
  ledgeDark: `0 4px 0 ${mix('black', 25)}`,
  // 3.0 jar labels: one hard ink shadow for anything pressable, and the die-cut sticker edge
  /** under buttons, tiles and tabs; pressed, they drop into it */
  press: '0 5px 0 var(--ink)',
  /** the small version, for chips and rows */
  pressSm: '0 3px 0 var(--ink)',
  /** a card's die-cut edge: a white sticker margin, an ink line, and the sticker's thickness below */
  sticker: '0 0 0 7px var(--white), 0 0 0 10px var(--ink), 0 13px 0 4px var(--ink)',
  /** a title tab stuck on top of a card */
  stickerTab: '0 0 0 5px var(--white), 0 0 0 8px var(--ink)',
} as const;

/** `pink70` -> `pink-70`, `candyLip` -> `candy-lip`, `ledgeText` -> `ledge-text`. */
export const cssName = (n: string): string =>
  n.replace(/([a-z])(\d)/g, '$1-$2').replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();

/** The contents of tokens.css. */
export function tokensCss(): string {
  const out = ['/* Generated from tokens.ts by `npm run tokens -w @jelly/client`. Do not edit by hand. */', ':root {'];
  out.push('  /* palette */');
  for (const [n, v] of Object.entries(palette)) out.push(`  --${cssName(n)}: ${v};`);
  out.push('  /* roles */');
  for (const [r, p] of Object.entries(roles)) out.push(`  --${cssName(r)}: var(--${cssName(p)});`);
  out.push('  /* radii */');
  for (const [k, v] of Object.entries(radius)) out.push(`  --r-${k}: ${v};`);
  out.push('  /* shadows */');
  for (const [k, v] of Object.entries(shadow)) out.push(`  --${cssName(k)}: ${v};`);
  out.push('}', '');
  return out.join('\n');
}
