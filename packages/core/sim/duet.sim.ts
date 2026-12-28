import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from 'vitest';
import { CLEAN_MAX, CLEAN_POINTS, DUET_STAGES, Game, PAR_CAP, PAR_POINTS, SPEEDS, duetOptions, duetStage, type Gift, type JourneyStage } from '../src';
import { playLevel } from '../src/bot';

/** Two significant figures, rounded down to a tidy number (12,345 → 12,000). */
const tidy = (n: number) => {
  const p = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / p) * p;
};

/** A jar the bot needs more Drops than this for is too long a sit for half a Duet. */
const MAX_DROPS = 105;

/**
 * Duet Hall's 11 stages (4.3+). The bot plays each jar at a human pace (think 45), the later ones with the gifts its
 * own chains made; for each jar it keeps the first seed it clears in MAX_DROPS with enough gifts made and landed, and par is its Drops plus 30%. The bot doesn't plan
 * its gifts, so its total is a fair, unplanned run. Targets follow 3.36's rule: ★★★ at 70% of its total (with the
 * efficiency bonus), ★★ at 45/85 of that. Writes DUET_TUNING in src/journeyTuning.ts once every stage has run.
 *   DSTAGES=0-10 npx vitest run --config packages/core/sim/vitest.config.ts duet --silent=false
 */
test('duet-tune', () => {
  const [from, to] = (process.env.DSTAGES ?? `0-${DUET_STAGES - 1}`).split('-').map(Number);
  const here = new URL('.', import.meta.url);
  for (let k = from; k <= to; k++) {
    const s0 = duetStage(k);
    const jars = s0.duet!.jars.map((j) => ({ ...j, par: 0 }));
    const st: JourneyStage = { ...s0, duet: { ...s0.duet!, jars } };
    const gifts: Gift[] = [];
    let total = 0;
    const notes: string[] = [];
    jars.forEach((jar, i) => {
      const base = 0xd0e700 + k * 97 + i * 31;
      for (let t = 0; ; t++) {
        if (t >= 60) throw new Error(`${s0.label} jar ${i}: no seed won`);
        jar.seed = base + t * 1009;
        const g = new Game(duetOptions(st, i, gifts));
        const sent = g.gifts.length;
        const r = playLevel(g, { think: 45 }, MAX_DROPS);
        if (!r.won) continue;
        // a jar that sends gifts needs a few to send, and a jar that gets them has to last long enough for them to land
        if (i < jars.length - 1 && g.giftsMade.length < 5) continue;
        if (i > 0 && g.giftsGot < Math.max(3, sent * 0.4)) continue;
        const mult = SPEEDS[s0.speed].scoreMult;
        const left = g.board.cells.filter((c) => c && c.kind !== 'jelly' && !c.toon).length;
        jar.par = Math.round(g.drops * 1.3);
        const bonus = Math.min(PAR_CAP, (jar.par - g.drops) * PAR_POINTS) * mult + (left <= CLEAN_MAX ? CLEAN_POINTS * mult : 0);
        total += r.score + bonus;
        notes.push(`${r.score}+${bonus} in ${g.drops}, ${Math.round(g.frame / 60)} s, ${g.startJellies}J, got ${g.giftsGot}/${sent}, made ${g.giftsMade.length}`);
        gifts.push(...g.giftsMade);
        break;
      }
    });
    const three = tidy(total * 0.7);
    const two = tidy((three * 45) / 85);
    const row = `  { jars: [${jars.map((j) => `{ seed: ${j.seed}, par: ${j.par} }`).join(', ')}], two: ${two}, three: ${three} }, // ${s0.label}: bot ${total}`;
    writeFileSync(new URL(`duet-${k}.json`, here), JSON.stringify(row));
    process.stderr.write(`\nRESULT ${s0.label} total ${total} → ${two}/${three} | ${notes.join(' | ')}\n`);
  }
  const done = readdirSync(here).filter((n) => /^duet-\d+\.json$/.test(n));
  if (done.length < DUET_STAGES) return;
  const rows = Array.from({ length: DUET_STAGES }, (_, k) => JSON.parse(readFileSync(new URL(`duet-${k}.json`, here), 'utf8')) as string);
  const file = new URL('../src/journeyTuning.ts', import.meta.url);
  const src = readFileSync(file, 'utf8');
  const at = src.indexOf('export const DUET_TUNING');
  const head = src.slice(at, src.indexOf('= [', at) + 3);
  writeFileSync(file, `${src.slice(0, at)}${head}\n${rows.join('\n')}\n];\n`);
});
