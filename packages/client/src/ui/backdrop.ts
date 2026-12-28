/**
 * Full-screen stage backdrop. A new theme floods in as a wobbly jelly blob growing out of the jar,
 * with a ring ripple, and the previous one is removed underneath. Reduced motion: a plain crossfade.
 */
import { reducedMotion as rm } from '../tuning';
import { DUET_THEME_INDEX, MIRROR_THEME_BASE, worldTheme, type Theme } from './stages';

const root = document.getElementById('backdrop')!;
let current = -1;

function layer(t: Theme, mirror = false): HTMLDivElement {
  const el = document.createElement('div');
  // Mirror Manor (4.0+): the whole screen sits in a silver looking-glass frame
  el.className = mirror ? 'bd-layer bd-mirror' : 'bd-layer';
  el.style.background = t.sky ?? `radial-gradient(ellipse at 50% 30%, ${t.top} 0%, ${t.bottom} 85%)`;
  const motif = document.createElement('div');
  motif.className = 'bd-motif';
  motif.style.backgroundImage = t.motif;
  el.appendChild(motif);
  return el;
}

const reducedMotion = () => !!rm?.matches;

/** Switch to theme `i` (10: Rainbow Ribbon, 11–20: Mirror Manor's worlds, 21: Duet Hall). `animate` false snaps (first paint). Returns true if it changed. */
export function showTheme(i: number, animate = true): boolean {
  if (i === current) return false;
  current = i;
  const t = worldTheme(i);
  document.documentElement.style.setProperty('--accent', t.accent);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bottom);

  const el = layer(t, i >= MIRROR_THEME_BASE && i < DUET_THEME_INDEX);
  const old = [...root.querySelectorAll('.bd-layer')];
  const done = () => old.forEach((o) => o.remove());
  if (!animate || !old.length) {
    root.appendChild(el);
    done();
    return true;
  }
  el.classList.add(reducedMotion() ? 'bd-fade' : 'bd-wipe');
  root.appendChild(el);
  if (!reducedMotion()) {
    const ring = document.createElement('div');
    ring.className = 'bd-ring';
    ring.style.borderColor = t.accent;
    root.appendChild(ring);
    ring.addEventListener('animationend', () => ring.remove());
  }
  el.addEventListener('animationend', (e) => e.target === el && done(), { once: false });
  setTimeout(done, 1600); // in case animationend doesn't fire (hidden tab)
  return true;
}
