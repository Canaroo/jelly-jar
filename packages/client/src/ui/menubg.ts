/**
 * The menus' full-screen backdrop: a candy-plum sky where Drops drift and tumble down, bounce off the
 * title's letters, and pop when tapped. A row of Jellies bobs along the bottom and turns to look at every
 * pop (and cheers); a little counter keeps score, with confetti every 10. The first time, a hint says
 * to tap the Drops. Drops are moved by a small rAF loop that only runs while the menu is on screen.
 */
import { drop, jelly } from './howto';
import { C } from '../tokens';
import { PLAYED_KEY, spendTip, tipFree } from './tipBudget';
import { icon } from './icons';

const RED = C.red;
const BLUE = C.blue;
const YEL = C.yellow;

const COLORS = [RED, BLUE, YEL];
const HINT_KEY = 'jellyjar.seen.popdrops';
/** How many times the hint has been shown (2.9+): it retires after HINT_MAX, tapped or not. */
const HINT_SHOWS = 'jellyjar.hint.popdropsN';
const HINT_MAX = 3;
/** On screen this long (the entrance waits 2.4 s first), then it floats away. */
const HINT_MS = 7500;
const N_DROPS = 14;

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];

interface Drop {
  el: HTMLElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Letter bounces since this Drop last respawned; after two it slips past the title. */
  hops: number;
  rot: number;
  vr: number;
  /** Depth 0.55 (far: small, slow, faint) to 1.3 (near). Only near ones hit the letters. */
  s: number;
  popped: boolean;
}

export interface BackdropHooks {
  /** A Drop was tapped and popped. */
  pop?: () => void;
  /** A Drop bounced off a title letter. */
  bump?: () => void;
  /** Every 10th pop. */
  party?: () => void;
}

let root: HTMLElement | null = null;
let hooks: BackdropHooks = {};
const drops: Drop[] = [];
let jellies: HTMLElement[] = [];
let counter: HTMLElement;
let hint: HTMLElement;
let hintTimer = 0;
let hintThisOpen = false;
let popped = 0;
let raf = 0;
let last = 0;
let lookTimer = 0;

function vw(): number {
  return root?.clientWidth || innerWidth;
}
function vh(): number {
  return root?.clientHeight || innerHeight;
}

function dress(d: Drop, top: boolean): void {
  d.s = 0.55 + Math.random() * 0.75;
  d.el.innerHTML = `<svg viewBox="-40 -20 80 40">${drop(pick(COLORS), pick(COLORS))}</svg>`;
  d.el.style.width = `${Math.round(78 * d.s)}px`;
  d.el.style.opacity = (0.35 + d.s * 0.5).toFixed(2);
  d.el.style.zIndex = d.s > 0.9 ? '2' : '0';
  d.x = 24 + Math.random() * (vw() - 48);
  d.y = top ? -60 - Math.random() * 240 : Math.random() * vh();
  d.vx = 0;
  d.hops = 0;
  d.vy = 30 + 50 * d.s;
  d.rot = Math.random() * 360;
  d.vr = (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 40);
  d.popped = false;
  d.el.classList.remove('pop');
}

function place(d: Drop): void {
  d.el.style.transform = `translate(${d.x.toFixed(1)}px, ${d.y.toFixed(1)}px) translate(-50%, -50%) rotate(${d.rot.toFixed(1)}deg)`;
}

/** 3.1+: once a bounce is over the letter goes back to its idle pose for sure (no half-scattered title). */
function settle(el: Element): void {
  el.addEventListener('animationend', (e) => e.target === el && el.classList.remove('boing', 'wob'), { once: true });
}

/** Squash-and-spring a title letter; a hard hit also wobbles its neighbours. */
export function boingLetter(el: Element, hard: boolean): void {
  const cls = hard ? 'boing' : 'wob';
  el.classList.remove('boing', 'wob');
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
  settle(el);
  if (hard) {
    for (const n of [el.previousElementSibling, el.nextElementSibling]) {
      if (n?.classList.contains('lt')) {
        n.classList.remove('wob');
        void (n as HTMLElement).offsetWidth;
        n.classList.add('wob');
        settle(n);
      }
    }
  }
}

function step(t: number): void {
  raf = 0;
  // menu closed (display: none somewhere above): stop until shown again. Not offsetParent: that is always null
  // for the backdrop since 3.18 made it position: fixed, which froze the Drops.
  if (!root || !root.isConnected || root.getClientRects().length === 0) return;
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  const H = vh();
  const W = vw();
  // letters the near Drops can land on (read all rects first, then write)
  // (not while the title is still dropping in: a bump then would cut its entrance short)
  const letters = [...document.querySelectorAll<HTMLElement>('.overlay.menu .home-panel .jj2:not(.intro) .lt')].map((el) => ({ el, r: el.getBoundingClientRect() }));
  const base = root.getBoundingClientRect();
  for (const d of drops) {
    if (d.popped) continue;
    const term = 40 + 60 * d.s; // they drift rather than plummet
    // real gravity on the way back down after a bounce, then a gentle drift at terminal speed
    if (d.vy < term) d.vy = Math.min(term, d.vy + 520 * dt);
    else d.vy += (term - d.vy) * Math.min(1, dt * 1.4);
    d.vx *= 1 - Math.min(1, dt * 1.2);
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.rot += d.vr * dt;
    d.vr *= 1 - Math.min(1, dt * 0.4);
    if (d.x < 16 || d.x > W - 16) d.vx = -d.vx * 0.6;
    if (d.s > 0.9 && d.vy > 0 && d.hops < 2) {
      const half = 13 * d.s;
      for (const { el, r } of letters) {
        const lx = d.x + base.left;
        const ly = d.y + base.top + half;
        if (lx > r.left + 2 && lx < r.right - 2 && ly > r.top && ly < r.top + r.height * 0.45) {
          d.hops++;
          d.vy = -(170 + Math.random() * 70);
          const side = lx - (r.left + r.width / 2) || (Math.random() < 0.5 ? -1 : 1);
          d.vx = Math.sign(side) * (110 + Math.random() * 90); // always skitters off sideways
          d.vr += (Math.random() < 0.5 ? -1 : 1) * (150 + Math.random() * 150);
          boingLetter(el, false);
          hooks.bump?.();
          break;
        }
      }
    }
    if (d.y > H + 80) dress(d, true);
    place(d);
  }
  raf = requestAnimationFrame(step);
}

function start(): void {
  if (raf) return;
  last = 0;
  raf = requestAnimationFrame(step);
}

/** The Jellies at the bottom look at (x, y) and cheer, then go back to looking about. */
function react(x: number, y: number): void {
  const base = root!.getBoundingClientRect();
  jellies.forEach((j, i) => {
    const r = j.getBoundingClientRect();
    const dx = x - (r.left + r.width / 2 - base.left);
    const dy = y - (r.top + r.height / 2 - base.top);
    const len = Math.hypot(dx, dy) || 1;
    j.style.setProperty('--lx', `${((dx / len) * 2.6).toFixed(2)}px`);
    j.style.setProperty('--ly', `${((dy / len) * 2.2).toFixed(2)}px`);
    j.classList.remove('cheer');
    void j.offsetWidth;
    j.style.setProperty('--cd', `${(Math.abs(dx) / 900).toFixed(2)}s`); // the cheer ripples out from the pop
    j.classList.add('cheer');
    setTimeout(() => j.classList.remove('cheer'), 900 + i * 10);
  });
  clearTimeout(lookTimer);
  lookTimer = window.setTimeout(() => jellies.forEach((j) => (j.style.removeProperty('--lx'), j.style.removeProperty('--ly'))), 1800);
}

function confetti(x: number, y: number): void {
  for (let i = 0; i < 22; i++) {
    const c = document.createElement('i');
    c.className = 'mb-confetti';
    const a = Math.random() * Math.PI * 2;
    const v = 80 + Math.random() * 140;
    c.style.cssText = `left:${x}px;top:${y}px;--dx:${(Math.cos(a) * v).toFixed(0)}px;--dy:${(Math.sin(a) * v - 90).toFixed(0)}px;--rr:${Math.round(Math.random() * 720 - 360)}deg;background:${pick([...COLORS, C.white])}`;
    root!.appendChild(c);
    setTimeout(() => c.remove(), 1100);
  }
}

function onPop(d: Drop): void {
  if (d.popped) return;
  d.popped = true;
  d.el.classList.add('pop');
  popped++;
  counter.querySelector('b')!.textContent = String(popped);
  counter.classList.add('on');
  counter.classList.remove('bump', 'party');
  void counter.offsetWidth;
  counter.classList.add(popped % 10 === 0 ? 'party' : 'bump');
  react(d.x, d.y);
  hooks.pop?.();
  if (popped % 10 === 0) {
    confetti(d.x, d.y);
    hooks.party?.();
  }
  if (!hint.hidden) {
    hint.classList.add('gone');
    setTimeout(() => (hint.hidden = true), 400);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* storage blocked */
    }
  }
  setTimeout(() => dress(d, true), 420);
}

/** Make (once) and return the backdrop, and (re)start its motion. */
export function menuBackdrop(h: BackdropHooks = {}): HTMLElement {
  hooks = h;
  if (root) {
    start();
    return root;
  }
  root = document.createElement('div');
  root.className = 'menu-bg';
  for (let i = 0; i < N_DROPS; i++) {
    const el = document.createElement('button');
    el.className = 'mb-drop';
    el.tabIndex = -1;
    el.setAttribute('aria-hidden', 'true');
    const d: Drop = { el, x: 0, y: 0, vx: 0, vy: 0, hops: 0, rot: 0, vr: 0, s: 1, popped: false };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onPop(d);
    });
    drops.push(d);
    root.appendChild(el);
  }
  const row = document.createElement('div');
  row.className = 'mb-row';
  row.setAttribute('aria-hidden', 'true');
  const faces = ['happy', 'wow', 'happy', 'eek', 'happy', 'wow', 'happy', 'happy'] as const;
  row.innerHTML = faces
    .map((f, i) => `<span class="mb-jelly" style="--i:${i}"><svg viewBox="-26 -24 52 48">${jelly(0, 0, COLORS[i % 3], f, 1.3)}</svg></span>`)
    .join('');
  root.appendChild(row);
  jellies = [...row.querySelectorAll<HTMLElement>('.mb-jelly')];
  counter = document.createElement('div');
  counter.className = 'mb-count';
  counter.setAttribute('aria-live', 'polite');
  counter.innerHTML = '<span>🍬</span><b>0</b><small>popped</small>';
  root.appendChild(counter);
  hint = document.createElement('div');
  hint.className = 'mb-hint';
  hint.innerHTML = `<span class="mb-finger">${icon('tap')}</span>Psst… tap the falling Drops!`;
  hint.hidden = true; // only the home screen shows it: see homeHint
  root.appendChild(hint);
  // first frame: spread the Drops over the screen so it never starts empty
  requestAnimationFrame(() => {
    for (const d of drops) {
      dress(d, false);
      place(d);
    }
    start();
  });
  return root;
}

/**
 * The "tap the falling Drops" hint (2.9+: it used to stay up over every menu card until a Drop was tapped). Home
 * screen only, once per time the game is opened, for a few seconds; retired for good after a tap or 3 showings.
 */
export function homeHint(): void {
  if (!hint || hintThisOpen) return;
  try {
    if (localStorage.getItem(HINT_KEY)) return;
    // 3.1+: not before the first game, and only if this session's one tip is still free
    if (!localStorage.getItem(PLAYED_KEY) || !tipFree()) return;
    const n = Number(localStorage.getItem(HINT_SHOWS)) || 0;
    if (n >= HINT_MAX) return void localStorage.setItem(HINT_KEY, '1');
    localStorage.setItem(HINT_SHOWS, String(n + 1));
  } catch {
    return;
  }
  hintThisOpen = true;
  spendTip();
  // 3.1+: just under the tagline, so it never ends up behind the Play button on a short screen
  const tag = document.querySelector('.overlay.menu .home-panel .tagline');
  if (tag && root) hint.style.top = `${Math.round(tag.getBoundingClientRect().bottom - root.getBoundingClientRect().top + 12)}px`;
  hint.hidden = false;
  hint.classList.remove('gone');
  clearTimeout(hintTimer);
  hintTimer = window.setTimeout(hideHomeHint, HINT_MS);
}

/** Leaving home (or the time's up): the hint floats away. */
export function hideHomeHint(): void {
  clearTimeout(hintTimer);
  if (!hint || hint.hidden) return;
  hint.classList.add('gone');
  setTimeout(() => (hint.hidden = true), 400);
}
