import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { Game, H, KITCHEN, kitchenOptions, type JourneyStage } from '../src';
import { botStyle, playLevel } from '../src/bot';

/** Two significant figures, rounded down. */
const tidy = (n: number) => {
  const p = 10 ** Math.max(1, Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
};
const at = (v: number[], q: number) => v[Math.min(v.length - 1, Math.floor(v.length * q))];
const middle = (v: number[]) => (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;

/**
 * The Candy Kitchen's 50 stages (4.4+). The bot plays a seed in 8 styles (how much it prizes candy, and when it
 * shakes the jar); the first seed it clears in 6 of them, in a fair number of Drops, is kept. ★★★ is 85% of what it
 * beats in 2 games of 5 (never over twice what it beats in 3 of 4, so one lucky chain can't set it), ★★ is at most 60%
 * of that, and par is its middle Drop count plus 20% (a Drop Budget, which ends the stage, plus 50%).
 * Each range writes a JSON file here; once all 50 are there, KITCHEN_TUNING in src/kitchenTuning.ts is rewritten.
 *   KSTAGES=0-12 npx vitest run --config packages/core/sim/vitest.config.ts kitchen --silent=false
 */
test('kitchen-tune', () => {
  const [from, to] = (process.env.KSTAGES ?? '0-49').split('-').map(Number);
  const rows: Record<number, string> = {};
  const live = readFileSync(new URL('../src/kitchenTuning.ts', import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('  { seed: '));
  for (let n = from; n <= to; n++) {
    const s0 = KITCHEN[n];
    const longest = n < 5 ? 24 : 36; // Drops: the first world is a gentle start
    let best: { seed: number; fair: boolean; wins: number; scores: number[]; drops: number[] } | null = null;
    for (let t = 0; t < 9 && !best?.fair; t++) {
      const seed = t ? 4200 + n * 97 + (t - 1) * 13 : s0.seed; // the live jar first: players have plans for it
      const s: JourneyStage = { ...s0, seed, par: 0 };
      const scores: number[] = [];
      const drops: number[] = [];
      for (const candy of [0.3, 0.7, 1.2, 2.4]) {
        for (const shakeAt of [0, H - 8]) {
          Object.assign(botStyle, { plan: true, candy: s.kitchen!.rules.shake || !shakeAt ? candy : candy * 1.5, shakeAt });
          const g = new Game(kitchenOptions(s));
          if (!playLevel(g, { think: 0 }, 90).won) continue;
          scores.push(g.score);
          drops.push(g.drops);
        }
      }
      drops.sort((a, b) => a - b);
      const fair = scores.length >= 6 && middle(drops) <= longest;
      if (scores.length && (fair || !best || scores.length > best.wins)) best = { seed, fair, wins: scores.length, scores: scores.sort((a, b) => a - b), drops };
    }
    if (!best) {
      console.log(`${s0.label} NO SEED WON`);
      continue;
    }
    const three = tidy(Math.min(at(best.scores, 0.6) * 0.85, at(best.scores, 0.25) * 2));
    const two = tidy(Math.min(at(best.scores, 0.25) * 0.85, three * 0.6));
    const par = Math.round(middle(best.drops) * (s0.twist?.kind === 'dropBudget' ? 1.5 : 1.2));
    console.log(`${s0.label} ${s0.twist?.kind ?? '-'} seed ${best.seed} won ${best.wins}/8 drops ${best.drops.join(' ')} par ${par} scores ${best.scores.join(' ')} → ${two} / ${three}`);
    // a live jar keeps its goals too while they're still in reach: they're never made harder on players who know them
    const [was2, was3] = s0.targets;
    if (best.seed === s0.seed && best.fair && was3 <= at(best.scores, 0.6) && s0.par >= middle(best.drops) * (s0.twist?.kind === 'dropBudget' ? 1.25 : 1)) {
      console.log(`${s0.label} kept: par ${s0.par}, ${was2} / ${was3}; bot ${best.wins}/8, drops ${best.drops.join(' ')}, scores ${best.scores.join(' ')}`);
      rows[n] = live[n];
      continue;
    }
    rows[n] = `  { seed: ${best.seed}, par: ${par}, two: ${two}, three: ${three} }, // ${s0.label}: bot won ${best.wins} of 8, ${best.scores[0]} to ${best.scores[best.scores.length - 1]}`;
  }
  writeFileSync(new URL(`./kitchen-${from}-${to}.json`, import.meta.url), JSON.stringify(rows));
  const all: Record<number, string> = {};
  for (const f of readdirSync(new URL('.', import.meta.url)).filter((v) => /^kitchen-\d+-\d+\.json$/.test(v))) Object.assign(all, JSON.parse(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')));
  if (Object.keys(all).length < KITCHEN.length) return console.log(`${Object.keys(all).length}/${KITCHEN.length} tuned: not written yet`);
  const file = new URL('../src/kitchenTuning.ts', import.meta.url);
  const src = readFileSync(file, 'utf8');
  writeFileSync(file, `${src.slice(0, src.indexOf('= [') + 3)}\n${KITCHEN.map((_, n) => all[n]).join('\n')}\n];\n`);
});
