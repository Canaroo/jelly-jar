import { test } from 'vitest';
import { Game, KITCHEN, kitchenOptions, type JourneyStage } from '../src';
import { botStyle, playLevel } from '../src/bot';

/**
 * Candy Kitchen: a bot that plans its candy against one that only makes matches (is there a strategy to find?), over
 * several seeds of each trial stage. STAGE=0-2, N seeds from FROM, V=plan|blind. TUNE=1: the stage's own seed.
 *   STAGE=1 V=blind npx vitest run --config packages/core/sim/vitest.config.ts kitchen --silent=false
 */
test('kitchen', () => {
  const V = process.env.V ?? 'plan';
  const from = Number(process.env.FROM ?? 0);
  botStyle.plan = V === 'plan';
  for (const k of (process.env.STAGE ?? '0,1,2').split(',').map(Number)) {
    const s = KITCHEN[k];
    const rows: string[] = [];
    for (let i = from; i < from + Number(process.env.N ?? 4); i++) {
      // TUNE=1: the stage's own jar every time, the bot thinking for a little longer each try (so it plays it differently)
      const tune = !!process.env.TUNE;
      const st: JourneyStage = { ...s, seed: tune ? s.seed : 4200 + i * 97, par: 0 };
      const g = new Game(kitchenOptions(st));
      const r = playLevel(g, { think: tune ? i * 13 : 45 }, 110);
      rows.push(`${st.seed}:${g.jellies}left ${r.won ? 'W' : g.phase === 'lost' ? 'L' : '-'}${g.drops}d ${Math.round(g.frame / 60)}s ${g.score}p [${g.candyMade}] t${g.rattles} g${g.gobbled} o${g.orders.map((o) => o.done)}`);
    }
    process.stderr.write(`\nRESULT ${V} ${s.id}: ${rows.join(' | ')}\n`);
  }
});
