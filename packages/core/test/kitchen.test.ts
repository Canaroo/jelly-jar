import { describe, expect, it } from 'vitest';
import { ALL_STAGES, Board, Game, KITCHEN, candies, findMerge, findOrder, kitchenOptions, putCandy, type Candy, type CandySize, type Cell, type Color, type KitchenRules } from '../src';

const jelly = (color: Color): Cell => ({ kind: 'jelly', color, link: null });
const half = (color: Color): Cell => ({ kind: 'half', color, link: null });
const candy = (id: number, x: number, y: number, size: CandySize, color: Color): Candy => ({ id, x, y, size, color });
const rules = (o: Partial<KitchenRules> = {}): KitchenRules => ({ orders: [{ size: 3, color: 0, need: 9 }], tip: true, ...o });
/** A kitchen game on a hand-made jar, with its first Drop in. */
function play(setup: (b: Board) => void, r = rules()): Game {
  const board = new Board();
  setup(board);
  const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: r });
  run(g, () => g.phase === 'falling');
  return g;
}
function run(g: Game, until: () => boolean, max = 3000): void {
  for (let i = 0; i < max && !until(); i++) g.step({ cmds: [], soft: false });
  expect(until()).toBe(true);
}
const sizes = (g: Game) => candies(g.board).map((c) => c.size);

describe('the Candy Kitchen', () => {
  it('squeezes a match into a Gumdrop, which is never part of a match', () => {
    const g = play((b) => [0, 1, 2, 3].forEach((x) => b.set(x, 0, half(1))));
    expect(candies(g.board)).toMatchObject([{ y: 0, size: 1, color: 1 }]);
    const h = play((b) => {
      putCandy(b, candy(50, 0, 0, 1, 1));
      [1, 2, 3].forEach((x) => b.set(x, 0, half(1)));
    });
    expect(h.board.get(1, 0)?.kind).toBe('half');
  });

  it('merges any two touching candies of a size, the newer one picking the color, and not two apart or of different sizes', () => {
    const b = new Board();
    putCandy(b, candy(1, 0, 0, 1, 0));
    putCandy(b, candy(2, 1, 0, 1, 2));
    expect(findMerge(b, 3)).toMatchObject({ into: { size: 2, color: 2 } });
    const apart = new Board();
    putCandy(apart, candy(1, 0, 0, 1, 0));
    putCandy(apart, candy(2, 1, 1, 1, 0)); // only corner to corner
    putCandy(apart, candy(3, 2, 0, 2, 0)); // a bigger one beside it
    expect(findMerge(apart, 4)).toBeNull();
  });

  it('gobbles the Jellies it grows over, and counts them', () => {
    const g = play((b) => {
      putCandy(b, candy(1, 3, 0, 1, 0));
      putCandy(b, candy(2, 4, 0, 1, 0));
      b.set(3, 1, jelly(1));
      b.set(4, 1, jelly(2));
      b.set(0, 0, jelly(2));
    });
    expect(sizes(g)).toEqual([2]);
    expect([g.jellies, g.gobbled]).toEqual([1, 2]);
  });

  it('two Jawbreakers go off in a Grand Pop and leave none behind', () => {
    const g = play((b) => {
      putCandy(b, candy(1, 0, 0, 3, 2));
      putCandy(b, candy(2, 3, 0, 3, 1));
      b.set(7, 9, jelly(0));
    });
    expect(sizes(g)).toEqual([]);
    expect(g.candyMade[3]).toBe(1);
  });

  it('a big candy rests on whatever is under any part of it', () => {
    const g = play((b) => {
      putCandy(b, candy(1, 2, 6, 2, 0));
      b.set(3, 1, jelly(0));
    });
    expect(candies(g.board)).toMatchObject([{ x: 2, y: 2, size: 2 }]);
  });

  it('wins when the last order is filled, with Jellies still in the jar', () => {
    const board = new Board();
    putCandy(board, candy(1, 0, 0, 1, 0));
    putCandy(board, candy(2, 1, 0, 1, 1));
    board.set(7, 0, jelly(0));
    expect(findOrder(board, [{ size: 2, color: 1, need: 1, done: 0 }])).toBeNull();
    const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: rules({ orders: [{ size: 2, color: 1, need: 1 }] }) });
    run(g, () => g.phase === 'won');
    expect(g.jellies).toBe(1);
  });

  it('Tip the Jar slides what is loose to the side the Drop is on, holds the Jellies, and gives the Drop back', () => {
    const g = play((b) => {
      b.set(4, 0, half(0));
      putCandy(b, candy(1, 6, 0, 1, 1));
      b.set(1, 0, jelly(2));
    });
    const before = { a: g.active!.a, b: g.active!.b, drops: g.drops };
    g.step({ cmds: ['rush'], soft: false });
    expect(g.tips).toBe(0); // not full yet
    g.tipMeter = 1;
    while (g.tipDir > 0) g.step({ cmds: ['left'], soft: false });
    g.step({ cmds: ['rush'], soft: false });
    run(g, () => g.phase === 'falling');
    expect(g.board.get(1, 0)?.kind).toBe('jelly');
    expect(g.board.get(2, 0)).toMatchObject({ kind: 'half', color: 0 });
    expect(candies(g.board)).toMatchObject([{ x: 3, y: 0 }]);
    expect({ a: g.active!.a, b: g.active!.b, drops: g.drops }).toEqual(before);
    expect(g.tipMeter).toBe(0);
  });

  it('plays the same from a snapshot', () => {
    const g = new Game(kitchenOptions(KITCHEN[1]));
    for (let i = 0; i < 900; i++) g.step({ cmds: i % 40 === 0 ? ['right'] : i % 90 === 0 ? ['hard'] : [], soft: false });
    const h = Game.restore(JSON.parse(JSON.stringify(g.snapshot())))!;
    for (let i = 0; i < 1500; i++) for (const q of [g, h]) q.step({ cmds: i % 50 === 0 ? ['hard'] : i % 30 === 0 ? ['left'] : [], soft: false });
    expect(h.snapshot()).toEqual(g.snapshot());
  });

  it('stays out of the live game', () => {
    expect(ALL_STAGES.some((s) => s.kitchen)).toBe(false);
  });
});
