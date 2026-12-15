/**
 * How to play (1.27): a swipeable comic strip. Five panels, one action each, drawn in inline SVG and
 * animated with CSS. Everything else (Sugar Rush, Toon Blobs, chains) is taught by its own card in play.
 */

import { C } from '../tokens';

const RED = C.red;
const BLUE = C.blue;
const YEL = C.yellow;
const INK = C.night8;

/** A Jelly with a face, centred on (x, y). */
export function jelly(x: number, y: number, color: string, face: 'happy' | 'wow' | 'eek' = 'happy', size = 1.35): string {
  const mouth =
    face === 'happy'
      ? `<path d="M${x - 5} ${y + 5} q5 5 10 0" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`
      : face === 'wow'
        ? `<ellipse cx="${x}" cy="${y + 7}" rx="3.6" ry="4.6" fill="${INK}"/>`
        : `<path d="M${x - 6} ${y + 7} q3 -3 6 0 q3 3 6 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
  const pupil = face === 'eek' ? 1.6 : 2.6;
  return `<g transform="translate(${x} ${y}) scale(${size}) translate(${-x} ${-y})">
    <rect x="${x - 18}" y="${y - 16}" width="36" height="32" rx="14" fill="${color}" stroke="${INK}" stroke-width="3"/>
    <rect x="${x - 11}" y="${y - 12}" width="12" height="5" rx="2.5" fill="${C.white}" opacity=".55"/>
    <circle cx="${x - 6.5}" cy="${y - 1}" r="5" fill="${C.white}" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="${x + 6.5}" cy="${y - 1}" r="5" fill="${C.white}" stroke="${INK}" stroke-width="1.6"/>
    <circle class="pu" cx="${x - 6}" cy="${y - 0.5}" r="${pupil}" fill="${INK}"/>
    <circle class="pu" cx="${x + 7}" cy="${y - 0.5}" r="${pupil}" fill="${INK}"/>
    ${mouth}
  </g>`;
}

/** A Drop: two halves side by side, centred on (0, 0) so it can be moved and spun as a group. */
export function drop(a: string, b: string): string {
  const half = (x: number, c: string, left: boolean) =>
    `<path d="${left ? `M${x + 36} -16 H${x + 14} a14 14 0 0 0 -14 14 v4 a14 14 0 0 0 14 14 H${x + 36} Z` : `M${x} -16 H${x + 22} a14 14 0 0 1 14 14 v4 a14 14 0 0 1 -14 14 H${x} Z`}" fill="${c}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
  return `${half(-36, a, true)}${half(0, b, false)}
    <rect x="-28" y="-12" width="14" height="5" rx="2.5" fill="${C.white}" opacity=".55"/>
    <rect x="8" y="-12" width="14" height="5" rx="2.5" fill="${C.white}" opacity=".55"/>`;
}

const finger = (x: number, y: number, cls = '') => `<text x="${x}" y="${y}" class="cx-finger ${cls}" font-size="34" text-anchor="middle">👆</text>`;

/** A comic sound effect: chunky outlined letters. */
const sfx = (x: number, y: number, word: string, color: string, cls = '', size = 30) =>
  `<text x="${x}" y="${y}" class="cx-sfx ${cls}" font-size="${size}" fill="${color}" text-anchor="middle">${word}</text>`;

/** A comic starburst behind a sound effect. */
function burst(x: number, y: number, r: number, color: string): string {
  const pts: string[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rr = i % 2 ? r * 0.62 : r;
    pts.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(' ')}" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
}

const floor = `<rect x="6" y="176" width="288" height="18" rx="6" fill="${INK}" opacity=".18"/>`;

interface Panel {
  tag: string;
  art: string;
  bubble: string;
  /** Where the speech bubble sits, as CSS (left/top in %), and which way its tail points. */
  bubbleAt: string;
  tail: 'left' | 'right';
  touch: string;
  keys: string;
}

const PANELS: Panel[] = [
  {
    tag: 'Slide!',
    art: `${floor}
      <g class="cx-slide"><g transform="translate(150 70)">${drop(RED, BLUE)}</g>${finger(150, 122)}</g>
      <g class="cx-lines"><path d="M40 60h40M30 76h46M44 92h30" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".35"/></g>
      ${jelly(256, 154, YEL, 'wow')}`,
    bubble: 'Wheee!',
    bubbleAt: 'right:4%;top:44%',
    tail: 'right',
    touch: 'Drag to slide',
    keys: '← → to slide',
  },
  {
    tag: 'Turn!',
    art: `${floor}
      <g transform="translate(150 84)"><g class="cx-spin">${drop(YEL, RED)}</g></g>
      <path class="cx-arc" d="M104 40 a54 54 0 0 1 92 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
      <path d="M196 40 l-12 -3 l6 12 z" fill="${INK}"/>
      <circle class="cx-ripple" cx="150" cy="150" r="10" fill="none" stroke="${C.white}" stroke-width="4"/>
      ${finger(150, 176, 'cx-tap')}
      ${jelly(46, 154, BLUE, 'happy')}`,
    bubble: 'Round we go!',
    bubbleAt: 'right:6%;top:58%',
    tail: 'left',
    touch: 'Tap to turn',
    keys: '↑ to turn',
  },
  {
    tag: 'Drop!',
    art: `${floor}
      <g class="cx-fall"><g transform="translate(130 40)">${drop(BLUE, YEL)}</g>
        <path d="M104 6v18M130 0v22M156 6v18" stroke="${INK}" stroke-width="3" stroke-linecap="round" opacity=".35" class="cx-speed"/></g>
      ${sfx(130, 196, 'THUNK!', C.white, 'cx-thunk', 22)}
      <g class="cx-press"><circle cx="248" cy="70" r="24" fill="${C.white}" stroke="${INK}" stroke-width="3"/>
        <path d="M248 56v24M238 72l10 10 10 -10M238 86h20" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></g>
      ${finger(254, 122, 'cx-hold')}
      ${jelly(40, 154, RED, 'eek')}`,
    bubble: 'Look out!',
    bubbleAt: 'left:5%;top:44%',
    tail: 'right',
    touch: 'Flick down or hold ⤓',
    keys: 'Space to drop',
  },
  {
    tag: 'Match!',
    art: `${floor}
      <g class="cx-row">${jelly(52, 154, RED, 'happy', 1.15)}${jelly(98, 154, RED, 'happy', 1.15)}${jelly(144, 154, RED, 'happy', 1.15)}</g>
      <g class="cx-land"><g transform="translate(204 154) scale(1.15)">${drop(RED, BLUE)}</g></g>
      <g class="cx-pop">${burst(120, 112, 54, YEL)}${sfx(120, 124, 'POP!', RED, '', 34)}</g>`,
    bubble: '4 in a row!',
    bubbleAt: 'right:5%;top:7%',
    tail: 'left',
    touch: 'Line up 4. POP!',
    keys: 'Line up 4. POP!',
  },
  {
    tag: 'Win!',
    art: `
      <rect x="90" y="40" width="120" height="140" rx="18" fill="${C.white}" opacity=".45" stroke="${INK}" stroke-width="3"/>
      <rect x="80" y="30" width="140" height="16" rx="8" fill="${C.white}" stroke="${INK}" stroke-width="3"/>
      <g class="cx-confetti">${[
        [100, 60, RED],
        [190, 70, BLUE],
        [130, 90, YEL],
        [170, 110, RED],
        [110, 130, BLUE],
        [200, 140, YEL],
        [150, 64, BLUE],
      ]
        .map(([x, y, c], i) => `<rect x="${x}" y="${y}" width="9" height="14" rx="2" fill="${c}" stroke="${INK}" stroke-width="1.6" style="--i:${i}"/>`)
        .join('')}</g>
      ${sfx(150, 126, 'YAY!', YEL, 'cx-yay', 36)}
      <g class="cx-hop">${jelly(44, 154, BLUE, 'wow')}</g><g class="cx-hop b">${jelly(256, 154, RED, 'happy')}</g>`,
    bubble: 'Empty jar!',
    bubbleAt: 'right:5%;top:4%',
    tail: 'left',
    touch: 'Pop them all to win',
    keys: 'Pop them all to win',
  },
];

export function howToHtml(touch: boolean): string {
  const panels = PANELS.map(
    (p, i) => `
    <figure class="cx-panel" style="--n:${i}" aria-label="${i + 1} of ${PANELS.length}: ${touch ? p.touch : p.keys}">
      <div class="cx-frame">
        <span class="cx-tag">${i + 1}. ${p.tag}</span>
        <svg viewBox="0 0 300 200" aria-hidden="true">${p.art}</svg>
        <span class="cx-bubble ${p.tail}" style="${p.bubbleAt}">${p.bubble}</span>
      </div>
      <figcaption>${touch ? p.touch : p.keys}</figcaption>
    </figure>`,
  ).join('');
  const dots = PANELS.map((_, i) => `<button class="cx-dot${i ? '' : ' on'}" data-i="${i}" aria-label="Panel ${i + 1}"></button>`).join('');
  return `
    <div class="comic">
      <div class="cx-strip" tabindex="0">${panels}</div>
      <div class="cx-nav">
        <button class="cx-arrow" data-step="-1" aria-label="Back" disabled>‹</button>
        <div class="cx-dots">${dots}</div>
        <button class="cx-arrow" data-step="1" aria-label="Next">›</button>
      </div>
      <p class="cx-swipe">${touch ? 'Swipe for more' : 'Use ‹ › or swipe'}</p>
    </div>`;
}

/** Wire up the strip: dots follow the swipe, arrows step a panel, the last panel turns the button into "Let's play!". */
export function bindHowTo(root: HTMLElement, done: HTMLButtonElement, onSkip: () => void, onPlay: () => void): void {
  const strip = root.querySelector<HTMLElement>('.cx-strip')!;
  const dots = [...root.querySelectorAll<HTMLButtonElement>('.cx-dot')];
  const [back, next] = [...root.querySelectorAll<HTMLButtonElement>('.cx-arrow')];
  const n = dots.length;
  const go = (i: number) => strip.scrollTo({ left: Math.max(0, Math.min(n - 1, i)) * strip.clientWidth, behavior: 'smooth' });
  const at = () => Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
  const update = () => {
    const i = at();
    dots.forEach((d, j) => d.classList.toggle('on', j === i));
    strip.querySelectorAll('.cx-panel').forEach((p, j) => p.classList.toggle('live', j === i));
    back.disabled = i === 0;
    next.disabled = i === n - 1;
    done.textContent = i === n - 1 ? "Let's play!" : 'Back';
    done.classList.toggle('primary', i === n - 1);
  };
  strip.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  back.addEventListener('click', () => go(at() - 1));
  next.addEventListener('click', () => go(at() + 1));
  dots.forEach((d) => d.addEventListener('click', () => go(Number(d.dataset.i))));
  done.addEventListener('click', () => (at() === n - 1 ? onPlay() : onSkip()));
  strip.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') go(at() + 1);
    else if (e.key === 'ArrowLeft') go(at() - 1);
    else return;
    e.preventDefault();
  });
  update();
}
