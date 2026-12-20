import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { CLEAN_MAX, CLEAN_POINTS, Game, JELLY_POINTS, JOURNEY_STAGES, PAR_CAP, PAR_POINTS, SPEEDS, journeyOptions, journeyStage } from '../src';
import { playLevel } from '../src/bot';

/** Two significant figures, rounded down to a tidy number (12,345 → 12,000). */
const tidy = (n: number) => {
  if (n < 100) return Math.max(10, Math.round(n / 10) * 10);
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
};

/**
 * Every Journey stage, played by the bot at a human pace (think 45 frames a Drop; a slower pace, 90, is logged).
 * The first seed it wins is kept; the star targets come from the human-paced score:
 * ★★★ at 85% of it, ★★ at 45%. Writes src/journeyTuning.ts.
 */
const OUT = new URL('./journey-results.jsonl', import.meta.url);

/**
 * One stage at a time, its result appended to journey-results.jsonl (JSTAGES=a-b picks a range of play-order
 * indices, 0–49, for parallel runs). Only the stages added in 3.24 are played: the old 30 keep their targets.
 */
test('journey-play', () => {
  const [from, to] = (process.env.JSTAGES ?? `0-${JOURNEY_STAGES - 1}`).split('-').map(Number);
  for (let i = from; i <= to; i++) {
    if (!journeyStage(i).added) continue;
    const base = 0x5a5a00 + i * 101;
    // the stage's current seed first (so a re-tune keeps it if the bot still wins), then fresh ones
    const seeds = [journeyStage(i).seed, ...Array.from({ length: 64 }, (_, t) => base + t * 7)].filter((v, k, a) => a.indexOf(v) === k);
    let picked: { seed: number; score: number; slow: number; drops: number } | null = null;
    const tries = Math.min(seeds.length, Number(process.env.JTRIES ?? 12));
    for (let t = Number(process.env.JSKIP ?? 0); t < tries && !picked; t++) {
      const seed = seeds[t];
      const s = { ...journeyStage(i), seed, par: 0 }; // par 0: no bonus while finding it
      const g = new Game(journeyOptions(s));
      const r = playLevel(g, { think: 45 });
      if (!r.won) continue;
      let left = 0;
      for (const c of g.board.cells) if (c && c.kind !== 'jelly' && !c.toon) left++;
      // a slower pace too, for the record (at medium speed and up, 90 frames a Drop is often too slow to win)
      const slow = playLevel(new Game(journeyOptions(s)), { think: 90 });
      picked = { seed, score: r.score, slow: slow.won ? slow.score : -1, drops: g.drops, left };
    }
    appendFileSync(OUT, JSON.stringify({ i, ...(picked ?? { seed: base, score: 0, slow: 0, drops: 0, none: true }) }) + '\n');
  }
});

/**
 * Turn journey-results.jsonl into src/journeyTuning.ts's JOURNEY_TUNING_ADDED (the 20 stages added in 3.24):
 * ★★★ at 85% of the human-paced bot's score, ★★ at 45%. JOURNEY_TUNING (the old 30) is left as it is.
 */
test('journey-write', () => {
  if (!existsSync(OUT)) return;
  const res = new Map<number, { seed: number; score: number; slow: number; drops: number; left?: number; none?: boolean }>();
  for (const line of readFileSync(OUT, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(line);
    if (!r.none || !res.has(r.i)) res.set(r.i, r); // a won seed beats a "none" from an older, stricter run
  }
  const rows: string[] = [];
  for (let i = 0; i < JOURNEY_STAGES; i++) {
    const s = journeyStage(i);
    if (!s.added) continue;
    const r = res.get(i);
    if (!r || r.none) {
      console.log(`${s.label} ${r ? 'NO WINNABLE SEED' : 'not run'} (${s.speed}, ${s.twist?.kind ?? '-'})`);
      rows.push(`  { seed: ${r?.seed ?? s.seed}, par: 0, two: 0, three: 0 }, // ${s.label}: ${r ? 'no seed won' : 'not run'}`);
      continue;
    }
    // a floor from the stage's plain score (every Jelly popped on its own, no Rush): ★★★ always takes popping
    // Jellies together, even where the bot only scrapes a clear
    const g = new Game(journeyOptions({ ...s, seed: r.seed }));
    const mult = SPEEDS[s.speed].scoreMult;
    const plain = g.jellies * JELLY_POINTS * mult;
    // par: the bot's Drops plus 30%; its score counts the efficiency bonus it would have earned against that par
    const par = Math.round(r.drops * 1.3);
    const bonus = Math.min(PAR_CAP, (par - r.drops) * PAR_POINTS) * mult + ((r.left ?? 99) <= CLEAN_MAX ? CLEAN_POINTS * mult : 0);
    const score = r.score + bonus;
    const three = tidy(Math.max(score * 0.85, plain * 2.2));
    const two = tidy(Math.max(score * 0.45, plain * 1.4));
    console.log(`${s.label} ${s.speed} ${s.twist?.kind ?? '-'} seed ${r.seed} bot ${r.score}+${bonus} drops ${r.drops} par ${par} left ${r.left} → ★★ ${two} ★★★ ${three}`);
    rows.push(`  { seed: ${r.seed}, par: ${par}, two: ${two}, three: ${three} }, // ${s.label} (key ${s.id}): bot ${r.score} + bonus ${bonus} in ${r.drops} Drops`);
  }
  const file = new URL('../src/journeyTuning.ts', import.meta.url);
  const src = readFileSync(file, 'utf8');
  const at = src.indexOf('/** The 20 stages added in 3.24');
  writeFileSync(
    file,
    `${src.slice(0, at)}/** The 20 stages added in 3.24: world 1's x-2 and x-4, then world 2's, and so on. */
export const JOURNEY_TUNING_ADDED: readonly { seed: number; par: number; two: number; three: number }[] = [
${rows.join('\n')}
];
`,
  );
});
