import { test } from 'vitest';
import { Game, RUSH_COOLDOWN_DROPS, TOON_MIN_LEVEL } from '../src';
import { playLevel } from '../src/bot';

/** Endless-style runs (Level 1 up, Rush carried over) with a human-paced bot: how big do Rushes get? */
test('crash', () => {
  const pops: number[] = [];
  const levelScores: number[][] = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const think of [45]) {
    let meter = 0;
    let cool = 0;
    for (let level = 0; level < 14; level++) {
      const g = new Game({ level, speed: 'med', seed: seed * 100 + level, rush: true, rushMeter: meter, rushCooldown: cool, finale: true, shake: true,
        toon: level >= TOON_MIN_LEVEL ? ['boom', 'zap', 'slick'] : null });
      const orig = g.step.bind(g);
      g.step = (i) => { const ev = orig(i); for (const e of ev) if (e.type === 'sugarCrash') pops.push(e.pops); return ev; };
      const before = 0;
      const r = playLevel(g, { think });
      (levelScores[level] ??= []).push(r.score - before);
      if (!r.won) break;
      meter = g.rushing ? 0 : g.rushMeter;
      cool = g.rushing ? RUSH_COOLDOWN_DROPS : g.rushCooldown;
    }
  }
  pops.sort((a, b) => a - b);
  const q = (p: number) => pops[Math.floor(p * (pops.length - 1))];
  console.log('rushes', pops.length, 'pops p10/p50/p90/max', q(0.1), q(0.5), q(0.9), pops[pops.length - 1]);
  console.log('pops', pops.join(' '));
  console.log('median level score (med speed) by level', levelScores.map((s) => s.sort((a, b) => a - b)[Math.floor(s.length / 2)]).join(' '));
});
