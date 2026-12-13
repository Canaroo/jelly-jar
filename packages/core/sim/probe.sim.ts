import { test } from 'vitest';
import { Game } from '../src/game';
import { playLevel } from '../src/bot';

test('probe', () => {
  for (const level of [0, 2, 4, 9, 14, 19]) for (const seed of [42, 7]) {
    const t = Date.now();
    const g = new Game({ level, speed: 'med', seed, rush: true, finale: true });
    const r = playLevel(g);
    console.log(`L${level + 1} s${seed}`, JSON.stringify(r), `${Date.now() - t} ms`);
  }
});
