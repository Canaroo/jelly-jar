import { ALL_STAGES, DUET, DUET_FIRST, KITCHEN, KITCHEN_FIRST, JOURNEY, JOURNEY_STAGES, MIRROR, MIRROR_FIRST, RAINBOW, TOON_MIN_LEVEL, TWISTS, TASTE_TEXT, type JourneyStage } from '@jelly/core';
import { icon, jelly } from './icons';
import { C } from '../tokens';
import { pointsHtml, pointsInfo, pointsLine } from './points';
import { leaderboardOn, stageBoard } from '../net/leaderboard';
import { beatenAlerts, takeYanked } from '../net/beaten';
import { doorY, duetMapSvg, hallY, mapSvg, mirrorLock, mirrorMapSvg, rainbowLock, rainbowShown, SPEED_LABEL, ideaOf, kitchenLock, stageY, stateOf, worldLock } from './journeyMap';
import { kitchenMapSvg } from './kitchenMap';
import { duetShown, duetStars, journeyStars, kitchenStars, loadJourney, mirrorShown, mirrorStars, nextStage, stageOpen } from './profile';
import { DUET_NAME, KITCHEN_NAME, MIRROR_INK, MIRROR_NAME } from './stages';
import { duetStatus } from './duet';
import { bestDiffers, loadDuet, nextJar, useBest } from './duetStore';
import { stageTheme } from './stages';
import { bestLine } from './starGoals';
import { toast } from './toast';
import { BADGE_NAME, badgeSvg, championKind, kitchenKind, type ChampKind } from './champion';
import { barOf, loadPeak, peakLine, peakOf, savePeak, type Peak } from './peak';

export interface JourneyHandlers {
  /** `jar`: which of a Duet's jars (4.3+). */
  onPlay: (index: number, jar?: number) => void;
  onBack: () => void;
  /** Turns the map music on or off; returns whether it's on now. */
  onMusic: () => boolean;
  musicOn: () => boolean;
  /** A button sound. */
  onUi: () => void;
  /** A skull flag got pulled out (you took a stage back): a pop as it flies. */
  onYank?: () => void;
  /** The trophy (Journey finished, 3.24+): the party again. */
  onChamp?: (kind: ChampKind | null) => void;
  /** The Candy Kitchen's picture guide (4.4+). */
  onGuide?: () => void;
  /** A Candy Kitchen stage's bonus orders, as pictures (4.4+). */
  orders?: (st: JourneyStage) => string;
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

/** Mirror Manor's reveal has been played on this device (4.0+). */
const MIRROR_REVEAL_KEY = 'jellyjar.mirror.seen';
const seen = (key: string) => {
  try {
    return !!localStorage.getItem(key);
  } catch {
    return true;
  }
};

/** Which map is showing: the Journey's, or Mirror Manor's (4.0+), kept between visits. */
type MapView = 'journey' | 'mirror' | 'duet' | 'kitchen';
const VIEW_KEY = 'jellyjar.map.view';
const savedView = (): MapView => {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === 'mirror' || v === 'duet' ? v : 'journey';
  } catch {
    return 'journey';
  }
};
let view = savedView();
function setView(v: MapView): void {
  view = v;
  if (v === 'kitchen') return; // its own card in the mode picker: the Journey still opens where you left it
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

/** Duet Hall's reveal has been played on this device (4.3+). */
const DUET_REVEAL_KEY = 'jellyjar.duet.seen';

/**
 * Duet Hall's reveal, once (after the Mirror Master party): Mirror Manor's map glides past its last jar to a little
 * theatre, where your reflection has stepped out of the glass, and a banner says what it wants.
 */
function playDuetReveal(): void {
  const p = loadJourney();
  if (!root || seen(DUET_REVEAL_KEY) || !duetShown(p)) return;
  if (view !== 'mirror') {
    if (!lastHandlers) return;
    setView('mirror');
    showJourney(lastHandlers, { holdReveal: true });
  }
  try {
    localStorage.setItem(DUET_REVEAL_KEY, '1');
  } catch {
    /* storage blocked */
  }
  const map = root.querySelector<HTMLElement>('.jmap')!;
  map.classList.add('dreveal');
  // after the map's own scroll to the current stage
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const svg = map.querySelector('svg')!;
      const y = (hallY / svg.viewBox.baseVal.height) * svg.getBoundingClientRect().height - map.clientHeight / 2 + 60;
      map.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }),
  );
  const banner = Object.assign(document.createElement('div'), {
    className: 'jreveal duet',
    innerHTML: `Your reflection stepped out!<small>${DUET_NAME}: team up with yourself</small>`,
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
  if (!root || !journeyShown() || view === 'kitchen') return;
  if (duetShown(loadJourney()) && !seen(DUET_REVEAL_KEY)) return playDuetReveal();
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
export function showJourney(h: JourneyHandlers, opts: { focus?: number; card?: number; holdReveal?: boolean; kitchen?: boolean } = {}): void {
  lastHandlers = h;
  const p = loadJourney();
  // a Mirror stage asked for shows Mirror Manor's map; it's only there once it's been found
  const asked = opts.card ?? opts.focus;
  if (asked !== undefined) setView(asked >= KITCHEN_FIRST ? 'kitchen' : asked >= DUET_FIRST ? 'duet' : asked >= MIRROR_FIRST ? 'mirror' : 'journey');
  else if (opts.kitchen) setView('kitchen');
  else if (view === 'kitchen') view = savedView();
  const kitchen = view === 'kitchen';
  if (!kitchen && !mirrorShown(p)) view = 'journey';
  if (view === 'duet' && !duetShown(p)) view = 'mirror';
  const mirror = view === 'mirror';
  const duet = view === 'duet';
  const side = kitchen ? ' kitchen' : mirror ? ' mirror' : duet ? ' duet' : '';
  const flags = Object.fromEntries(beatenAlerts().map((a) => [a.stage, { rival: a.rival, rivalScore: a.rivalScore, crown: a.crown }]));
  const yanked = takeYanked();
  const { svg, height, current } = (kitchen ? kitchenMapSvg : duet ? duetMapSvg : mirror ? mirrorMapSvg : mapSvg)(p, flags, yanked);
  if (yanked.length && h.onYank) window.setTimeout(h.onYank, 600);
  root ??= Object.assign(document.createElement('div'), { id: 'journey' });
  if (!root.isConnected) document.getElementById('app')!.append(root);
  const cur = ALL_STAGES[current];
  const champ = kitchen ? kitchenKind() : championKind();
  const myStars = kitchen ? kitchenStars(p) : journeyStars(p);
  root.innerHTML = `
    <div class="jtop${side}">
      <button class="jback" aria-label="Back">‹</button>
      <h1>${kitchen ? KITCHEN_NAME : duet ? DUET_NAME : mirror ? MIRROR_NAME : 'Journey'}</h1>
      <button class="jsnd${h.musicOn() ? '' : ' off'}" aria-label="Map music">♪</button>
      ${
        duet
          ? `<div class="jtot duet" aria-label="Duet stars">★ ${duetStars(p)} / ${DUET.length * 3}</div>`
          : mirror
          ? `<div class="jtot mirror" aria-label="Mirror stars">★ ${mirrorStars(p)} / ${MIRROR.length * 3}</div>`
          : champ // the badge rides in the stars pill, which then replays the celebration
          ? `<button class="jtot jtrophy${champ === 'gold' || champ === 'maestro' ? ' gold' : champ === 'mirror' || champ === 'monarch' ? ' mirror' : champ === 'duo' || champ === 'harmony' ? ' gold' : champ === 'champ' || champ === 'chef' ? '' : ' gold rainbow'}" aria-label="${BADGE_NAME[champ]}, ${myStars} stars: watch your celebration">${badgeSvg(champ, 'jt-svg')}★ ${myStars} / ${JOURNEY_STAGES * 3}</button>`
          : `<div class="jtot" aria-label="Stars">★ ${myStars} / ${JOURNEY_STAGES * 3}</div>`
      }
    </div>
    <div class="jmap${side}">${svg}</div>
    <div class="jbottom">${kitchen ? `<button class="jswap kitchen" id="jhow" aria-label="How the Candy Kitchen works">${icon('book')}<small>How to</small></button>` : `${!mirrorShown(p) || view === 'journey' ? '' : `<button class="jswap back" data-to="journey" aria-label="Back to the Journey map"><b>★</b><small>Journey</small></button>`}${!mirrorShown(p) || mirror ? '' : `<button class="jswap" data-to="mirror" aria-label="Step through the mirror to ${MIRROR_NAME}">${MIRROR_ICON}<small>Mirror</small></button>`}${!duetShown(p) || duet ? '' : `<button class="jswap duet" data-to="duet" aria-label="Go in to ${DUET_NAME}">${icon('gift')}<small>Duet</small></button>`}`}<button class="jplay${side}" id="jplay">Play ${cur.label}<small>${cur.duet ? esc(cur.duet.name) : cur.kitchen ? esc(cur.twist?.name ?? stageTheme(cur).name) : `${esc(stageTheme(cur).name)}, ${cur.twist ? esc(cur.twist.name) : ideaOf(cur)}`}</small></button></div>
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
    h.onChamp?.(champ);
  });
  root.querySelector('#jhow')?.addEventListener('click', () => {
    h.onUi();
    h.onGuide?.();
  });
  root.querySelectorAll<HTMLElement>('.jswap[data-to]').forEach((b) =>
    b.addEventListener('click', () => {
      h.onUi();
      swapView(h, b.dataset.to as MapView);
    }),
  );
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
    if ((e.target as Element).closest('.jhall')) {
      h.onUi();
      return swapView(h, 'duet');
    }
    const g = (e.target as Element).closest<SVGGElement>('.jjar');
    if (!g) return;
    const st = ALL_STAGES[Number(g.dataset.stage)];
    if (st.kitchen) {
      const lock = kitchenLock(st.world, loadJourney());
      if (lock) return toast(`World ${st.world + 1}: ${lock.charAt(0).toLowerCase()}${lock.slice(1)}.`);
      if (!stageOpen(st.index, loadJourney())) return toast(`Clear ${KITCHEN[st.index - KITCHEN_FIRST - 1].label} first.`);
      h.onUi();
      return openCard(st, h);
    }
    if (st.duet) {
      if (!stageOpen(st.index, loadJourney())) return toast(`Clear ${DUET[st.stage - 1].label} first.`);
      h.onUi();
      return openCard(st, h);
    }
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
  const feel = st.kitchen?.rules.feel;
  const tiers = [0, st.targets[0], st.targets[1]];
  const have = best?.stars ?? 0;
  const nextT = have >= 1 && have < 3 ? tiers[have] : null;
  const toNext = nextT !== null && best ? Math.max(0, nextT - best.score) : 0;
  // the Peak (3.28+): world #1 on this stage, the last one seen until the board loads
  const mine = best?.score ?? 0;
  let peak: Peak | null = loadPeak(st.id);
  if (peak && mine > peak.score) peak = { score: mine, name: '', mine: true };
  const showPeak = leaderboardOn() || !!peak;
  const status = st.duet ? duetStatus(st) : '';
  // a Duet carries on at the jar you're up to; the ones before it can be played again from here
  const jars = st.duet?.jars.length ?? 0;
  const saved = loadDuet(st.id, jars);
  const at = jars ? nextJar(saved, jars) : 0;
  const toBest = at > 0 && bestDiffers(saved, at);
  const pts = pointsInfo(st.speed, st.par, st.level >= TOON_MIN_LEVEL);
  card.innerHTML = `
    ${st.duet ? `<div class="jflag duet">${st.twist ? 'The finale!' : 'Duet'}</div>` : st.rainbow ? '<div class="jflag rainbow">Rainbow stage!</div>' : mirror ? `<div class="jflag mirror">${st.twist ? 'Mirror special!' : 'Mirror stage'}</div>` : st.twist ? '<div class="jflag">Special stage!</div>' : '<div class="jgrab"></div>'}
    <div class="jrow"><div class="jbadge${st.kitchen ? ' kitchen' : st.duet ? ' duet' : st.rainbow ? ' rainbow' : mirror ? ' mirror' : ''}" style="background:${t.accent}">${st.label}</div>
      <div><h2>${esc(st.duet ? st.duet.name : t.name)}</h2><div class="jsub"><span>${st.duet ? DUET_NAME : st.rainbow ? 'Secret world' : mirror ? `Mirror ${st.world + 1}` : `World ${st.world + 1}`}</span><span>${st.duet?.jars.length === 3 ? 'Three jars, one score' : ideaOf(st)}</span><span>${SPEED_LABEL[st.speed]}</span></div></div></div>
    ${st.duet ? `<div class="jtwist duet">${esc(st.duet.text)}${st.twist ? '' : ' Every chain you make in Jar A sends a gift to Jar B: same color, same column, same Drop.'}</div>${status ? `<p class="dstatus">${status}</p>` : ''}` : mirror ? `<div class="jtwist mirror">In the mirror: ${esc(JOURNEY[st.mirrorOf!].label)}'s jar, flipped side to side and upside down, red and blue swapped, with new Drops.${st.twist ? ` And its twist: ${esc(st.twist.text)}` : ''}</div>` : st.twist ? `<div class="jtwist">The twist: ${esc(st.twist.text)}</div>` : feel ? `<div class="jtwist">A taste of ${esc(TWISTS[feel.kind].name)}: ${esc(TASTE_TEXT[feel.kind] ?? TWISTS[feel.kind].text)}</div>` : ''}
    ${beatenBanner(st.id)}
    <div class="jtgt${showPeak ? ' four' : ''}">
      <div class="${have >= 1 ? 'got' : ''}"><span>★</span>Clear it</div>
      <div class="${have >= 2 ? 'got' : ''}"><span>★★</span>${n(st.targets[0])}</div>
      <div class="${have >= 3 ? 'got' : ''}"><span>★★★</span>${n(st.targets[1])}${st.kitchen ? `<small>in ${st.par} Drops</small>` : ''}</div>
      ${showPeak ? '<div class="jpeak"></div>' : ''}
    </div>
    <div class="jbest"></div>
    <div class="jbar"><i></i></div>
    ${st.kitchen ? `<div class="jbonus"><b>Bonus</b>${h.orders?.(st) ?? ''}<span>${st.kitchen.jellies} Jellies · par ${st.par}</span></div>` : `<details class="jpts"><summary><span>${esc(pointsLine(pts))}</span><b>How points work</b></summary>${pointsHtml(pts)}</details>`}
    ${leaderboardOn() ? `<div class="jboard"><h3>World top 50</h3><ol class="jrows"><li class="jwait">Loading…</li></ol></div>` : ''}
    ${at > 0 ? `<div class="dredo">${Array.from({ length: at }, (_, i) => `<button data-jar="${i}">${icon('retry')}Redo Jar ${'ABC'[i]}</button>`).join('')}${toBest ? `<button data-best>${icon('star')}Use my best ${at > 1 ? 'A and B' : 'Jar A'}</button>` : ''}</div>` : ''}
    <button class="jplay${st.kitchen ? ' kitchen' : mirror ? ' mirror' : st.duet ? ' duet' : ''}" id="jgo">${st.duet ? `Play Jar ${'ABC'[at]}` : `${best ? 'Play again' : 'Play'} ${st.label}`}</button>`;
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
      ? `Not cleared yet. Everyone gets ${st.duet ? 'these same jars' : 'this same jar'}.`
      : st.kitchen && have === 2
        ? bestLine(st.targets, best, st.par)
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
    h.onPlay(st.index, at);
  });
  card.querySelectorAll<HTMLElement>('.dredo button').forEach((b) =>
    b.addEventListener('click', () => {
      h.onUi();
      if (b.dataset.best !== undefined) {
        useBest(st.id, jars, at);
        return openCard(st, h);
      }
      sheet.classList.remove('on');
      h.onPlay(st.index, Number(b.dataset.jar));
    }),
  );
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
  // and Rainbow Ribbon's last to its party and the mirror's reveal, not straight into Mirror Manor (4.0+)
  if (index === MIRROR_FIRST - 1) return null;
  // and Mirror Manor's last to its party and Duet Hall's reveal (4.3+)
  if (index === DUET_FIRST - 1) return null;
  // Duet Hall's finale to its party: the Candy Kitchen is a Journey of its own (4.4+)
  if (index === KITCHEN_FIRST - 1) return null;
  const next = ALL_STAGES[index + 1];
  return next && stageOpen(next.index, loadJourney()) ? next : null;
}

export { nextStage, stateOf };
