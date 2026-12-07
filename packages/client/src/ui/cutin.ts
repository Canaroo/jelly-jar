/**
 * Toon Blob cut-in: when a blob goes off, a slanted comic-book strip zips in from the left across the
 * top of the jar with the blob's face and its catchphrase in a speech bubble, holds for a beat, then
 * whooshes out to the right just as the blast lands. It plays *during* the blob's existing build-up
 * (TOON_FIRE_FRAMES), so it costs no extra time, and it covers only a band of the jar, so the
 * spotlight and the crouching Jellies stay in view.
 */
import type { ToonKind } from '@jelly/core';

/** Four lines each, dealt from a shuffled deck per blob: all four come up before any repeats, never twice in a row. */
export const TOON_LINES: Record<ToonKind, readonly string[]> = {
  boom: ['Lights out, Jellies!', "I've got a short fuse!", 'Anger management? Pass.', 'Hit the deck, squishies!'],
  zap: ['Yee-haw, lights on!', "Shocking, ain't it?!", 'Reach for the sky!', 'Draw, ya varmints!'],
  slick: ["Now you don't!", 'Pick a color, any color!', 'Abraca-jelly!', 'No refunds, folks!'],
};

const NAMES: Record<ToonKind, string> = { boom: 'Boom-Boom', zap: 'Zap-Zany', slick: 'Ka-Poof' };
const deck: Partial<Record<ToonKind, string[]>> = {};
const lastLine: Partial<Record<ToonKind, string>> = {};
let el: HTMLElement | null = null;
let timers: number[] = [];

function pickLine(kind: ToonKind): string {
  let d = deck[kind];
  if (!d?.length) {
    d = [...TOON_LINES[kind]];
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    // a fresh deck never opens with the line that closed the last one
    if (d.length > 1 && d[d.length - 1] === lastLine[kind]) [d[0], d[d.length - 1]] = [d[d.length - 1], d[0]];
    deck[kind] = d;
  }
  const line = d.pop()!;
  lastLine[kind] = line;
  return line;
}

/**
 * Shows the strip over the jar. `jar` is the jar's box on screen; `pic` the blob's portrait (a data
 * URL, or a promise of one: it pops in when ready); `seconds` how long until the blast. It slides in,
 * holds, and whooshes out a moment before the blast, timed by the clock (not CSS percentages).
 */
export function showCutIn(kind: ToonKind, pic: string | Promise<string>, jar: { left: number; top: number; width: number; height: number }, seconds: number): void {
  if (!el) {
    el = document.createElement('div');
    el.id = 'cutin';
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  const line = pickLine(kind);
  el.className = `cutin k-${kind}`;
  el.innerHTML = `
    <div class="ci-band">
      <div class="ci-lines"></div>
      <img class="ci-pic" alt="" />
      <div class="ci-talk">
        <div class="ci-bubble">${line}</div>
        <div class="ci-name">${NAMES[kind]}!</div>
      </div>
    </div>`;
  const s = el.style;
  s.left = `${jar.left}px`;
  s.width = `${jar.width}px`;
  s.top = `${jar.top + jar.height * 0.1}px`;
  s.setProperty('--ci-h', `${Math.max(96, Math.min(150, jar.width * 0.36))}px`);
  const img = el.querySelector<HTMLImageElement>('.ci-pic')!;
  void Promise.resolve(pic).then((src) => {
    img.src = src;
    img.classList.add('on');
  });
  timers.forEach(clearTimeout);
  el.classList.add('go');
  void el.offsetWidth; // start from off-screen left
  const box = el;
  timers = [
    window.setTimeout(() => box.classList.add('in'), 16),
    window.setTimeout(() => box.classList.add('out'), Math.max(700, (seconds - 0.32) * 1000)),
    window.setTimeout(() => hideCutIn(), seconds * 1000 + 150),
  ];
}

export function hideCutIn(): void {
  if (!el) return;
  el.classList.remove('go', 'in', 'out');
  el.innerHTML = '';
}
