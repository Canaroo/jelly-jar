import { ALL_STAGES, JOURNEY, JOURNEY_STAGES, MIRROR, MIRROR_FIRST, RAINBOW, TOON_MIN_LEVEL, type JourneyStage } from '@jelly/core';
import { jelly } from './icons';
import { C } from '../tokens';
import { pointsHtml, pointsInfo, pointsLine } from './points';
import { leaderboardOn, stageBoard } from '../net/leaderboard';
import { beatenAlerts, takeYanked } from '../net/beaten';
import { doorY, mapSvg, mirrorLock, mirrorMapSvg, rainbowLock, rainbowShown, SPEED_LABEL, WORLD_IDEAS, stageY, stateOf, worldLock } from './journeyMap';
import { journeyStars, loadJourney, mirrorShown, mirrorStars, nextStage, stageOpen } from './profile';
import { MIRROR_INK, MIRROR_NAME } from './stages';
import { stageTheme } from './stages';
import { toast } from './toast';
import { BADGE_NAME, badgeSvg, championKind } from './champion';
import { barOf, loadPeak, peakLine, peakOf, savePeak, type Peak } from './peak';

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
  /** Rainbow Ribbon just appeared on the map (3.33+): its fanfare. */
  onReveal?: () => void;
}

/** Rainbow Ribbon's reveal has been played on this device (3.33+). */
const REVEAL_KEY = 'jellyjar.rainbow.seen';
const revealSeen = () => {
  try {
    return !!localStorage.getItem(REVEAL_KEY);
  } catch {
    return true;
  }
};
let lastHandlers: JourneyHandlers | null = null;

/** Mirror Manor's reveal has been played on this device (3.37+). */
const MIRROR_REVEAL_KEY = 'jellyjar.mirror.seen';
const seen = (key: string) => {
  try {
    return !!localStorage.getItem(key);
  } catch {
    return true;
  }
};

/** Which map is showing: the Journey's, or Mirror Manor's (3.37+), kept between visits. */
type MapView = 'journey' | 'mirror';
const VIEW_KEY = 'jellyjar.map.view';
let view: MapView = (() => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'mirror' ? 'mirror' : 'journey';
  } catch {
    return 'journey';
  }
})();
function setView(v: MapView): void {
  view = v;
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    /* storage blocked */
  }
}

/**
 * Mirror Manor's reveal, once (after the Rainbow Legend party): the Journey's map glides to the very top, where a
 * magic mirror has appeared at the end of the rainbow, shimmering in, and a banner says what it is.
 */
function playMirrorReveal(): void {
  const p = loadJourney();
  if (!root || view !== 'journey' || seen(MIRROR_REVEAL_KEY) || !mirrorShown(p)) return;
  try {
    localStorage.setItem(MIRROR_REVEAL_KEY, '1');
  } catch {
    /* storage blocked */
  }
  const map = root.querySelector<HTMLElement>('.jmap')!;
  map.classList.add('mreveal');
  const svg = map.querySelector('svg')!;
  const y = (doorY / svg.viewBox.baseVal.height) * svg.getBoundingClientRect().height - map.clientHeight / 2 + 80;
  map.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  const banner = Object.assign(document.createElement('div'), {
    className: 'jreveal mirror',
    innerHTML: `A magic mirror appeared!<small>${MIRROR_NAME}: the whole Journey, mirrored</small>`,
  });
  banner.setAttribute('role', 'status');
  root.append(banner);
  window.setTimeout(() => banner.remove(), 4200);
  lastHandlers?.onReveal?.();
}

/** Step through the mirror (or back): the map turns over like a pane of glass and shows the other side. */
function swapView(h: JourneyHandlers, to: MapView): void {
  setView(to);
  const map = root?.querySelector<HTMLElement>('.jmap');
  if (!map || reducedMotion()) return showJourney(h);
  map.classList.add('jturn-out');
  window.setTimeout(() => {
    showJourney(h);
    root?.querySelector('.jmap')?.classList.add('jturn-in');
  }, 260);
}
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A small oval looking-glass, for the button that steps between the maps. */
const MIRROR_ICON = `<svg viewBox="0 0 24 28" width="22" height="26" aria-hidden="true"><ellipse cx="12" cy="12" rx="8.5" ry="10.5" fill="${MIRROR_INK}" stroke="currentColor" stroke-width="2.6"/><path d="M8 8 l4 -4" stroke="${C.white}" stroke-width="2" stroke-linecap="round"/><path d="M12 22.5 v4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`;

/**
 * The secret world's reveal, once: the map glides up to the top, the rainbow band fades in with its arcs drawing,
 * and a banner says what happened. Waits (holdReveal) while a Champion party is on screen; call it when that closes.
 */
export function playReveal(): void {
  if (!root || !journeyShown()) return;
  if (revealSeen()) return playMirrorReveal();
  if (!rainbowShown(loadJourney())) return;
  try {
    localStorage.setItem(REVEAL_KEY, '1');
  } catch {
    /* storage blocked */
  }
  const map = root.querySelector<HTMLElement>('.jmap')!;
  map.classList.add('reveal');
  const svg = map.querySelector('svg')!;
  const y = (stageY(RAINBOW[0]) / svg.viewBox.baseVal.height) * svg.getBoundingClientRect().height - map.clientHeight / 2;
  map.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  const banner = Object.assign(document.createElement('div'), { className: 'jreveal', innerHTML: 'A secret path appeared!<small>Rainbow Ribbon: the hardest jars in Jelly Jar</small>' });
  banner.setAttribute('role', 'status');
  root.append(banner);
  window.setTimeout(() => banner.remove(), 3800);
  lastHandlers?.onReveal?.();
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
export function showJourney(h: JourneyHandlers, opts: { focus?: number; card?: number; holdReveal?: boolean } = {}): void {
  lastHandlers = h;
  const p = loadJourney();
  // a Mirror stage asked for shows Mirror Manor's map; it's only there once it's been found
  const asked = opts.card ?? opts.focus;
  if (asked !== undefined) setView(asked >= MIRROR_FIRST ? 'mirror' : 'journey');
  if (!mirrorShown(p)) view = 'journey';
  const mirror = view === 'mirror';
  const flags = Object.fromEntries(beatenAlerts().map((a) => [a.stage, { rival: a.rival, rivalScore: a.rivalScore, crown: a.crown }]));
  const yanked = takeYanked();
  const { svg, height, current } = (mirror ? mirrorMapSvg : mapSvg)(p, flags, yanked);
  if (yanked.length && h.onYank) window.setTimeout(h.onYank, 600);
  root ??= Object.assign(document.createElement('div'), { id: 'journey' });
  if (!root.isConnected) document.getElementById('app')!.append(root);
  const cur = ALL_STAGES[current];
  const champ = championKind();
  root.innerHTML = `
    <div class="jtop${mirror ? ' mirror' : ''}">
      <button class="jback" aria-label="Back">‹</button>
      <h1>${mirror ? MIRROR_NAME : 'Journey'}</h1>
      <button class="jsnd${h.musicOn() ? '' : ' off'}" aria-label="Map music">♪</button>
      ${
        mirror
          ? `<div class="jtot mirror" aria-label="Mirror stars">★ ${mirrorStars(p)} / ${MIRROR.length * 3}</div>`
          : champ // the badge rides in the stars pill, which then replays the celebration
          ? `<button class="jtot jtrophy${champ === 'gold' ? ' gold' : champ === 'mirror' || champ === 'monarch' ? ' mirror' : champ === 'champ' ? '' : ' gold rainbow'}" aria-label="${BADGE_NAME[champ]}, ${journeyStars(p)} stars: watch your celebration">${badgeSvg(champ, 'jt-svg')}★ ${journeyStars(p)} / ${JOURNEY_STAGES * 3}</button>`
          : `<div class="jtot" aria-label="Stars">★ ${journeyStars(p)} / ${JOURNEY_STAGES * 3}</div>`
      }
    </div>
    <div class="jmap${mirror ? ' mirror' : ''}">${svg}</div>
    <div class="jbottom">${mirrorShown(p) ? `<button class="jswap${mirror ? ' back' : ''}" aria-label="${mirror ? 'Back to the Journey map' : `Step through the mirror to ${MIRROR_NAME}`}">${mirror ? '<b>★</b><small>Journey</small>' : `${MIRROR_ICON}<small>Mirror</small>`}</button>` : ''}<button class="jplay${mirror ? ' mirror' : ''}" id="jplay">Play ${cur.label}<small>${esc(stageTheme(cur).name)}, ${cur.twist ? esc(cur.twist.name) : WORLD_IDEAS[cur.world]}</small></button></div>
    <div class="jsheet" role="dialog" aria-modal="true"><div class="jcard"></div></div>`;
  root.classList.remove('hidden');
  const map = root.querySelector<HTMLElement>('.jmap')!;
  const sheet = root.querySelector<HTMLElement>('.jsheet')!;
  const focus = opts.focus !== undefined ? ALL_STAGES[opts.focus] : cur;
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
  root.querySelector('.jswap')?.addEventListener('click', () => {
    h.onUi();
    swapView(h, mirror ? 'journey' : 'mirror');
  });
  root.querySelector('.jsnd')!.addEventListener('click', (e) => (e.currentTarget as HTMLElement).classList.toggle('off', !h.onMusic()));
  root.querySelector('#jplay')!.addEventListener('click', () => {
    h.onUi();
    openCard(cur, h);
  });
  map.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.jdoor')) {
      h.onUi();
      return swapView(h, 'mirror');
    }
    const g = (e.target as Element).closest<SVGGElement>('.jjar');
    if (!g) return;
    const st = ALL_STAGES[Number(g.dataset.stage)];
    if (st.mirrorOf !== undefined) {
      const lock = mirrorLock(st.world, loadJourney());
      if (lock) return toast(`Mirror ${st.world + 1}: ${lock.charAt(0).toLowerCase()}${lock.slice(1)}.`);
      if (!stageOpen(st.index, loadJourney())) return toast(`Clear ${MIRROR[st.mirrorOf - 1].label} first.`);
      h.onUi();
      return openCard(st, h);
    }
    if (st.rainbow) {
      const why = rainbowLock(st, loadJourney());
      if (why) return toast(`${why}.`);
      h.onUi();
      return openCard(st, h);
    }
    const lock = worldLock(st.world, loadJourney());
    if (lock) return toast(`World ${st.world + 1}: ${lock.charAt(0).toLowerCase()}${lock.slice(1)}.`);
    if (!stageOpen(st.index, loadJourney())) return toast(`Clear ${JOURNEY[st.index - 1].label} first.`);
    h.onUi();
    openCard(st, h);
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.classList.remove('on');
  });
  if (opts.card !== undefined) openCard(ALL_STAGES[opts.card], h);
  else if (!opts.holdReveal) window.setTimeout(playReveal, 450);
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
  const t = stageTheme(st);
  const mirror = st.mirrorOf !== undefined;
  const tiers = [0, st.targets[0], st.targets[1]];
  const have = best?.stars ?? 0;
  const nextT = have >= 1 && have < 3 ? tiers[have] : null;
  const toNext = nextT !== null && best ? Math.max(0, nextT - best.score) : 0;
  // the Peak (3.28+): world #1 on this stage, the last one seen until the board loads
  const mine = best?.score ?? 0;
  let peak: Peak | null = loadPeak(st.id);
  if (peak && mine > peak.score) peak = { score: mine, name: '', mine: true };
  const showPeak = leaderboardOn() || !!peak;
  const pts = pointsInfo(st.speed, st.par, st.level >= TOON_MIN_LEVEL);
  card.innerHTML = `
    ${st.rainbow ? '<div class="jflag rainbow">Rainbow stage!</div>' : mirror ? `<div class="jflag mirror">${st.twist ? 'Mirror special!' : 'Mirror stage'}</div>` : st.twist ? '<div class="jflag">Special stage!</div>' : '<div class="jgrab"></div>'}
    <div class="jrow"><div class="jbadge${st.rainbow ? ' rainbow' : mirror ? ' mirror' : ''}" style="background:${t.accent}">${st.label}</div>
      <div><h2>${esc(t.name)}</h2><div class="jsub"><span>${st.rainbow ? 'Secret world' : mirror ? `Mirror ${st.world + 1}` : `World ${st.world + 1}`}</span><span>${WORLD_IDEAS[st.world]}</span><span>${SPEED_LABEL[st.speed]}</span></div></div></div>
    ${mirror ? `<div class="jtwist mirror">In the mirror: ${esc(JOURNEY[st.mirrorOf!].label)}'s jar, flipped side to side and upside down, red and blue swapped, with new Drops.${st.twist ? ` And its twist: ${esc(st.twist.text)}` : ''}</div>` : st.twist ? `<div class="jtwist">The twist: ${esc(st.twist.text)}</div>` : ''}
    ${beatenBanner(st.id)}
    <div class="jtgt${showPeak ? ' four' : ''}">
      <div class="${have >= 1 ? 'got' : ''}"><span>★</span>Clear it</div>
      <div class="${have >= 2 ? 'got' : ''}"><span>★★</span>${n(st.targets[0])}</div>
      <div class="${have >= 3 ? 'got' : ''}"><span>★★★</span>${n(st.targets[1])}</div>
      ${showPeak ? '<div class="jpeak"></div>' : ''}
    </div>
    <div class="jbest"></div>
    <div class="jbar"><i></i></div>
    <details class="jpts"><summary><span>${esc(pointsLine(pts))}</span><b>How points work</b></summary>${pointsHtml(pts)}</details>
    ${leaderboardOn() ? `<div class="jboard"><h3>World top 50</h3><ol class="jrows"><li class="jwait">Loading…</li></ol></div>` : ''}
    <button class="jplay${mirror ? ' mirror' : ''}" id="jgo">${best ? 'Play again' : 'Play'} ${st.label}</button>`;
  /** The Peak tile, the line under the targets and the bar, for the Peak known now. */
  const paint = (pk: Peak | null) => {
    const tile = card.querySelector<HTMLElement>('.jpeak');
    const top = !!pk && (pk.mine || mine >= pk.score);
    if (tile) {
      tile.classList.toggle('got', top);
      tile.innerHTML = pk
        ? `<span>👑</span>${n(pk.score)}<small>${top ? "That's you" : 'World #1'}</small>`
        : '<span>👑</span>Peak<small>No scores yet</small>';
      tile.title = pk ? `World Peak: ${n(pk.score)}${pk.name ? ` by ${pk.name}` : ''}` : 'World Peak';
    }
    card.querySelector('.jbest')!.innerHTML = !best
      ? 'Not cleared yet. Everyone gets this same jar.'
      : nextT !== null
        ? `Your best: ${n(best.score)}. ${n(toNext)} more for the next star!`
        : peakLine(best.score, pk, n);
    const bar = barOf(mine, st.targets[1], pk?.score ?? null);
    const el = card.querySelector<HTMLElement>('.jbar')!;
    el.classList.toggle('peaked', bar.star !== null);
    const mark = bar.star === null ? '' : `<em style="left:${bar.star}%"></em>`;
    const label = bar.star !== null && bar.star <= 72 ? `<small class="jb3${bar.star < 8 ? ' edge' : ''}" style="left:${bar.star}%">★★★</small>` : '';
    el.innerHTML = `<i style="width:${bar.fill}%"></i>${mark}${label}${bar.star !== null ? `<small class="jbp">👑 ${n(pk!.score)}</small>` : ''}`;
  };
  paint(peak);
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
        const top = peakOf(rows, mine);
        if (top) savePeak(st.id, top);
        paint(top);
        ol.innerHTML = rows.length
          ? rows.map((r, i) => `<li class="${r.mine ? 'mine' : ''}"><b>${i + 1}</b><span>${esc(r.name)}</span><em>${starsText(r.stars)}</em><i>${n(r.score)}</i></li>`).join('')
          : '<li class="jwait">No scores yet. Be the first!</li>';
      })
      .catch(() => {
        if (!ol.isConnected) return;
        ol.innerHTML = '<li class="jwait">Can’t reach the world scores right now.</li>';
        const sub = card.querySelector('.jpeak small');
        if (sub && !peak) sub.textContent = 'Offline';
      });
  }
}

/** For the result card: is there a stage after this one, and can it be played now? */
export function stageAfter(index: number): JourneyStage | null {
  // the Journey's last stage leads to its party (and the reveal on the map), not straight into Rainbow Ribbon
  if (index === JOURNEY.length - 1) return null;
  // and Rainbow Ribbon's last to its party and the mirror's reveal, not straight into Mirror Manor (3.37+)
  if (index === MIRROR_FIRST - 1) return null;
  const next = ALL_STAGES[index + 1];
  return next && stageOpen(next.index, loadJourney()) ? next : null;
}

export { nextStage, stateOf };
