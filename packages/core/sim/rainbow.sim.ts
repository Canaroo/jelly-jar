import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { CLEAN_MAX, CLEAN_POINTS, Game, JELLY_POINTS, PAR_CAP, PAR_POINTS, RAINBOW_STAGES, SPEEDS, journeyOptions, rainbowStage } from '../src';
import { playLevel } from '../src/bot';

/** Two significant figures, rounded down to a tidy number (12,345 → 12,000). */
const tidy = (n: number) => {
  if (n < 100) return Math.max(10, Math.round(n / 10) * 10);
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
};

/**
 * Rainbow Ribbon's 5 stages, tuned the way sim/journey.sim.ts tunes the Journey: the bot plays each at a human pace
 * (think 45), the first seed it wins is kept, par is its Drops plus 30% (also R-3's Drop Budget), ★★★ is 85% of its
 * score and ★★ 45%. Writes RAINBOW_TUNING in src/journeyTuning.ts.
 *   npx vitest run --config packages/core/sim/vitest.config.ts rainbow --silent=false
 */
test('rainbow-tune', () => {
  const rows: string[] = [];
  for (let k = 0; k < RAINBOW_STAGES; k++) {
    const base = 0x7a1000 + k * 131;
    const seeds = [rainbowStage(k).seed, ...Array.from({ length: 40 }, (_, t) => base + t * 7)].filter((v, i, a) => a.indexOf(v) === i);
    let picked: { seed: number; score: number; drops: number; left: number; slow: number } | null = null;
    for (const seed of seeds) {
      const s = { ...rainbowStage(k), seed, par: 0 }; // par 0: no bonus and no Drop Budget while finding it
      const g = new Game(journeyOptions(s));
      const r = playLevel(g, { think: 45 }, 600);
      if (!r.won) continue;
      let left = 0;
      for (const c of g.board.cells) if (c && c.kind !== 'jelly' && !c.toon) left++;
      const slow = playLevel(new Game(journeyOptions(s)), { think: 90 }, 600);
      picked = { seed, score: r.score, drops: g.drops, left, slow: slow.won ? slow.score : -1 };
      break;
    }
    const s = rainbowStage(k);
    if (!picked) {
      console.log(`${s.label} NO WINNABLE SEED`);
      rows.push(`  { seed: ${s.seed}, par: 0, two: 0, three: 0 }, // ${s.label}: no seed won`);
      continue;
    }
    const g = new Game(journeyOptions({ ...s, seed: picked.seed }));
    const mult = SPEEDS[s.speed].scoreMult;
    const plain = (g.jellies + g.relayJars.reduce((n, cells) => n + cells.filter((c) => c?.kind === 'jelly').length, 0)) * JELLY_POINTS * mult;
    const par = Math.round(picked.drops * 1.3);
    const bonus = Math.min(PAR_CAP, (par - picked.drops) * PAR_POINTS) * mult + (picked.left <= CLEAN_MAX ? CLEAN_POINTS * mult : 0);
    const score = picked.score + bonus;
    const three = tidy(Math.max(score * 0.85, plain * 2.2));
    const two = tidy(Math.max(score * 0.45, plain * 1.4));
    console.log(`${s.label} ${s.twist!.kind} seed ${picked.seed} bot ${picked.score}+${bonus} drops ${picked.drops} par ${par} slow ${picked.slow} → ★★ ${two} ★★★ ${three}`);
    rows.push(`  { seed: ${picked.seed}, par: ${par}, two: ${two}, three: ${three} }, // ${s.label}: bot ${picked.score} + bonus ${bonus} in ${picked.drops} Drops`);
  }
  const file = new URL('../src/journeyTuning.ts', import.meta.url);
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('export const RAINBOW_TUNING');
  const end = src.indexOf('];', start) + 2;
  writeFileSync(file, `${src.slice(0, start)}export const RAINBOW_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [\n${rows.join('\n')}\n];${src.slice(end)}`);
});
