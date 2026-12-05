import type { StageInfo } from './stages';

const card = document.getElementById('stagecard')!;
let timers: number[] = [];

/** Bouncy "LEVEL n · name" card shown during the level intro; leaves after `holdSec`. */
export function showStageCard(info: StageInfo, holdSec: number): void {
  const lap = info.lap > 1 ? `<span class="lap">Lap ${info.lap}</span>` : '';
  showCard('LEVEL', String(info.display), info.theme.name, [`${info.jellies} Jellies`, `Speed ×${info.speed.toFixed(2)}`], holdSec, lap);
}

/** Versus: "ROUND n" over the jar during the countdown. */
export function showRoundCard(round: number, sub: string, meta: string[], holdSec: number): void {
  showCard('ROUND', String(round), sub, meta, holdSec);
}

function showCard(kicker: string, num: string, name: string, meta: string[], holdSec: number, extra = ''): void {
  hideStageCard();
  const e = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  card.innerHTML = `
    <div class="lv">${kicker}</div>
    <div class="num">${num}</div>
    <div class="name">${e(name)}</div>
    <div class="meta">${meta.map((m) => `<span>${e(m)}</span>`).join('')}${extra}</div>`;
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
