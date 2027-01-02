import { CANDY_NAMES, KITCHEN, type Color, type JourneyStage, type Order } from '@jelly/core';
import { loadJourney } from './profile';
import { hideOverlay, show } from './screens';

/** The Candy Kitchen's trial menu and picture guide (only the trial build opens them; see main.ts). */
type Picture = (size: 1 | 2 | 3, color: Color) => string;

const FLAVOR = ['red', 'blue', 'yellow'];
/** "2 Bonbons", "1 red Jawbreaker". */
export const orderText = (o: Pick<Order, 'size' | 'color' | 'need'>): string => `${o.need} ${o.color === null ? '' : `${FLAVOR[o.color]} `}${CANDY_NAMES[o.size]}${o.need > 1 ? 's' : ''}`;
export const ordersText = (os: readonly Pick<Order, 'size' | 'color' | 'need'>[]): string => os.map(orderText).join(', ').replace(/, ([^,]*)$/, ' and $1');

export function showKitchenMenu(pic: Picture, h: { onPlay: (index: number) => void; onGuide: () => void }): void {
  const best = loadJourney();
  const row = (s: JourneyStage) => {
    const b = best[s.id];
    const o = s.kitchen!.rules.orders;
    return `<button class="btn kt-stage" data-i="${s.index}"><span class="kt-no">${s.label}</span><span class="kt-what"><b>${s.kitchen!.name}</b><span class="kt-want" role="img" aria-label="${s.kitchen!.jellies} Jellies. Bonus: ${ordersText(o)}"><small class="kt-j">${s.kitchen!.jellies} Jellies</small>${o.flatMap((q) => Array.from({ length: q.need }, (_, i) => `<img class="s${q.size}" src="${pic(q.size, q.color ?? (i as Color))}" alt="" />`)).join('')}${b ? `<small>Best ${b.score.toLocaleString('en-US')}</small>` : ''}</span></span><span class="kt-stars" aria-label="${b?.stars ?? 0} of 3 stars">${[1, 2, 3].map((n) => `<i class="${(b?.stars ?? 0) >= n ? 'on' : ''}">★</i>`).join('')}</span></button>`;
  };
  show(`
    <h1 class="tab">Candy Kitchen</h1>
    <div class="kt-pic" aria-hidden="true"><img src="${pic(1, 0)}" alt="" /><img src="${pic(3, 1)}" alt="" /><img src="${pic(2, 2)}" alt="" /></div>
    <p class="note">Three trial stages. Same jar and same Drops every try.</p>
    ${KITCHEN.map(row).join('')}
    <button class="btn" id="kt-how">How it works</button>
  `);
  document.querySelectorAll<HTMLElement>('.kt-stage').forEach((b) =>
    b.addEventListener('click', () => {
      hideOverlay();
      h.onPlay(Number(b.dataset.i));
    }),
  );
  document.getElementById('kt-how')!.addEventListener('click', h.onGuide);
}

export function showKitchenGuide(pic: Picture, onDone: () => void, label: string): void {
  const img = (s: 1 | 2 | 3, c: Color) => `<img class="s${s}" src="${pic(s, c)}" alt="" />`;
  const pills = [0, 1, 2, 3].map(() => '<i class="kt-half"></i>').join('');
  show(`
    <h1 class="tab">How it works</h1>
    <ol class="kt-guide">
      <li><span class="kt-eq" aria-hidden="true">${pills}<em>▶</em>${img(1, 0)}</span><p><b>Match 4 to make candy.</b> They squeeze into a Gumdrop, which still counts as its color.</p></li>
      <li><span class="kt-eq" aria-hidden="true">${img(1, 0)}<em>+</em>${img(1, 1)}<em>▶</em>${img(2, 1)}</span><p><b>Touch two to grow it.</b> Same size, any colors, and corners count. The newest one picks the color.</p></li>
      <li><span class="kt-eq" aria-hidden="true">${img(2, 1)}<em>+</em>${img(2, 2)}<em>▶</em>${img(3, 2)}</span><p><b>Growing candy eats every Jelly it touches,</b> any color. It pushes pills aside.</p></li>
      <li><p><b>Look before you drop:</b> candies about to merge glow and lean in, and the Jellies they would eat start to shake.</p></li>
      <li><p><b>Clear every Jelly to win.</b> One big bite scores far more than little ones, and orders at the top are a bonus.</p></li>
    </ol>
    <button class="btn primary" id="kt-ok">${label}</button>
  `);
  document.getElementById('kt-ok')!.addEventListener('click', onDone);
}
