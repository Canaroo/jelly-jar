/**
 * The menus' full-screen backdrop (1.28): Drops drift and tumble down through a candy-plum sky, and a row of
 * Jellies bobs along the bottom edge. Tap a Drop and it pops. Pure DOM + CSS, so it costs nothing while hidden.
 */
import { drop, jelly } from './howto';

const RED = '#ff2a55';
const BLUE = '#0088ff';
const YEL = '#ffbe00';
const COLORS = [RED, BLUE, YEL];

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

function dropEl(i: number): HTMLElement {
  const el = document.createElement('button');
  el.className = 'mb-drop';
  el.tabIndex = -1;
  el.setAttribute('aria-hidden', 'true');
  restyle(el, i, true);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (el.classList.contains('pop')) return;
    el.classList.add('pop');
    onPop?.();
    setTimeout(() => {
      el.classList.remove('pop');
      restyle(el, i, false);
    }, 420);
  });
  el.addEventListener('animationiteration', () => restyle(el, i, false));
  return el;
}

/** A fresh look and lane each time it comes round again. */
function restyle(el: HTMLElement, i: number, first: boolean): void {
  const depth = 0.55 + Math.random() * 0.75; // nearer ones are bigger and faster
  el.innerHTML = `<svg viewBox="-40 -20 80 40">${drop(pick(COLORS), pick(COLORS))}</svg>`;
  el.style.setProperty('--x', `${8 + ((i * 37) % 100) * 0.84 + (Math.random() * 6 - 3)}%`); // lanes kept on screen
  el.style.setProperty('--s', depth.toFixed(2));
  el.style.setProperty('--dur', `${(16 / depth).toFixed(1)}s`);
  el.style.setProperty('--spin', `${pick([-1, 1]) * (90 + Math.floor(Math.random() * 3) * 90)}deg`);
  if (first) el.style.setProperty('--delay', `${(-Math.random() * 16).toFixed(1)}s`);
  el.style.opacity = (0.35 + depth * 0.5).toFixed(2);
}

let root: HTMLElement | null = null;
let onPop: (() => void) | undefined;

/** Make (once) and return the backdrop. `pop` runs when a Drop is tapped. */
export function menuBackdrop(pop?: () => void): HTMLElement {
  onPop = pop;
  if (root) return root;
  root = document.createElement('div');
  root.className = 'menu-bg';
  root.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 14; i++) root.appendChild(dropEl(i));
  const row = document.createElement('div');
  row.className = 'mb-row';
  const faces = ['happy', 'wow', 'happy', 'eek', 'happy', 'wow', 'happy', 'happy'] as const;
  row.innerHTML = faces
    .map((f, i) => `<span class="mb-jelly" style="--i:${i}"><svg viewBox="-26 -24 52 48">${jelly(0, 0, COLORS[i % 3], f, 1.3)}</svg></span>`)
    .join('');
  root.appendChild(row);
  return root;
}
