/**
 * The world leaderboard's top 3, as a little candy podium: #1 in the middle wears the Jelly Crown,
 * #2 (left) holds up the silver spoon, #3 (right) proudly holds the bronze plunger.
 * Drawn in the same inline-SVG style as the menus' Jellies (ui/howto.ts), animated with CSS.
 */
import { jelly } from './howto';
import { WEAR } from './icons';
import { RAINBOW_COLORS } from './stages';

const INK = '#1a1030';
const RED = '#ff2a55';
const BLUE = '#0088ff';
const YEL = '#ffbe00';

export type Place = 1 | 2 | 3;

export interface PodiumEntry {
  name: string;
  score: number;
  /** 0-based. */
  level: number;
  mine: boolean;
}

/** Fixed per place, so the prizes are easy to recognise. */
const PLACE = {
  1: { color: YEL, prize: 'Jelly Crown', metal: 'gold' },
  2: { color: BLUE, prize: 'Silver Spoon', metal: 'silver' },
  3: { color: RED, prize: 'Bronze Plunger', metal: 'bronze' },
} as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A gooey gold crown: three drippy points with candy gems, sitting on the Jelly's head. */
function crown(): string {
  return `<g class="pz-crown">
    <path d="M-17 -18 L-19 -36 L-9 -27 L0 -41 L9 -27 L19 -36 L17 -18 Q0 -13 -17 -18 Z" fill="#ffd23a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M-15 -21 Q0 -16 15 -21" fill="none" stroke="#e59b00" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M-12 -18 q0 4 -2.4 6 q-2.4 -2 -1 -6 Z" fill="#ffd23a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M7 -17 q0 5 2.6 7 q2.6 -2 1 -7 Z" fill="#ffd23a" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle cx="0" cy="-30" r="3.2" fill="${RED}" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="-11" cy="-24" r="2.4" fill="${BLUE}" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="11" cy="-24" r="2.4" fill="${BLUE}" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="-19" cy="-36" r="2.2" fill="#fff3b0" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="0" cy="-41" r="2.4" fill="#fff3b0" stroke="${INK}" stroke-width="1.4"/>
    <circle cx="19" cy="-36" r="2.2" fill="#fff3b0" stroke="${INK}" stroke-width="1.4"/>
    <path d="M-6 -35 l3 -4" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/>
  </g>`;
}

let rbIds = 0;

/**
 * The Rainbow Legend's crown (3.34+): taller than the Jelly Crown, five points, a band of rainbow stripes with a
 * gem of every color, a little rainbow arching over the top and a glint. Drawn on the Rainbow Legend's champion.
 */
function rainbowCrown(): string {
  const id = `rbc${++rbIds}`;
  const rb = RAINBOW_COLORS;
  const stops = rb.map((c, i) => `<stop offset="${(i / (rb.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('');
  // five points: the outline, tips at these x/y
  const tips: [number, number][] = [[-21, -40], [-11, -46], [0, -52], [11, -46], [21, -40]];
  const d = `M-18 -18 L-21 -40 L-14 -29 L-11 -46 L-5 -31 L0 -52 L5 -31 L11 -46 L14 -29 L21 -40 L18 -18 Q0 -13 -18 -18 Z`;
  const gems = tips.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === 2 ? 3.4 : 2.7}" fill="${rb[[0, 1, 2, 4, 5][i]]}" stroke="${INK}" stroke-width="1.5"/>`).join('');
  const bandGems = [-12, -4, 4, 12].map((x, i) => `<rect x="${x - 2.4}" y="-24.5" width="4.8" height="4.8" rx="1" transform="rotate(45 ${x} -22)" fill="${rb[[0, 2, 3, 5][i]]}" stroke="${INK}" stroke-width="1.3"/>`).join('');
  const arcs = rb.map((c, i) => `<path d="M${-15 + i * 1.6} -54 A${15 - i * 1.6} ${12 - i * 1.4} 0 0 1 ${15 - i * 1.6} -54" fill="none" stroke="${c}" stroke-width="1.7"/>`).join('');
  return `<g class="pz-crown pz-rbcrown">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">${stops}</linearGradient></defs>
    <g class="pz-rbarc" opacity=".9">${arcs}</g>
    <path d="${d}" fill="url(#${id})" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M-17 -21 Q0 -16 17 -21" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".35"/>
    <path d="M-16 -26 Q0 -21 16 -26" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".35"/>
    ${bandGems}${gems}
    <path d="M-7 -40 l3 -6" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>
  </g>`;
}

/** A little stubby jelly arm reaching up from the body's side, ending in a round fist at (fx, fy). */
const arm = (sx: number, sy: number, fx: number, fy: number, color: string) =>
  `<path d="M${sx} ${sy} Q${(sx + fx) / 2 + (fx > 0 ? 6 : -6)} ${(sy + fy) / 2 + 4} ${fx} ${fy}" fill="none" stroke="${INK}" stroke-width="8.5" stroke-linecap="round"/>
   <path d="M${sx} ${sy} Q${(sx + fx) / 2 + (fx > 0 ? 6 : -6)} ${(sy + fy) / 2 + 4} ${fx} ${fy}" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round"/>
   <circle cx="${fx}" cy="${fy}" r="4.6" fill="${color}" stroke="${INK}" stroke-width="2.2"/>`;

/** The silver spoon, held up high on the right like a trophy (a glint runs down it). */
function spoon(): string {
  return `<g class="pz-prop">
    <g transform="rotate(18 25 -22)">
      <rect x="22.6" y="-38" width="5" height="30" rx="2.5" fill="#dfe6f2" stroke="${INK}" stroke-width="2.2"/>
      <ellipse cx="25" cy="-46" rx="8" ry="11" fill="#e8eef8" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="25" cy="-45" rx="4.6" ry="7" fill="#b9c4d6"/>
      <path d="M21 -52 q2 -4 5 -4" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" class="pz-glint"/>
    </g>
    ${arm(20, 2, 27, -14, BLUE)}
  </g>`;
}

/**
 * The bronze plunger, the classic shape (handle, round dome cup, flat rim), hoisted high in one fist
 * like a scepter, cup end up.
 */
function plunger(): string {
  return `<g class="pz-prop">
    <g transform="rotate(-14 -26 -24)">
      <rect x="-28.5" y="-42" width="5" height="36" rx="2.5" fill="#d79a5c" stroke="${INK}" stroke-width="2.2"/>
      <rect x="-27.6" y="-40" width="1.6" height="30" rx=".8" fill="#f6cf9f" opacity=".85"/>
      <path d="M-37 -51 A11 11 0 0 0 -15 -51 Z" fill="#a9561f" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M-32 -47 q2 3.5 6 4.5" fill="none" stroke="#f3b27a" stroke-width="2" stroke-linecap="round" class="pz-glint"/>
      <rect x="-39.5" y="-56" width="27" height="5.5" rx="2.75" fill="#8a4316" stroke="${INK}" stroke-width="2.2"/>
    </g>
    ${arm(-20, 2, -28, -14, RED)}
  </g>`;
}

/** A sparkle: four-pointed star. */
const sparkle = (x: number, y: number, r: number, cls = '') =>
  `<path class="pz-spark ${cls}" d="M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z" fill="#fff7c2"/>`;

/** The place's Jelly with its prize, as a standalone SVG (podium, and the result-screen celebration). */
export function prizeJelly(place: Place, cls = '', rainbow = false, chef = false): string {
  const p = PLACE[place];
  const face = place === 1 ? 'happy' : place === 2 ? 'wow' : 'happy';
  const extras =
    place === 1
      ? rainbow
        ? `${rainbowCrown()}${sparkle(-30, -40, 5, 's1')}${sparkle(29, -50, 4.4, 's2')}${sparkle(31, -10, 3.4, 's3')}${sparkle(-31, -6, 3, 's2')}`
        : `${chef ? `<g transform="translate(0 -1) scale(1.05)">${WEAR.chef}</g>` : crown()}${sparkle(-26, -32, 5, 's1')}${sparkle(25, -40, 4, 's2')}${sparkle(29, -8, 3.4, 's3')}`
      : place === 2
        ? `${spoon()}${sparkle(36, -58, 4, 's1')}`
        : `<g transform="scale(-1 1)">${plunger()}</g>${sparkle(42, -64, 3.6, 's2')}`; // on its outer (right) side, clear of #1
  // the prize is drawn behind the body (arms hold it from the side), the crown on top
  const body = jelly(0, 0, p.color, face, 1);
  return `<svg class="pz-jelly pz-${place} ${cls}" viewBox="-38 -60 76 82" aria-label="${rainbow ? 'Rainbow Crown' : p.prize}">
    <ellipse cx="0" cy="18" rx="20" ry="3.6" fill="${INK}" opacity=".25"/>
    ${place === 1 ? body + extras : extras + body}
  </svg>`;
}

/** The podium block's numeral and plinth. */
function block(place: Place, e: PodiumEntry | undefined): string {
  const p = PLACE[place];
  return `<div class="pd-spot pd-${place} ${e ? '' : 'empty'} ${e?.mine ? 'me' : ''}">
    <div class="pd-top">
      ${e ? prizeJelly(place) : `<div class="pd-ghost">?</div>`}
    </div>
    <div class="pd-block pd-${p.metal}"><b>${place}</b></div>
    <div class="pd-who">
      ${e ? `<b>${esc(e.name)}${e.mine ? ' <i class="you">you</i>' : ''}</b><span class="pd-pts">${e.score.toLocaleString()}</span><small>Level ${e.level + 1}</small>` : '<small>Up for grabs!</small>'}
    </div>
  </div>`;
}

/** The podium for the top 3 (empty places say "Up for grabs!"). Order on screen: 2, 1, 3. */
export function podiumHtml(top: PodiumEntry[]): string {
  return `<div class="podium" role="list" aria-label="Top 3">${block(2, top[1])}${block(1, top[0])}${block(3, top[2])}</div>`;
}

export const PRIZE_NAME = (place: Place) => PLACE[place].prize;

const CHEER = {
  1: { title: 'Crowned!', line: 'The Jelly Crown is yours. Wear it wobbly.' },
  2: { title: 'Silver Spoon!', line: 'Not born with it. Earned it.' },
  3: { title: 'Bronze Plunger!', line: 'Hold it high. Don\u2019t ask where it\u2019s been.' },
} as const;

/**
 * The result screen's moment for a top-3 world finish: the place's Jelly pops up with its prize,
 * confetti bursts out of it, and a title line ("Crowned!") with where the run landed.
 */
export function celebrate(host: HTMLElement, place: Place, where: string): void {
  const c = CHEER[place];
  host.classList.add('celebrate', `cel-${place}`);
  host.innerHTML = `
    <div class="cel-art">${prizeJelly(place, 'cel-jelly')}</div>
    <div class="cel-title">${c.title}</div>
    <div class="cel-where">${where}</div>
    <div class="cel-line">${c.line}</div>`;
  const art = host.querySelector<HTMLElement>('.cel-art')!;
  const colors = place === 1 ? ['#ffd23a', '#ffbe00', '#fff3b0', '#ff2a55', '#0088ff'] : place === 2 ? ['#e8eef8', '#b9c4d6', '#0088ff', '#fff'] : ['#d79a5c', '#a9561f', '#ff2a55', '#fff'];
  const burst = (n: number, delay: number) =>
    setTimeout(() => {
      for (let i = 0; i < n; i++) {
        const el = document.createElement('i');
        el.className = 'cel-confetti';
        const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
        const v = 70 + Math.random() * 120;
        el.style.cssText = `--dx:${(Math.cos(a) * v).toFixed(0)}px;--dy:${(Math.sin(a) * v).toFixed(0)}px;--rr:${Math.round(Math.random() * 720 - 360)}deg;background:${colors[i % colors.length]};animation-delay:${(Math.random() * 0.12).toFixed(2)}s`;
        art.appendChild(el);
        setTimeout(() => el.remove(), 1600);
      }
    }, delay);
  burst(26, 380);
  burst(18, 1100);
}
