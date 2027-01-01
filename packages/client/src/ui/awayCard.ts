import { ALL_STAGES } from '@jelly/core';
import type { SpeedSetting } from '@jelly/core';
import { endlessBoard, type BeatenAlert } from '../net/beaten';
import { stageTheme } from './stages';
import { icon, jelly, speedJelly } from './icons';
import { C } from '../tokens';

/**
 * "While you were away…" (2.7+): the card that says someone passed your best on Journey stages since you last
 * played, with a "Get it back!" for each. It sits over the home screen; see net/beaten.ts for how it's spotted.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => v.toLocaleString('en-US');
const MAX_ROWS = 5;
const SPEED: Record<SpeedSetting, string> = { low: `${speedJelly('low', 'aw-sj')}Slow`, med: `${speedJelly('med', 'aw-sj')}Medium`, hi: `${speedJelly('hi', 'aw-sj')}Fast` };

let el: HTMLElement | null = null;

export const awayShown = () => !!el && !el.classList.contains('hidden');

export function hideAway(): void {
  el?.classList.add('hidden');
}

/** Stage key "2-3" → its index, its label as players see it ("2-5", 3.24+), its place name (or a special stage's twist name). */
export function stageLabel(id: string): { index: number; label: string; name: string } {
  const st = ALL_STAGES.find((s) => s.id === id)!;
  return { index: st.index, label: st.label, name: st.kitchen ? st.kitchen.name : st.duet ? st.duet.name : st.twist ? st.twist.name : stageTheme(st).name };
}

/** One row: a Journey stage (Get it back!) or an Endless board (Play Endless, 2.8+). */
function rowHtml(a: BeatenAlert, i: number): string {
  const eb = endlessBoard(a.stage);
  const more = a.more > 0 ? ` <span class="aw-more">(+${a.more} more)</span>` : '';
  const head = a.crown ? `${icon('crown', 'aw-crown')}<b>${eb ? 'Your #1 was taken!' : 'Your crown was stolen!'}</b>` : `<b>${esc(a.rival)}</b> slipped past you`;
  const where = eb
    ? `<span class="aw-id aw-e">${SPEED[eb.speed]}</span><span class="aw-name">${eb.period === 'week' ? 'This week' : 'All time'}</span>`
    : `<span class="aw-id">${stageLabel(a.stage).label}</span><span class="aw-name">${esc(stageLabel(a.stage).name)}</span>`;
  const go = eb ? `<button class="btn primary aw-go" data-speed="${eb.speed}">Play Endless</button>` : `<button class="btn primary aw-go" data-stage="${a.stage}">Get it back!</button>`;
  return `<li style="--i:${i}">
    <div class="aw-stage">${where}</div>
    <div class="aw-what">${head}${more}</div>
    <div class="aw-score"><span class="aw-them">${esc(a.rival)} <b>${n(a.rivalScore)}</b></span><span class="aw-vs">vs</span><span class="aw-you">your <b>${n(a.my)}</b></span></div>
    <div class="aw-rank">#${a.before} → #${a.after}</div>
    ${go}
  </li>`;
}

export function showAway(alerts: BeatenAlert[], h: { onPlay: (index: number) => void; onEndless: (speed: SpeedSetting) => void; onLater: () => void }): void {
  el ??= Object.assign(document.createElement('div'), { id: 'away', className: 'hidden' });
  if (!el.isConnected) document.getElementById('app')!.append(el);
  const rows = alerts.slice(0, MAX_ROWS);
  const extra = alerts.length - rows.length;
  const journey = rows.filter((a) => !endlessBoard(a.stage));
  const endless = rows.filter((a) => endlessBoard(a.stage));
  const both = journey.length > 0 && endless.length > 0;
  const isStage = (a: BeatenAlert) => !endlessBoard(a.stage);
  const things = `${alerts.length} ${alerts.every(isStage) ? 'stages' : 'boards'}`;
  el.innerHTML = `
    <div class="aw-card" role="dialog" aria-modal="true" aria-label="While you were away">
      <div class="aw-skull" aria-hidden="true">${jelly(C.red, 'patch', '', 'aw-pj')}</div>
      <h2 class="aw-title">While you were away…</h2>
      <p class="aw-sub">${alerts.length === 1 ? 'Someone beat your best. The jar remembers.' : `Your bests got beaten on ${things}!`}</p>
      ${both ? '<h3 class="aw-sec">Journey</h3>' : ''}
      ${journey.length ? `<ul class="aw-list">${journey.map(rowHtml).join('')}</ul>` : ''}
      ${endless.length ? '<h3 class="aw-sec">Endless</h3>' : ''}
      ${endless.length ? `<ul class="aw-list">${endless.map((a, i) => rowHtml(a, i + journey.length)).join('')}</ul>` : ''}
      ${extra > 0 ? `<p class="aw-extra">…and ${extra} more${alerts.slice(MAX_ROWS).some(isStage) ? ', flagged on the map' : ''}</p>` : ''}
      <button class="btn aw-later">Later</button>
    </div>`;
  el.classList.remove('hidden');
  el.querySelectorAll<HTMLElement>('.aw-go').forEach((b) =>
    b.addEventListener('click', () => {
      hideAway();
      if (b.dataset.speed) h.onEndless(b.dataset.speed as SpeedSetting);
      else h.onPlay(stageLabel(b.dataset.stage!).index);
    }),
  );
  el.querySelector('.aw-later')!.addEventListener('click', () => {
    hideAway();
    h.onLater();
  });
}
