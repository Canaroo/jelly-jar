import { test } from 'vitest';
import { Board, Game } from '../src';
test('dbg', () => {
  const g = new Game({ level: 0, speed: 'low', seed: 1, board: Board.fromRows(['RR......']), scripted: [{ a: 0, b: 1 }, { a: 2, b: 2 }], rush: true, rushMeter: 1 });
  g.step();
  const ev: string[] = [];
  const st = (c: any[] = []) => ev.push(...g.step({ cmds: c, soft: false }).map((e) => e.type));
  st(['rush']); st(['left']); st(['hard', 'hard']);
  for (let i = 0; i < 300; i++) st();
  console.log(ev.join(' '), g.phase, g.score, g.jellies, g.rushPops);
});
