import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { CLEAN_MAX, CLEAN_POINTS, Game, JELLY_POINTS, MIRROR_STAGES, PAR_CAP, PAR_POINTS, SPEEDS, journeyOptions, mirrorStage } from '../src';
import { playLevel } from '../src/bot';

/** Two significant figures, rounded down to a tidy number (12,345 → 12,000). */
const tidy = (n: number) => {
  if (n < 100) return Math.max(10, Math.round(n / 10) * 10);
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
};

/**
 * Mirror Manor's 50 stages (3.37+). The jar is fixed (the Journey stage's, in the mirror); the seed picks the Drops.
 * The bot plays each at a human pace (think 45); the first seed it wins is kept and par is its Drops plus 30%.
 * Star targets follow 3.36's rule for real players (starTargets.ts): ★★★ at 70% of the bot's score (with the
 * efficiency bonus), ★★ at 45/85 of that. Writes MIRROR_TUNING in src/journeyTuning.ts.
 *   MSTAGES=0-49 npx vitest run --config packages/core/sim/vitest.config.ts mirror --silent=false
 */
test('mirror-tune', () => {
  const [from, to] = (process.env.MSTAGES ?? `0-${MIRROR_STAGES - 1}`).split('-').map(Number);
  const file = new URL('../src/journeyTuning.ts', import.meta.url);
  const out = new URL(`./mirror-${from}-${to}.json`, import.meta.url);
  const rows: Record<number, string> = {};
  for (let k = from; k <= to; k++) {
    const base = 0x6d1000 + k * 97;
    const seeds = [mirrorStage(k).seed, ...Array.from({ length: 30 }, (_, t) => base + 13 + t * 7)].filter((v, i, a) => a.indexOf(v) === i);
    const s0 = mirrorStage(k);
    let picked: { seed: number; score: number; drops: number; left: number } | null = null;
    for (const seed of seeds) {
      const s = { ...s0, seed, par: 0 };
      const g = new Game(journeyOptions(s));
      const r = playLevel(g, { think: 45 });
      if (!r.won) continue;
      let left = 0;
      for (const c of g.board.cells) if (c && c.kind !== 'jelly' && !c.toon) left++;
      picked = { seed, score: r.score, drops: g.drops, left };
      break;
    }
    if (!picked) {
      console.log(`${s0.label} NO WINNABLE SEED`);
      rows[k] = `  { seed: ${s0.seed}, par: 0, two: 0, three: 0 }, // ${s0.label}: no seed won`;
      continue;
    }
    const g = new Game(journeyOptions({ ...s0, seed: picked.seed }));
    const mult = SPEEDS[s0.speed].scoreMult;
    const plain = g.jellies * JELLY_POINTS * mult;
    const par = Math.round(picked.drops * 1.3);
    const bonus = Math.min(PAR_CAP, (par - picked.drops) * PAR_POINTS) * mult + (picked.left <= CLEAN_MAX ? CLEAN_POINTS * mult : 0);
    const score = picked.score + bonus;
    const three = tidy(Math.max(score * 0.7, plain * 2));
    const two = tidy((three * 45) / 85);
    console.log(`${s0.label} ${s0.speed} ${s0.twist?.kind ?? '-'} seed ${picked.seed} bot ${picked.score}+${bonus} drops ${picked.drops} par ${par} → ★★ ${two} ★★★ ${three}`);
    rows[k] = `  { seed: ${picked.seed}, par: ${par}, two: ${two}, three: ${three} }, // ${s0.label} (key ${s0.id}): bot ${picked.score} + bonus ${bonus} in ${picked.drops} Drops`;
  }
  writeFileSync(out, JSON.stringify(rows));
  if (process.env.MWRITE === '0') return;
  // merge every range file written so far into MIRROR_TUNING (a stage not run yet keeps its placeholder)
  const all: Record<number, string> = {};
  for (const f of readdirSync(new URL('.', import.meta.url)).filter((n) => /^mirror-\d+-\d+\.json$/.test(n))) {
    Object.assign(all, JSON.parse(readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')));
  }
  Object.assign(all, rows);
  if (Object.keys(all).length < MIRROR_STAGES) return console.log(`${Object.keys(all).length}/${MIRROR_STAGES} stages tuned: not written yet`);
  const src = readFileSync(file, 'utf8');
  const start = src.indexOf('export const MIRROR_TUNING');
  writeFileSync(
    file,
    `${src.slice(0, start)}export const MIRROR_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [\n${Array.from({ length: MIRROR_STAGES }, (_, k) => all[k]).join('\n')}\n];\n`,
  );
});
