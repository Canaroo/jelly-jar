/**
 * Toon Blob cut-in: when a blob goes off, a slanted comic-book strip zips in from the left across the
 * top of the jar with the blob's face and its catchphrase in a speech bubble, holds for a beat, then
 * whooshes out to the right just as the blast lands. It plays *during* the blob's existing build-up
 * (TOON_FIRE_FRAMES), so it costs no extra time, and it covers only a band of the jar, so the
 * spotlight and the crouching Jellies stay in view.
 */
import type { ToonKind } from '@jelly/core';

/** Two lines each; one is picked at random, never the same twice in a row for a blob. */
export const TOON_LINES: Record<ToonKind, readonly string[]> = {
  boom: ['Watch the fuse!', 'Lights out, Jellies!'],
  zap: ["Yee-haw, lights on!", "Shocking, ain't it?!"],
  slick: ['Abraca-jelly!', 'Presto-pop!'],
};

const NAMES: Record<ToonKind, string> = { boom: 'Boom-Boom', zap: 'Zap-Zany', slick: 'Slick-O' };
const lastLine: Partial<Record<ToonKind, string>> = {};
let el: HTMLElement | null = null;
let timers: number[] = [];

function pickLine(kind: ToonKind): string {
  const lines = TOON_LINES[kind].filter((l) => l !== lastLine[kind]);
  const line = lines[Math.floor(Math.random() * lines.length)];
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
