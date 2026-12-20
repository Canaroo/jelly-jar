import { JOURNEY, JOURNEY_STAGES, TOON_MIN_LEVEL, type JourneyStage } from '@jelly/core';
import { jelly } from './icons';
import { C } from '../tokens';
import { pointsHtml, pointsInfo, pointsLine } from './points';
import { leaderboardOn, stageBoard } from '../net/leaderboard';
import { beatenAlerts, takeYanked } from '../net/beaten';
import { mapSvg, SPEED_LABEL, WORLD_IDEAS, stageY, stateOf, worldLock } from './journeyMap';
import { journeyStars, loadJourney, nextStage, stageOpen } from './profile';
import { THEMES } from './stages';
import { toast } from './toast';
import { BADGE_NAME, badgeSvg, championKind } from './champion';

export interface JourneyHandlers {
  onPlay: (index: number) => void;
  onBack: () => void;
  /** Turns the map music on or off; returns whether it's on now. */
  onMusic: () => boolean;
  musicOn: () => boolean;
  /** A button sound. */
  onUi: () => void;
  /** A skull flag got pulled out (you took a stage back): a pop as it flies. */
  onYank?: () => void;
  /** The trophy (Journey finished, 3.24+): the party again. */
  onChamp?: () => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => v.toLocaleString();
const starsText = (k: number) => '★'.repeat(k);

let root: HTMLElement | null = null;

export const journeyShown = () => !!root?.isConnected && !root.classList.contains('hidden');

export function hideJourney(): void {
  root?.classList.add('hidden');
  root?.querySelector('.jsheet')?.classList.remove('on');
}

/** Open the map, scrolled to the current stage (or `focus`); `card` opens that stage's card at once. */
export function showJourney(h: JourneyHandlers, opts: { focus?: number; card?: number } = {}): void {
  const p = loadJourney();
  const flags = Object.fromEntries(beatenAlerts().map((a) => [a.stage, { rival: a.rival, rivalScore: a.rivalScore, crown: a.crown }]));
  const yanked = takeYanked();
  const { svg, height, current } = mapSvg(p, flags, yanked);
  if (yanked.length && h.onYank) window.setTimeout(h.onYank, 600);
  root ??= Object.assign(document.createElement('div'), { id: 'journey' });
  if (!root.isConnected) document.getElementById('app')!.append(root);
  const cur = JOURNEY[current];
  const champ = championKind();
  root.innerHTML = `
    <div class="jtop">
      <button class="jback" aria-label="Back">‹</button>
      <h1>Journey</h1>
      <button class="jsnd${h.musicOn() ? '' : ' off'}" aria-label="Map music">♪</button>
      ${
        champ // the badge rides in the stars pill, which then replays the celebration
          ? `<button class="jtot jtrophy${champ === 'gold' ? ' gold' : ''}" aria-label="${BADGE_NAME[champ]}, ${journeyStars(p)} stars: watch your celebration">${badgeSvg(champ, 'jt-svg')}★ ${journeyStars(p)} / ${JOURNEY_STAGES * 3}</button>`
          : `<div class="jtot" aria-label="Stars">★ ${journeyStars(p)} / ${JOURNEY_STAGES * 3}</div>`
      }
    </div>
    <div class="jmap">${svg}</div>
    <div class="jbottom"><button class="jplay" id="jplay">Play ${cur.label}<small>${esc(THEMES[cur.world].name)}, ${cur.twist ? esc(cur.twist.name) : WORLD_IDEAS[cur.world]}</small></button></div>
    <div class="jsheet" role="dialog" aria-modal="true"><div class="jcard"></div></div>`;
  root.classList.remove('hidden');
  const map = root.querySelector<HTMLElement>('.jmap')!;
  const sheet = root.querySelector<HTMLElement>('.jsheet')!;
  const focus = opts.focus !== undefined ? JOURNEY[opts.focus] : cur;
  requestAnimationFrame(() => {
    const svgH = map.querySelector('svg')!.getBoundingClientRect().height;
    map.scrollTop = (stageY(focus) / height) * svgH - map.clientHeight / 2 + 40;
  });
  root.querySelector('.jback')!.addEventListener('click', () => {
    h.onUi();
    h.onBack();
  });
  root.querySelector('.jtrophy')?.addEventListener('click', () => {
    h.onUi();
    h.onChamp?.();
  });
  root.querySelector('.jsnd')!.addEventListener('click', (e) => (e.currentTarget as HTMLElement).classList.toggle('off', !h.onMusic()));
  root.querySelector('#jplay')!.addEventListener('click', () => {
    h.onUi();
    openCard(cur, h);
  });
  map.addEventListener('click', (e) => {
    const g = (e.target as Element).closest<SVGGElement>('.jjar');
    if (!g) return;
    const st = JOURNEY[Number(g.dataset.stage)];
    const lock = worldLock(st.world, loadJourney());
    if (lock) return toast(`World ${st.world + 1}: ${lock.charAt(0).toLowerCase()}${lock.slice(1)}.`);
    if (!stageOpen(st.index, loadJourney())) return toast(`Clear ${JOURNEY[st.index - 1].label} first.`);
    h.onUi();
    openCard(st, h);
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.classList.remove('on');
  });
  if (opts.card !== undefined) openCard(JOURNEY[opts.card], h);
}

/** Someone passed your best here (2.7+): who, and the score that takes your place back. */
function beatenBanner(id: string): string {
  const a = beatenAlerts().find((x) => x.stage === id);
  if (!a) return '';
  const goal = a.crown ? 'take back #1' : `get back to #${a.before}`;
  return `<div class="jbeaten">${jelly(C.red, 'patch', '', 'jb-skull')}<span><b>${esc(a.rival)}</b> beat your ${n(a.my)} with <b>${n(a.rivalScore)}</b>${a.more ? ` (+${a.more} more)` : ''}.<br>Score <b>${n(a.rivalScore + 1)}</b> to ${goal}!</span></div>`;
}

function openCard(st: JourneyStage, h: JourneyHandlers): void {
  const sheet = root!.querySelector<HTMLElement>('.jsheet')!;
  const card = sheet.querySelector<HTMLElement>('.jcard')!;
  const p = loadJourney();
  const best = p[st.id];
  const t = THEMES[st.world];
  const tiers = [0, st.targets[0], st.targets[1]];
  const have = best?.stars ?? 0;
  const nextT = have >= 1 && have < 3 ? tiers[have] : null;
  const toNext = nextT !== null && best ? Math.max(0, nextT - best.score) : 0;
  const pct = best ? Math.min(100, Math.round((best.score / st.targets[1]) * 100)) : 0;
  const pts = pointsInfo(st.speed, st.par, st.level >= TOON_MIN_LEVEL);
  card.innerHTML = `
    ${st.twist ? '<div class="jflag">Special stage!</div>' : '<div class="jgrab"></div>'}
    <div class="jrow"><div class="jbadge" style="background:${t.accent}">${st.label}</div>
      <div><h2>${esc(t.name)}</h2><div class="jsub"><span>World ${st.world + 1}</span><span>${WORLD_IDEAS[st.world]}</span><span>${SPEED_LABEL[st.speed]}</span></div></div></div>
    ${st.twist ? `<div class="jtwist">The twist: ${esc(st.twist.text)}</div>` : ''}
    ${beatenBanner(st.id)}
    <div class="jtgt">
      <div class="${have >= 1 ? 'got' : ''}"><span>★</span>Clear it</div>
      <div class="${have >= 2 ? 'got' : ''}"><span>★★</span>${n(st.targets[0])}</div>
      <div class="${have >= 3 ? 'got' : ''}"><span>★★★</span>${n(st.targets[1])}</div>
    </div>
    <div class="jbest">${best ? `Your best: ${n(best.score)}. ${nextT !== null ? `${n(toNext)} more for the next star!` : 'All 3 stars!'}` : 'Not cleared yet. Everyone gets this same jar.'}</div>
    <div class="jbar"><i style="width:${pct}%"></i></div>
    <details class="jpts"><summary><span>${esc(pointsLine(pts))}</span><b>How points work</b></summary>${pointsHtml(pts)}</details>
    ${leaderboardOn() ? `<div class="jboard"><h3>World top 50</h3><ol class="jrows"><li class="jwait">Loading…</li></ol></div>` : ''}
    <button class="jplay" id="jgo">${best ? 'Play again' : 'Play'} ${st.label}</button>`;
  sheet.classList.add('on');
  card.querySelector('#jgo')!.addEventListener('click', () => {
    h.onUi();
    sheet.classList.remove('on');
    h.onPlay(st.index);
  });
  const ol = card.querySelector<HTMLElement>('.jrows');
  if (ol) {
    stageBoard(st.id)
      .then((rows) => {
        if (!ol.isConnected) return;
        ol.innerHTML = rows.length
          ? rows.map((r, i) => `<li class="${r.mine ? 'mine' : ''}"><b>${i + 1}</b><span>${esc(r.name)}</span><em>${starsText(r.stars)}</em><i>${n(r.score)}</i></li>`).join('')
          : '<li class="jwait">No scores yet. Be the first!</li>';
      })
      .catch(() => ol.isConnected && (ol.innerHTML = '<li class="jwait">Can’t reach the world scores right now.</li>'));
  }
}

/** For the result card: is there a stage after this one, and can it be played now? */
export function stageAfter(index: number): JourneyStage | null {
  const next = JOURNEY[index + 1];
  return next && stageOpen(next.index, loadJourney()) ? next : null;
}

export { nextStage, stateOf };
