import { ordersText } from './kitchen';
import { TASTE_TEXT, TWISTS, jarName, type JourneyStage } from '@jelly/core';
import { stageTheme, type StageInfo } from './stages';
import { C } from '../tokens';
import { icon } from './icons';
import { bestLine, starGoals } from './starGoals';

const card = document.getElementById('stagecard')!;
let timers: number[] = [];
/** The stage card's "How points work" chip was tapped (2.0+). */
let onPoints: (() => void) | null = null;
export function onPointsTap(fn: () => void): void {
  onPoints = fn;
}
card.addEventListener('pointerdown', (e) => {
  if (!(e.target as HTMLElement).closest('.pts')) return;
  // its own tap: it doesn't also skip the intro or turn the Drop
  e.stopPropagation();
  e.preventDefault();
  onPoints?.();
});

/** Bouncy "LEVEL n · name" card shown during the level intro; leaves after `holdSec`. */
export function showStageCard(info: StageInfo, holdSec: number, par = 0): void {
  const lap = info.lap > 1 ? `<span class="lap">Lap ${info.lap}</span>` : '';
  showCard('LEVEL', String(info.display), info.theme.name, [`${info.jellies} Jellies`, `Speed ×${info.speed.toFixed(2)}`], holdSec, lap, par);
}

/**
 * Journey: "STAGE 4-3 · Lime Fizz", with the special stage's twist and (4.2+) what each star takes and your best so
 * far. It stays up until leaveStageCard: main.ts holds the round for a tap, so nobody starts without the goals.
 */
export function showJourneyCard(st: JourneyStage, jellies: number, par: number, best?: { score: number; stars: number }, duet?: { jar: number; banked: number; gifts: number }, orders = ''): void {
  const speed = { low: 'Slow', med: 'Medium', hi: 'Fast' }[st.speed];
  const twist = st.twist ? `<span class="lap">★ ${st.twist.name}</span>` : '';
  const jars = st.duet?.jars.length ?? 0;
  const kicker = st.kitchen ? 'CANDY KITCHEN' : duet ? `${jars > 2 ? 'TRIO' : 'DUET'} · JAR ${jarName(duet.jar)}` : st.rainbow ? 'RAINBOW STAGE' : st.mirrorOf !== undefined ? 'MIRROR STAGE' : st.twist ? 'SPECIAL STAGE' : 'STAGE';
  // a Drop Budget's par is its limit: the card says so instead of offering a bonus
  const parText = st.twist?.kind === 'dropBudget' ? 'your whole budget' : 'finish in fewer for a bonus';
  const meta = [`${jellies} Jellies`, st.twist?.kind === 'relay' ? '3 jars' : `${speed} speed`];
  if (st.kitchen) meta.splice(1, 1); // pictures over words: the jar, the stars and the bonus
  // the world's own feel, in its last two stages (4.7+): one line, so nobody meets it cold
  const feel = st.kitchen?.rules.feel;
  // a Duet's stars are for all its jars together, so the card says what's in the bank and what each jar is for
  const line = st.kitchen
    ? `<span class="kt-bonus" role="img" aria-label="Bonus: ${ordersText(st.kitchen.rules.orders)}"><b>Bonus</b>${orders}${st.kitchen.rules.orders.some((o) => o.size === 4) ? '<small>Grand Pop</small>' : st.kitchen.rules.orders.every((o) => o.color === null) ? '<small>any color</small>' : ''}</span>`
    : !duet
    ? bestLine(st.targets, best)
    : [
        duet.jar > 0 ? `${duet.banked.toLocaleString('en-US')} so far, ${duet.gifts} ${duet.gifts === 1 ? 'gift' : 'gifts'} coming` : `Stars are for ${jars > 2 ? 'all three jars' : 'both jars'} together`,
        duet.jar < jars - 1 ? `Chains send gifts to Jar ${jarName(duet.jar + 1)}${duet.jar + 2 < jars ? ` and ${jarName(duet.jar + 2)}` : ''}!` : '',
        bestLine(st.targets, best),
      ].filter(Boolean).join('<br>');
  const goals = `
    <div class="goals">${starGoals(st.targets, best?.stars ?? 0, st.kitchen ? st.par : 0)
      .map((g) => `<div class="${g.got ? 'got' : ''}" aria-label="${g.stars} star${g.stars > 1 ? 's' : ''}: ${g.text}${g.got ? ', earned' : ''}"><span aria-hidden="true">${'★'.repeat(g.stars)}</span><b>${g.text.replace(/ in (.*)$/, '<small>in $1</small>')}</b></div>`)
      .join('')}</div>
    ${feel ? `<div class="gfeel">${TWIST_ICON[feel.kind]}<span>${feel.boss ? '' : `<b>A taste of ${TWISTS[feel.kind].name}</b>`}${(!feel.boss && TASTE_TEXT[feel.kind]) || TWISTS[feel.kind].text}</span></div>` : ''}
    ${line ? `<div class="gbest">${line}</div>` : ''}
    ${par > 0 && !st.kitchen ? `<div class="gpar"><b>Par ${par} Drops</b>: ${parText}</div>` : ''}`;
  showCard(kicker, st.label, st.duet ? st.duet.name : stageTheme(st).name, meta, null, twist, par, goals);
}

/** Versus: "ROUND n" over the jar during the countdown. */
export function showRoundCard(round: number, sub: string, meta: string[], holdSec: number): void {
  showCard('ROUND', String(round), sub, meta, holdSec);
}

/**
 * `par` (3.15+): the level's par gets its own big row on the card, "PAR 12 Drops", with what it's for, so it
 * can't be missed (it used to be a small "Par 12" at the end of the How points work chip). A Journey stage has its star
 * `goals` there instead, with par as a line under them (4.2+). `holdSec` null: it waits for leaveStageCard.
 */
function showCard(kicker: string, num: string, name: string, meta: string[], holdSec: number | null, extra = '', par = 0, goals = ''): void {
  hideStageCard();
  const e = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  card.innerHTML = `
    <div class="lv">${kicker}</div>
    <div class="num">${num}</div>
    <div class="name">${e(name)}</div>
    <div class="meta">${meta.map((m) => `<span>${e(m)}</span>`).join('')}${extra}</div>
    ${goals || (par > 0 ? `<div class="par"><span class="par-k">Par</span><span class="par-n">${par}</span><span class="par-u">${par === 1 ? 'Drop' : 'Drops'}</span><span class="par-t">Clear the jar in fewer for a bonus</span></div>` : '')}
    ${par > 0 && kicker !== 'CANDY KITCHEN' ? `<button class="pts" type="button"><b>?</b><u>How points work</u></button>` : ''}
    ${holdSec === null ? '<button class="go" type="button">Start</button>' : ''}`;
  card.className = kicker === 'RAINBOW STAGE' ? 'rainbow' : kicker === 'MIRROR STAGE' ? 'mirror' : /^(DUET|TRIO) /.test(kicker) ? 'duet' : kicker === 'CANDY KITCHEN' ? 'kitchen' : '';
  void card.offsetWidth; // restart the entrance animation
  if (holdSec === null) return;
  timers.push(window.setTimeout(() => card.classList.add('out'), Math.max(0.6, holdSec - 0.3) * 1000));
  timers.push(window.setTimeout(() => card.classList.add('hidden'), (holdSec + 0.1) * 1000));
}

/** Send off a card that waits for a tap. */
export function leaveStageCard(): void {
  card.classList.add('out');
  timers.push(window.setTimeout(() => card.classList.add('hidden'), 350));
}

export function hideStageCard(): void {
  hideSpecialCard();
  timers.forEach(clearTimeout);
  timers = [];
  card.className = 'hidden';
}

// ------------------------------------------------------------------ special stage card (2.2+)

const TWIST_ICON: Record<string, string> = {
  rushStart: icon('bolt'),
  towers: icon('castle'),
  solid: icon('paint'),
  tall: icon('tower'),
  checker: icon('start'),
  faster: icon('wind'),
  heart: icon('heart'),
  solidFast: icon('paint') + icon('wind'),
  tallFast: icon('moon'),
  finale: icon('firework'),
  stripes: icon('rainbow'),
  peakParade: icon('castle') + icon('paint'),
  dropBudget: icon('budget'),
  chameleon: icon('chameleon'),
  relay: icon('relay'),
  trio: icon('gift') + icon('gift'),
  headStart: icon('candy') + icon('candy'),
  bowling: icon('bowl'),
  fullShake: icon('shakejar'),
  bonbonBox: icon('candy') + icon('moon'),
  taffy: icon('taffy'),
  syrup: icon('syrup'),
  chocolate: icon('choco'),
  licorice: icon('rope'),
  grandKitchen: icon('chef') + icon('bowl'),
};
const CONFETTI = [C.red, C.blue, C.yellow, C.pink, C.mint90, C.white];

let special: HTMLElement | null = null;
let specialTimers: number[] = [];
let specialDone: (() => void) | null = null;
let specialEnds = 0;

/**
 * A Journey special stage (x-3): before the usual stage card, a party card floats up over the jar to say so:
 * "SPECIAL STAGE!", the twist's icon and name and what it does, with confetti. It leaves on its own after
 * `holdSec` (or sooner, see hurrySpecial), then `onDone` brings on the stage card.
 */
export function showSpecialCard(st: JourneyStage, holdSec: number, onDone: () => void): void {
  hideSpecialCard();
  if (!st.twist) return onDone();
  const e = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  special = document.createElement('div');
  special.id = 'specialcard';
  if (st.kitchen) special.className = 'kitchen';
  else if (st.duet) special.className = 'duet';
  else if (st.rainbow) special.className = 'rainbow';
  else if (st.mirrorOf !== undefined) special.className = 'mirror';
  special.setAttribute('role', 'status');
  special.setAttribute('aria-live', 'polite');
  const bits = Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
    const r = 120 + Math.random() * 90;
    return `<i style="--dx:${Math.round(Math.cos(a) * r)}px;--dy:${Math.round(Math.sin(a) * r - 40)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(0.15 + Math.random() * 0.25).toFixed(2)}s;background:${CONFETTI[i % CONFETTI.length]}"></i>`;
  }).join('');
  special.innerHTML = `
    <div class="sp-fx" aria-hidden="true">${bits}</div>
    <div class="sp-card">
      <div class="sp-burst" aria-hidden="true"></div>
      <div class="sp-rib">${st.duet ? 'THE FINALE!' : st.rainbow ? 'RAINBOW STAGE!' : st.mirrorOf !== undefined ? 'MIRROR SPECIAL!' : 'SPECIAL STAGE!'}</div>
      <div class="sp-id">${e(st.label)}</div>
      <div class="sp-ic" aria-hidden="true">${TWIST_ICON[st.twist.kind] ?? icon('star')}</div>
      <div class="sp-name">${e(st.twist.name)}</div>
      <div class="sp-text">${e(st.twist.text)}</div>
    </div>`;
  card.parentElement!.appendChild(special);
  specialDone = onDone;
  specialEnds = performance.now() + holdSec * 1000;
  specialTimers.push(window.setTimeout(() => hurrySpecial(), holdSec * 1000));
}

/** The special card is up: seconds it still has to go, else 0. */
export function specialLeft(): number {
  return special && !special.classList.contains('out') ? Math.max(0, (specialEnds - performance.now()) / 1000) : 0;
}

/** Send the special card off now (a tap, or its time is up) and bring on what follows. */
export function hurrySpecial(): void {
  if (!special || special.classList.contains('out')) return;
  const el = special;
  specialTimers.forEach(clearTimeout);
  specialTimers = [];
  el.classList.add('out');
  window.setTimeout(() => el.remove(), 400);
  special = null;
  const done = specialDone;
  specialDone = null;
  done?.();
}

/** Gone at once, and nothing follows (leaving the stage, or the whole intro skipped). */
export function hideSpecialCard(): void {
  specialTimers.forEach(clearTimeout);
  specialTimers = [];
  specialDone = null;
  special?.remove();
  special = null;
}
