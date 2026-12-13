import type { JourneyStage } from '@jelly/core';
import { THEMES, type StageInfo } from './stages';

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
export function showStageCard(info: StageInfo, holdSec: number, points = ''): void {
  const lap = info.lap > 1 ? `<span class="lap">Lap ${info.lap}</span>` : '';
  showCard('LEVEL', String(info.display), info.theme.name, [`${info.jellies} Jellies`, `Speed ×${info.speed.toFixed(2)}`], holdSec, lap, points);
}

/** Journey: "STAGE 4-3 · Lime Fizz", with the special stage's twist. */
export function showJourneyCard(st: JourneyStage, jellies: number, holdSec: number, points = ''): void {
  const speed = { low: 'Slow', med: 'Medium', hi: 'Fast' }[st.speed];
  const twist = st.twist ? `<span class="lap">★ ${st.twist.name}</span>` : '';
  showCard(st.twist ? 'SPECIAL STAGE' : 'STAGE', st.id, THEMES[st.world].name, [`${jellies} Jellies`, `${speed} speed`], holdSec, twist, points);
}

/** Versus: "ROUND n" over the jar during the countdown. */
export function showRoundCard(round: number, sub: string, meta: string[], holdSec: number): void {
  showCard('ROUND', String(round), sub, meta, holdSec);
}

function showCard(kicker: string, num: string, name: string, meta: string[], holdSec: number, extra = '', points = ''): void {
  hideStageCard();
  const e = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  card.innerHTML = `
    <div class="lv">${kicker}</div>
    <div class="num">${num}</div>
    <div class="name">${e(name)}</div>
    <div class="meta">${meta.map((m) => `<span>${e(m)}</span>`).join('')}${extra}</div>
    ${points ? `<button class="pts" type="button"><b>?</b><u>How points work</u> · ${e(points)}</button>` : ''}`;
  card.className = '';
  void card.offsetWidth; // restart the entrance animation
  timers.push(window.setTimeout(() => card.classList.add('out'), Math.max(0.6, holdSec - 0.3) * 1000));
  timers.push(window.setTimeout(() => card.classList.add('hidden'), (holdSec + 0.1) * 1000));
}

export function hideStageCard(): void {
  timers.forEach(clearTimeout);
  timers = [];
  card.className = 'hidden';
}
