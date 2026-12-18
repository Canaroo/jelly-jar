/**
 * The Practice Jar (3.17): a calm jar with no score, no par, no Rush and no game over, for trying the drop
 * controls without risking a real game. Four short drills come first (each can be skipped), then free play with
 * the control settings as chips that change the very next Drop. Nothing here touches Journey, Endless or the
 * world scores; the chips are the real settings, so what you pick here is what you play with.
 *
 * This file is the DOM side (the bar under the jar and the hint finger). main.ts runs the jar and calls in.
 */

import type { SpeedSetting } from '@jelly/core';
import { icon, type IconName } from './icons';
import type { Settings } from './screens';

export type PracticeKey = 'flickDrop' | 'holdDrop' | 'ghost' | 'buttons';
/** What a drill listens for (main.ts counts these from game events and the flick callback). */
export type PracticeAct = 'move' | 'rotate' | 'drop' | 'flick' | 'guide';
type Hand = 'slide' | 'button' | 'flick' | 'hold';

export interface Drill {
  title: string;
  /** What to do, for fingers and for keys. */
  touch: string;
  keys: string;
  /** Each goal: what counts, how many, and its little label. */
  goals: { act: PracticeAct; need: number; label: string }[];
  /** The control settings this drill plays with, whatever they're set to (so every drill works). */
  force: Partial<Pick<Settings, 'flickDrop' | 'holdDrop' | 'buttons'>>;
  hand: Hand;
  /** Gestures only: skipped on a keyboard-and-mouse computer. */
  touchOnly?: boolean;
}

export const DRILLS: Drill[] = [
  {
    title: 'Slide and turn',
    touch: 'Drag anywhere to slide the Drop. Tap to turn it.',
    keys: '← → slide the Drop. ↑ turns it.',
    goals: [
      { act: 'move', need: 3, label: 'Slide' },
      { act: 'rotate', need: 2, label: 'Turn' },
    ],
    force: { flickDrop: false, holdDrop: false, buttons: false },
    hand: 'slide',
  },
  {
    title: 'The Drop button',
    touch: 'Press and hold ⤓ until its ring fills. The Drop slams straight down.',
    keys: 'Press Space. The Drop slams straight down.',
    goals: [{ act: 'drop', need: 2, label: 'Drop' }],
    force: { flickDrop: false, holdDrop: false, buttons: false },
    hand: 'button',
  },
  {
    title: 'Flick to drop',
    touch: 'Lift your finger, then flick straight down. Sideways swipes never drop it.',
    keys: '',
    goals: [{ act: 'flick', need: 2, label: 'Flick' }],
    force: { flickDrop: true, holdDrop: false, buttons: false },
    hand: 'flick',
    touchOnly: true,
  },
  {
    title: 'Hold to drop',
    touch: 'Touch below the Drop and hold still. It zips down to your finger and waits there for you.',
    keys: '',
    goals: [{ act: 'guide', need: 2, label: 'Hold' }],
    force: { flickDrop: false, holdDrop: true, buttons: false },
    hand: 'hold',
    touchOnly: true,
  },
];

/** The chips in free play, with what each one does in a line (shown when it's flipped). */
const CHIPS: { key: PracticeKey; label: string; ic: IconName; on: string; off: string; touchOnly?: boolean }[] = [
  { key: 'flickDrop', label: 'Flick', ic: 'flick', on: 'Flick is on: lift, then flick straight down to drop.', off: 'Flick is off: a downward swipe does nothing.', touchOnly: true },
  { key: 'holdDrop', label: 'Hold to drop', ic: 'hold', on: 'Hold to drop is on: hold still and the Drop comes down to your finger.', off: 'Hold to drop is off: holding still does nothing.', touchOnly: true },
  { key: 'ghost', label: 'Landing preview', ic: 'ghost', on: 'Landing preview is on: a dotted outline shows where it lands.', off: 'Landing preview is off.' },
  { key: 'buttons', label: 'Buttons', ic: 'pad', on: 'Buttons are on: a d-pad under the jar instead of dragging.', off: 'Buttons are off: drag the Drop with your finger.', touchOnly: true },
];

const SPEEDS: { v: SpeedSetting; label: string }[] = [
  { v: 'low', label: 'Slow' },
  { v: 'med', label: 'Med' },
  { v: 'hi', label: 'Fast' },
];

export interface PracticeHandlers {
  /** Skip the rest of the drills: straight to free play. */
  onSkip: () => void;
  /** Free play: a chip was flipped (the setting is already changed and saved). */
  onToggle: (key: PracticeKey) => void;
  onSpeed: (v: SpeedSetting) => void;
  /** Start the drills over. */
  onDrills: () => void;
  /** Leave (the settings stay as they are). */
  onDone: () => void;
}

/** The drills a device gets: all four on a touchscreen, the first two with keys. */
export function drillsFor(touch: boolean): Drill[] {
  return DRILLS.filter((d) => touch || !d.touchOnly);
}

export class PracticeBar {
  private readonly el: HTMLElement;
  private readonly hand: HTMLElement;
  private h: PracticeHandlers | null = null;

  constructor(app: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'practicebar';
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Practice Jar');
    app.appendChild(this.el);
    this.hand = document.createElement('div');
    this.hand.id = 'practicehand';
    this.hand.className = 'hidden';
    this.hand.setAttribute('aria-hidden', 'true');
    this.hand.innerHTML = '<i class="ph-dot"></i><i class="ph-ring"></i>';
    app.appendChild(this.hand);
  }

  bind(h: PracticeHandlers): void {
    this.h = h;
  }

  /** A drill: which one of how many, what to do, and how far along each goal is. */
  drill(i: number, list: Drill[], counts: number[], touch: boolean): void {
    const d = list[i];
    const pips = list.map((_, j) => `<i class="${j < i ? 'done' : j === i ? 'now' : ''}"></i>`).join('');
    this.el.className = 'drill';
    this.el.innerHTML = `
      <div class="pr-card">
        <div class="pr-step"><span>Drill ${i + 1} of ${list.length}</span><span class="pr-pips">${pips}</span><button class="pr-skip" id="pr-skip">Skip to free play</button></div>
        <b class="pr-title">${d.title}</b>
        <p class="pr-body">${touch ? d.touch : d.keys}</p>
        <div class="pr-goals">${d.goals.map((g, k) => this.goal(g.label, counts[k] ?? 0, g.need)).join('')}</div>
      </div>`;
    this.el.querySelector('#pr-skip')!.addEventListener('click', () => this.h?.onSkip());
  }

  /** Update the goal ticks in place (no re-render, so a tap on Skip mid-update still lands). */
  progress(list: Drill[], i: number, counts: number[]): void {
    const goals = this.el.querySelectorAll<HTMLElement>('.pr-goal');
    list[i].goals.forEach((g, k) => {
      const el = goals[k];
      if (!el) return;
      const n = Math.min(g.need, counts[k] ?? 0);
      el.classList.toggle('met', n >= g.need);
      el.querySelector('.pr-n')!.textContent = n >= g.need ? '✓' : `${n}/${g.need}`;
    });
  }

  /** The drill's goals are all met: a quick "Nice!" before the next one. */
  cheer(last: boolean): void {
    const card = this.el.querySelector('.pr-card');
    card?.classList.add('cheer');
    const t = this.el.querySelector('.pr-title');
    if (t) t.textContent = last ? 'All done! Now play around.' : 'Nice!';
  }

  /** Free play: the control chips, the speed, and the way out. */
  free(s: Settings, speed: SpeedSetting, touch: boolean, note = ''): void {
    this.el.className = 'free';
    const chips = CHIPS.filter((c) => touch || !c.touchOnly)
      .map((c) => `<button class="pr-chip${s[c.key] ? ' on' : ''}" data-k="${c.key}" aria-pressed="${s[c.key]}">${icon(c.ic)}<span>${c.label}</span><i class="pr-led"></i></button>`)
      .join('');
    const seg = SPEEDS.map((o) => `<button data-sp="${o.v}" class="${o.v === speed ? 'on' : ''}" aria-pressed="${o.v === speed}">${o.label}</button>`).join('');
    this.el.innerHTML = `
      <div class="pr-chips">${chips}</div>
      <p class="pr-note" aria-live="polite">${note || 'Flip these on and off: the next Drop uses them. Real games keep what you pick.'}</p>
      <div class="pr-row"><span class="pr-seg" role="group" aria-label="Speed">${seg}</span><button class="pr-link" id="pr-drills">${icon('retry')}Drills</button><button class="btn primary pr-done" id="pr-done">Keep &amp; exit</button></div>`;
    this.el.querySelectorAll<HTMLButtonElement>('.pr-chip').forEach((b) =>
      b.addEventListener('click', () => {
        const key = b.dataset.k as PracticeKey;
        s[key] = !s[key];
        const c = CHIPS.find((x) => x.key === key)!;
        b.classList.toggle('on', s[key]);
        b.setAttribute('aria-pressed', String(s[key]));
        this.el.querySelector('.pr-note')!.textContent = s[key] ? c.on : c.off;
        this.h?.onToggle(key);
      }),
    );
    this.el.querySelectorAll<HTMLButtonElement>('[data-sp]').forEach((b) =>
      b.addEventListener('click', () => {
        if (b.classList.contains('on')) return;
        this.el.querySelectorAll<HTMLButtonElement>('[data-sp]').forEach((x) => {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-pressed', String(x === b));
        });
        this.el.querySelector('.pr-note')!.textContent = `${b.textContent} speed: a fresh jar to feel it in.`;
        this.h?.onSpeed(b.dataset.sp as SpeedSetting);
      }),
    );
    this.el.querySelector('#pr-drills')!.addEventListener('click', () => this.h?.onDrills());
    this.el.querySelector('#pr-done')!.addEventListener('click', () => this.h?.onDone());
  }

  /** The hint finger, acting the drill out at (x, y) in CSS px of the app (null: hide it). */
  showHand(kind: Hand | null, x = 0, y = 0): void {
    if (!kind) {
      this.hand.className = 'hidden';
      return;
    }
    this.hand.className = `ph-${kind}`;
    this.hand.style.left = `${x}px`;
    this.hand.style.top = `${y}px`;
  }

  hide(): void {
    this.el.className = '';
    this.el.innerHTML = '';
    this.showHand(null);
  }

  private goal(label: string, n: number, need: number): string {
    const met = n >= need;
    return `<span class="pr-goal${met ? ' met' : ''}">${label}<span class="pr-n">${met ? '✓' : `${n}/${need}`}</span></span>`;
  }
}
