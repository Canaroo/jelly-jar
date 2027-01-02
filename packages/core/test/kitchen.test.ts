import { describe, expect, it } from 'vitest';
import { ALL_STAGES, Board, Game, KITCHEN, KITCHEN_FIRST, candies, feast, findMerge, findOrder, kitchenOptions, previewDrop, starsFor, type Feel, putCandy, type Candy, type CandySize, type Cell, type Color, type KitchenRules } from '../src';
import { choosePlan, inputFor } from '../src/bot';

const jelly = (color: Color): Cell => ({ kind: 'jelly', color, link: null });
const half = (color: Color): Cell => ({ kind: 'half', color, link: null });
const candy = (id: number, x: number, y: number, size: CandySize, color: Color): Candy => ({ id, x, y, size, color });
const rules = (o: Partial<KitchenRules> = {}): KitchenRules => ({ orders: [{ size: 3, color: 0, need: 9 }], shake: true, ...o });
/** A kitchen game on a hand-made jar, with its first Drop in. */
function play(setup: (b: Board) => void, r = rules()): Game {
  const board = new Board();
  setup(board);
  // one Jelly high in a corner, out of everything's way: with none, the stage would be won
  if (!board.get(7, 11)) board.set(7, 11, jelly(0));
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
  it('squeezes a match into a Gumdrop, which still counts as its color, and bigger candy does not', () => {
    const g = play((b) => [0, 1, 2, 3].forEach((x) => b.set(x, 0, half(1))));
    expect(candies(g.board)).toMatchObject([{ y: 0, size: 1, color: 1 }]);
    const row = (x: number, c: Candy) => play((b) => {
      putCandy(b, c);
      [0, 1, 2, 3].filter((i) => i !== x).forEach((i) => b.set(i, 0, half(1)));
    });
    // between three pills: all four pop, and leave nothing (4.6)
    const h = row(1, candy(50, 1, 0, 1, 1));
    expect(candies(h.board)).toEqual([]);
    expect(h.board.cells.filter(Boolean)).toHaveLength(1); // the far Jelly
    expect(row(1, candy(50, 1, 0, 1, 2)).board.cells.filter(Boolean)).toHaveLength(5); // another color
    const big = play((b) => {
      putCandy(b, candy(50, 0, 0, 2, 1));
      [2, 3, 4].forEach((x) => b.set(x, 0, half(1)));
    });
    expect(big.board.get(3, 0)?.kind).toBe('half');
  });

  it('a run crossing one with a Gumdrop in it pops clean too, and one apart from it still makes candy', () => {
    const g = play((b) => {
      putCandy(b, candy(50, 0, 0, 1, 1));
      [1, 2, 3].forEach((x) => b.set(x, 0, half(1)));
      [1, 2, 3].forEach((y) => b.set(3, y, half(1)));
    });
    expect(candies(g.board)).toEqual([]);
    const two = play((b) => {
      putCandy(b, candy(50, 0, 0, 1, 1));
      [1, 2, 3].forEach((x) => b.set(x, 0, half(1)));
      [0, 1, 2, 3].forEach((y) => b.set(6, y, half(2)));
    });
    expect(candies(two.board)).toMatchObject([{ size: 1, color: 2 }]);
  });

  it('the preview names the Gumdrop a Drop would pop', () => {
    const g = play((b) => putCandy(b, candy(50, 3, 0, 1, 0)));
    [1, 2].forEach((y) => g.board.set(3, y, half(0)));
    Object.assign(g.active!, { x: 3, rot: 0, a: 0, b: 1 });
    expect(previewDrop(g)).toMatchObject({ popped: [50], lean: [] });
  });

  it('two Gumdrops side by side merge rather than match', () => {
    const g = play((b) => {
      putCandy(b, candy(50, 1, 0, 1, 1));
      putCandy(b, candy(51, 2, 0, 1, 1));
      [0, 3].forEach((x) => b.set(x, 0, half(1)));
    });
    expect(sizes(g)).toEqual([2]);
  });

  it('a growing candy shoves pills aside, and gobbles one only when it is stuck', () => {
    const grow = (wall: boolean) => play((b) => {
      putCandy(b, candy(50, 3, 0, 1, 0));
      putCandy(b, candy(51, 3, 1, 1, 0));
      b.set(2, 0, jelly(1));
      b.set(2, 1, jelly(1));
      b.set(4, 0, half(2));
      if (wall) b.set(5, 0, jelly(2));
      b.set(1, 0, jelly(0));
    });
    const g = grow(true);
    const h = grow(false);
    expect(sizes(g)).toEqual([2]);
    expect(sizes(h)).toEqual([2]);
    const pills = (q: Game) => q.board.cells.filter((c) => c?.kind === 'half' && !c.candy).length;
    expect([pills(g), pills(h)]).toEqual([1, 1]); // room on the other side of the two: it gobbles Jellies there instead
    const stuck = play((b) => {
      putCandy(b, candy(50, 0, 0, 1, 0));
      putCandy(b, candy(51, 0, 1, 1, 0));
      b.set(1, 0, half(2));
      b.set(2, 0, jelly(1));
    });
    expect([sizes(stuck), pills(stuck)]).toEqual([[2], 0]);
  });

  it('a shove can push two others together and start a chain', () => {
    const g = play((b) => {
      putCandy(b, candy(50, 0, 0, 1, 0));
      putCandy(b, candy(51, 0, 1, 1, 0));
      b.set(1, 1, half(1));
      b.set(1, 0, half(2));
      putCandy(b, candy(52, 2, 0, 1, 1));
      putCandy(b, candy(53, 4, 0, 1, 2));
    });
    expect(g.candyMade[1]).toBe(2);
  });

  it('small candy drops off an edge to the lower side, and stays put when both sides are the same', () => {
    const at = (x: number, step?: number) => candies(play((b) => {
      b.set(x, 0, jelly(0));
      b.set(x, 1, jelly(1));
      if (step !== undefined) b.set(step, 0, jelly(2));
      putCandy(b, candy(50, x, 2, 1, 1));
    }).board)[0];
    expect(at(3)).toMatchObject({ x: 3, y: 2 });
    expect(at(3, 2)).toMatchObject({ x: 4, y: 0 });
    expect(at(0)).toMatchObject({ x: 1, y: 0 });
  });

  it('merges any two touching candies of a size, corners too, the newer one picking the color', () => {
    const pair = (x: number, y: number, size: CandySize = 1) => {
      const b = new Board();
      putCandy(b, candy(1, 3, 1, 1, 0));
      putCandy(b, candy(2, x, y, size, 2));
      return findMerge(b, 3);
    };
    for (const [x, y] of [[4, 1], [2, 1], [3, 2], [3, 0], [4, 2], [2, 2], [4, 0], [2, 0]]) expect(pair(x, y)).toMatchObject({ into: { size: 2, color: 2 } });
    expect(pair(5, 1)).toBeNull(); // a gap between them
    expect(pair(4, 1, 2)).toBeNull(); // different sizes
  });

  it('two Gumdrops wedged between Jawbreakers still merge: they pop out on top and eat what they touched', () => {
    // the jar from a player's screenshot of K1-1 (4.4), where they just sat there
    const g = play((b) => {
      putCandy(b, candy(1, 1, 0, 3, 0));
      putCandy(b, candy(2, 5, 1, 3, 2));
      b.set(0, 0, { kind: 'half', color: 2, link: 'U' });
      b.set(0, 1, { kind: 'half', color: 1, link: 'D' });
      putCandy(b, candy(3, 0, 2, 1, 1));
      b.set(5, 0, jelly(0));
      b.set(6, 0, jelly(1));
      putCandy(b, candy(4, 7, 0, 1, 2));
      putCandy(b, candy(5, 4, 0, 1, 0));
      putCandy(b, candy(6, 4, 1, 1, 0));
    });
    expect(sizes(g).sort()).toEqual([1, 1, 2, 3, 3]);
    expect(g.board.get(5, 0)?.kind).not.toBe('jelly'); // it was touching them
    expect(g.board.get(6, 0)?.kind).toBe('jelly'); // that one wasn't
    expect(findMerge(g.board, 99)).toBeNull();
  });

  it('a grown candy eats every Jelly it touches, whatever its color, and no others', () => {
    const g = play((b) => {
      putCandy(b, candy(1, 3, 0, 1, 0));
      putCandy(b, candy(2, 4, 0, 1, 0));
      b.set(2, 0, jelly(1)); // beside it
      b.set(5, 2, jelly(2)); // corner
      b.set(3, 1, jelly(1)); // right where it grows
      b.set(1, 0, jelly(2)); // one cell away
      b.set(3, 3, jelly(0));
    });
    expect(sizes(g)).toEqual([2]);
    expect([g.jellies, g.gobbled]).toEqual([3, 3]);
    expect([g.board.get(1, 0)?.kind, g.board.get(3, 3)?.kind]).toEqual(['jelly', 'jelly']);
  });

  it('eats the Jellies around it one at a time, clockwise from the top, and is done before the merge ends', () => {
    const into = candy(9, 3, 1, 2, 0);
    const f = feast({ into, gobbled: [{ x: 3, y: 1 }, { x: 2, y: 1 }, { x: 4, y: 0 }, { x: 5, y: 3 }, { x: 4, y: 3 }] });
    expect(f.ring).toEqual([{ x: 4, y: 3 }, { x: 5, y: 3 }, { x: 4, y: 0 }, { x: 2, y: 1 }]); // not the one under it
    expect(f.first + f.step * 3 + f.reach).toBeLessThanOrEqual(f.done);
    expect(f.done).toBeLessThan(f.total);
    // even the biggest meal stays under two seconds, and eating nothing takes no longer than the merge itself
    const ring = Array.from({ length: 16 }, (_, i) => ({ x: i < 5 ? i : i < 10 ? i - 5 : i % 2 ? 0 : 4, y: i < 5 ? 0 : i < 10 ? 4 : 1 + ((i - 10) >> 1) }));
    expect(feast({ into: candy(9, 1, 1, 3, 0), gobbled: ring }).total).toBeLessThan(120);
    expect(feast({ into, gobbled: [] }).total).toBe(24);
  });

  it('is won when the last Jelly goes, eaten or matched, with orders only a bonus', () => {
    const won = (setup: (b: Board) => void, r = rules()) => {
      const board = new Board();
      setup(board);
      const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: r });
      run(g, () => g.phase === 'won');
      return g;
    };
    const two = (b: Board) => {
      putCandy(b, candy(1, 3, 0, 1, 0));
      putCandy(b, candy(2, 4, 0, 1, 0));
      b.set(2, 0, jelly(1));
    };
    expect(won(two).orders[0].done).toBe(0);
    won((b) => [0, 1, 2, 3].forEach((x) => b.set(x, 0, x ? half(1) : jelly(1))));
    // the candy that ate the last one still fills its order
    expect(won(two, rules({ orders: [{ size: 2, color: null, need: 1 }] })).orders[0].done).toBe(1);
  });

  it('the preview says exactly what the Drop will set off, and changes nothing', () => {
    let eats = 0;
    {
      const g = new Game(kitchenOptions(KITCHEN[2]));
      for (let n = 0; n < 14; n++) {
        for (let f = 0; f < 3000 && g.phase !== 'falling'; f++) g.step({ cmds: [], soft: false });
        // the bot lines the Drop up, so some of them do merge candy
        const plan = choosePlan(g);
        for (let f = 0; f < 60 && (g.active!.rot !== plan.rot || g.active!.x !== plan.x); f++) g.step({ cmds: inputFor(g, plan, { n: 0 }).cmds, soft: false });
        const was = JSON.stringify(g.snapshot());
        const pre = previewDrop(g);
        expect(JSON.stringify(g.snapshot())).toBe(was);
        const jellies = new Set(g.board.cells.flatMap((c, i) => (c?.kind === 'jelly' ? [i] : [])));
        const eaten: number[] = [];
        for (let f = 0, go = true; f < 3000 && go; f++)
          for (const e of g.step({ cmds: f ? [] : ['hard'], soft: false })) {
            if (e.type === 'flatten') eaten.push(...e.cells.filter((p) => p.kind === 'jelly').map((p) => p.y * 8 + p.x).filter((i) => jellies.has(i)));
            if (e.type === 'candyMerge') eaten.push(...e.gobbled.map((p) => p.y * 8 + p.x).filter((i) => jellies.has(i)));
            if (e.type === 'spawn' || e.type === 'won' || e.type === 'lost') go = false;
          }
        expect(pre.eaten.map((p) => p.y * 8 + p.x)).toEqual(eaten);
        eats += eaten.length;
      }
    }
    expect(eats).toBeGreaterThan(0);
  }, 20000);

  it('two Jawbreakers go off in a Grand Pop and leave none behind', () => {
    const g = play((b) => {
      putCandy(b, candy(1, 0, 0, 3, 2));
      putCandy(b, candy(2, 3, 0, 3, 1));
      b.set(7, 9, jelly(0));
    });
    expect(sizes(g)).toEqual([]);
    expect(g.candyMade[3]).toBe(1);
  });

  it('a big candy rests on what holds both its sides, and rolls off an edge', () => {
    const on = (...xs: number[]) => candies(play((b) => {
      putCandy(b, candy(1, 2, 6, 2, 0));
      xs.forEach((x) => b.set(x, 1, jelly(0)));
    }).board)[0];
    expect(on(2, 3)).toMatchObject({ x: 2, y: 2, size: 2 });
    expect(on(3)).toMatchObject({ x: 1, y: 0, size: 2 });
  });

  describe('a Jawbreaker rolls', () => {
    /** Drops the piece and plays on until the next one (or the win). */
    const turn = (g: Game) => {
      const ev = g.step({ cmds: ['hard'], soft: false });
      for (let i = 0; i < 2000 && !ev.some((e) => e.type === 'spawn' || e.type === 'won'); i++) ev.push(...g.step({ cmds: [], soft: false }));
      return ev;
    };
    /** The Jawbreaker at x 2-4 on the floor, and a Drop placed at `x`, `rot`. */
    const push = (x: number, rot: number, setup: (b: Board) => void = () => {}) => {
      const g = play((b) => {
        putCandy(b, candy(50, 2, 0, 3, 1));
        setup(b);
      });
      Object.assign(g.active!, { x, rot, a: 0, b: 2 });
      const ev = turn(g);
      return { g, ev, jaw: candies(g.board).find((c) => c.size === 3) };
    };

    it('away from a piece landing beside it or on one side of its top, until the wall', () => {
      expect(push(1, 1).jaw).toMatchObject({ x: 5, y: 0 }); // standing at its left
      expect(push(5, 1).jaw).toMatchObject({ x: 0, y: 0 }); // at its right
      expect(push(2, 1).jaw).toMatchObject({ x: 5, y: 0 }); // on the left of its top
      expect(push(4, 1).jaw).toMatchObject({ x: 0, y: 0 });
      expect(push(3, 1).jaw).toMatchObject({ x: 2, y: 0 }); // dead centre: balanced
      expect(push(7, 1).jaw).toMatchObject({ x: 2, y: 0 }); // not touching
    });

    it('flattening Jellies and pills on the way, for points, but not other candy', () => {
      const { g, ev, jaw } = push(1, 1, (b) => {
        b.set(5, 0, jelly(0));
        b.set(6, 1, jelly(2));
        b.set(6, 0, half(2));
      });
      expect(jaw).toMatchObject({ x: 5, y: 0 });
      expect(g.jellies).toBe(1); // the far one
      expect(ev.find((e) => e.type === 'rollEnd')).toMatchObject({ jellies: 2, points: 2 * 2 * 20 });
      const held = push(1, 1, (b) => putCandy(b, candy(51, 6, 0, 1, 0)));
      expect(held.jaw).toMatchObject({ x: 3, y: 0 });
      expect(sizes(held.g).sort()).toEqual([1, 3]);
    });

    it('into another one for a Grand Pop, which can fill an order', () => {
      const board = new Board();
      putCandy(board, candy(50, 1, 0, 3, 1));
      putCandy(board, candy(51, 5, 0, 3, 2));
      board.set(0, 11, jelly(0));
      const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: rules({ orders: [{ size: 4, color: null, need: 1 }] }) });
      run(g, () => g.phase === 'falling');
      expect(sizes(g)).toEqual([3, 3]);
      Object.assign(g.active!, { x: 1, rot: 1, a: 0, b: 2 });
      turn(g);
      expect([sizes(g), g.candyMade[3], g.orders[0].done]).toEqual([[], 1, 1]);
    });

    it('off an edge, and wins the stage if it flattens the last Jelly', () => {
      const edge = play((b) => {
        for (let y = 0; y < 4; y++) b.set(0, y, jelly((y % 2) as Color));
        b.set(6, 0, jelly(2)); // it has dropped to the floor by the time it gets here, so it flattens this
        putCandy(b, candy(50, 0, 4, 3, 1));
      });
      expect(candies(edge.board)[0]).toMatchObject({ x: 5, y: 0 });
      expect(edge.board.get(6, 0)?.candy).toBeTruthy();
      expect(edge.jellies).toBe(5);
      const board = new Board();
      putCandy(board, candy(50, 2, 0, 3, 1));
      board.set(6, 0, jelly(0));
      const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: rules() });
      run(g, () => g.phase === 'falling');
      Object.assign(g.active!, { x: 1, rot: 1, a: 0, b: 2 });
      turn(g);
      expect(g.phase).toBe('won');
    });

    it('where the preview says it will', () => {
      const g = play((b) => {
        putCandy(b, candy(50, 2, 0, 3, 1));
        b.set(6, 0, jelly(0));
      });
      Object.assign(g.active!, { x: 1, rot: 1, a: 0, b: 2 });
      expect(previewDrop(g)).toMatchObject({ rolls: [{ id: 50, dir: 1, x: 5, y: 0 }], eaten: [{ x: 6, y: 0 }] });
    });
  });

  it('an order takes only the candy it asks for', () => {
    const board = new Board();
    putCandy(board, candy(1, 0, 0, 2, 0));
    expect(findOrder(board, [{ size: 2, color: 1, need: 1, done: 0 }])).toBeNull();
    expect(findOrder(board, [{ size: 2, color: 0, need: 1, done: 1 }])).toBeNull();
    expect(findOrder(board, [{ size: 2, color: null, need: 1, done: 0 }])).toMatchObject({ order: 0, candy: { id: 1 } });
  });

  it('Shake the Jar drops everything, Jellies too, keeps their order, and gives the Drop back', () => {
    const g = play((b) => {
      b.set(1, 5, jelly(2));
      b.set(1, 2, jelly(1));
      b.set(1, 6, half(0));
      b.set(4, 3, jelly(0));
      putCandy(b, candy(1, 4, 4, 2, 1)); // a Bonbon held up by one Jelly
    });
    const before = { a: g.active!.a, b: g.active!.b, drops: g.drops, jellies: g.jellies };
    g.step({ cmds: ['rush'], soft: false });
    expect(g.rattles).toBe(0); // not full yet
    g.rattleMeter = 1;
    const seen = g.step({ cmds: ['rush'], soft: false });
    for (let i = 0; i < 600 && g.phase !== 'falling'; i++) seen.push(...g.step({ cmds: [], soft: false }));
    expect([0, 1, 2].map((y) => [g.board.get(1, y)?.kind, g.board.get(1, y)?.color])).toEqual([['jelly', 1], ['jelly', 2], ['half', 0]]);
    expect(g.board.get(4, 0)?.kind).toBe('jelly');
    expect(candies(g.board)[0].y).toBe(0); // off the lone Jelly's side and down
    expect(g.board.get(7, 0)?.kind).toBe('jelly');
    expect({ a: g.active!.a, b: g.active!.b, drops: g.drops, jellies: g.jellies }).toEqual(before);
    expect(g.rattleMeter).toBe(0);
    const land = seen.find((e) => e.type === 'squishLand');
    expect(land).toMatchObject({ rows: 11 });
    expect((land as { cells: unknown[] }).cells).toHaveLength(4);
    // from here on they hold still again
    expect(g.canRattle).toBe(false);
  });

  it('a shake with nothing in the air is not spent', () => {
    const g = play((b) => {
      for (let y = 0; y < 12; y++) b.set(7, y, jelly((y % 3) as Color));
    });
    g.rattleMeter = 1;
    g.step({ cmds: ['rush'], soft: false });
    expect([g.rattles, g.rattleMeter, g.phase]).toEqual([0, 1, 'falling']);
  });

  it('a shake can set off matches and merges, and can win the stage', () => {
    const board = new Board();
    [0, 1, 2, 3].forEach((x) => board.set(x, x * 2, jelly(1)));
    const g = new Game({ level: 0, speed: 'low', seed: 7, board, kitchen: rules() });
    run(g, () => g.phase === 'falling');
    g.rattleMeter = 1;
    g.step({ cmds: ['rush'], soft: false });
    run(g, () => g.phase === 'won');
    expect(g.jellies).toBe(0);
  });

  it('plays the same from a snapshot taken mid-shake', () => {
    const g = new Game(kitchenOptions(KITCHEN[2]));
    run(g, () => g.phase === 'falling');
    g.rattleMeter = 1;
    g.step({ cmds: ['rush'], soft: false });
    for (let i = 0; i < 40; i++) g.step({ cmds: [], soft: false });
    const h = Game.restore(JSON.parse(JSON.stringify(g.snapshot())))!;
    for (let i = 0; i < 900; i++) for (const q of [g, h]) q.step({ cmds: i % 50 === 0 ? ['hard'] : [], soft: false });
    expect(h.snapshot()).toEqual(g.snapshot());
  });

  it('plays the same from a snapshot', () => {
    const g = new Game(kitchenOptions(KITCHEN[1]));
    for (let i = 0; i < 900; i++) g.step({ cmds: i % 40 === 0 ? ['right'] : i % 90 === 0 ? ['hard'] : [], soft: false });
    const h = Game.restore(JSON.parse(JSON.stringify(g.snapshot())))!;
    for (let i = 0; i < 1500; i++) for (const q of [g, h]) q.step({ cmds: i % 50 === 0 ? ['hard'] : i % 30 === 0 ? ['left'] : [], soft: false });
    expect(h.snapshot()).toEqual(g.snapshot());
  });

  it('a Jawbreaker fills its order as it is made, and stays in the jar to roll', () => {
    const bonbons = (need: number, color: Color | null) => play((b) => {
      putCandy(b, candy(1, 0, 0, 2, 0));
      putCandy(b, candy(2, 2, 0, 2, 1));
    }, rules({ orders: [{ size: 3, color, need }] }));
    const g = bonbons(1, null);
    expect(g.orders[0].done).toBe(1);
    expect(sizes(g)).toEqual([3]);
    const made = candies(g.board)[0].color;
    expect(bonbons(1, made).orders[0].done).toBe(1);
    expect(bonbons(1, ((made + 1) % 3) as Color).orders[0].done).toBe(0);
  });
});

describe('the Candy Kitchen Journey', () => {
  it('has ten worlds of five stages after every other stage, each world ending in a special', () => {
    expect(KITCHEN).toHaveLength(50);
    expect(ALL_STAGES.slice(KITCHEN_FIRST)).toEqual(KITCHEN);
    expect(new Set(ALL_STAGES.map((s) => s.id)).size).toBe(ALL_STAGES.length);
    ALL_STAGES.forEach((s, i) => expect(s.index).toBe(i));
    KITCHEN.forEach((s, n) => {
      expect(s.label).toBe(`K${Math.floor(n / 5) + 1}-${(n % 5) + 1}`);
      expect(!!s.twist).toBe(n % 5 === 4);
      expect(s.par).toBeGreaterThan(5);
      expect(s.targets[0]).toBeLessThan(s.targets[1]);
    });
    expect(new Set(KITCHEN.filter((s) => s.twist).map((s) => s.twist!.kind)).size).toBe(10);
  });

  it('opens every stage with its jar as drawn: nothing falls, matches or merges before the first Drop', () => {
    for (const s of KITCHEN) {
      const g = new Game(kitchenOptions(s));
      const at = JSON.stringify(g.board.cells);
      const n = g.jellies;
      // the towers and the checkerboard may hold one fewer than asked
      expect(Math.abs(n - s.kitchen!.jellies)).toBeLessThanOrEqual(1);
      run(g, () => g.phase === 'falling');
      expect(JSON.stringify(g.board.cells), s.id).toBe(at);
      expect(g.rattleMeter).toBe(s.kitchen!.rules.shakeFull ? 1 : 0);
      expect(g.dropLimit).toBe(0);
    }
  });

  it('numbers new candy after the candy already in the jar', () => {
    const s = KITCHEN.find((x) => x.twist?.kind === 'bonbonBox')!;
    const g = new Game(kitchenOptions(s));
    expect(candies(g.board).map((c) => c.id)).toEqual([1, 2]);
    expect((g as unknown as { candyId: number }).candyId).toBe(3);
  });
});

describe('the worlds\u2019 own feels (4.7)', () => {
  const felt = (feel: Feel, setup: (b: Board) => void) => play(setup, rules({ shake: false, feel }));
  /** Set the Drop in play down in a far column (two colors that match nothing), and wait for the next one. */
  const dropAt = (g: Game, x: number) => {
    Object.assign(g.active!, { x, rot: 1, a: 1, b: 2 });
    const n = g.drops;
    g.step({ cmds: ['hard'], soft: false });
    run(g, () => g.phase === 'falling' && g.drops > n);
  };

  it('taffy reaches over a gap of one: every size in the boss, only Gumdrops in the taste', () => {
    const gums = (gap: number, boss: boolean, size: CandySize = 1) => sizes(felt({ kind: 'taffy', boss }, (b) => {
      putCandy(b, candy(50, 0, 0, size, 0));
      putCandy(b, candy(51, size + gap, 0, size, 1));
    }));
    expect(gums(1, false)).toEqual([2]);
    expect(gums(2, true)).toEqual([1, 1]);
    expect(gums(1, false, 2)).toEqual([2, 2]);
    expect(gums(1, true, 2)).toEqual([3]);
    expect(sizes(play((b) => { putCandy(b, candy(50, 0, 0, 1, 0)); putCandy(b, candy(51, 2, 0, 1, 1)); }))).toEqual([1, 1]);
  });

  it('syrup holds the candy that touches it, and lets everything else fall', () => {
    const g = felt({ kind: 'syrup', boss: true, pockets: [{ x: 1, y: 4 }] }, (b) => {
      putCandy(b, candy(50, 1, 6, 1, 0));
      putCandy(b, candy(51, 4, 6, 1, 1));
      b.set(6, 6, half(2));
    });
    expect(candies(g.board).map((c) => [c.id, c.y])).toEqual([[51, 0], [50, 4]]);
    expect(g.board.get(6, 0)?.kind).toBe('half');
  });

  it('syrup stops a rolling Jawbreaker, and one it holds does not set off', () => {
    const roll = (px: number) => {
      const g = felt({ kind: 'syrup', boss: true, pockets: [{ x: px, y: 1 }] }, (b) => putCandy(b, candy(50, 1, 0, 3, 0)));
      dropAt(g, 0);
      return candies(g.board)[0].x;
    };
    expect(roll(5)).toBe(3); // its right edge meets the pocket in column 5
    expect(roll(2)).toBe(1);
  });

  it('chocolate carries candy one column along after each Drop, and no further', () => {
    const g = felt({ kind: 'chocolate', boss: false, dir: 1 }, (b) => {
      putCandy(b, candy(50, 2, 0, 1, 0));
      putCandy(b, candy(51, 4, 0, 2, 1));
    });
    const at = () => candies(g.board).map((c) => c.x);
    expect(at()).toEqual([2, 4]); // not before a Drop lands
    dropAt(g, 0);
    expect(at()).toEqual([3, 4]); // the taste moves Gumdrops only
    dropAt(g, 0);
    expect(at()).toEqual([3, 4]);
    const boss = felt({ kind: 'chocolate', boss: true, dir: 1 }, (b) => putCandy(b, candy(51, 3, 0, 2, 1)));
    dropAt(boss, 0);
    expect(candies(boss.board)[0].x).toBe(4);
  });

  it('roped candy stays apart until a match pops beside it, then both come free', () => {
    const tied = (match: boolean) => felt({ kind: 'licorice', boss: false }, (b) => {
      putCandy(b, { ...candy(50, 0, 0, 2, 0), tied: 1 });
      putCandy(b, { ...candy(51, 2, 0, 2, 1), tied: 1 });
      if (match) [0, 1, 2, 3].forEach((x) => b.set(x, 2, half(2)));
    });
    expect(candies(tied(false).board).map((c) => [c.size, c.tied])).toEqual([[2, 1], [2, 1]]);
    const g = tied(true);
    expect(Math.max(...sizes(g))).toBe(3);
    expect(candies(g.board).some((c) => c.tied)).toBe(false);
  });

  it('comes as a taste in the fourth stage and in full in the fifth, in Worlds 5 to 8', () => {
    for (const s of KITCHEN) {
      const feel = s.kitchen!.rules.feel;
      const on = s.world >= 4 && s.world <= 7 && s.stage >= 3;
      expect(!!feel, s.id).toBe(on);
      if (on) expect(feel!.boss).toBe(s.stage === 4);
      if (on && s.stage === 4) expect(s.twist!.kind).toBe(feel!.kind);
    }
  });

  it('plays the same from a snapshot, and the preview is what happens', () => {
    for (const s of KITCHEN.filter((q) => q.kitchen!.rules.feel?.boss)) {
      const g = new Game(kitchenOptions(s));
      for (let i = 0; i < 6; i++) {
        run(g, () => g.phase === 'falling');
        const h = Game.restore(JSON.parse(JSON.stringify(g.snapshot())))!;
        const want = previewDrop(g).lean.map((l) => l.id).sort();
        const here = new Set(candies(g.board).map((c) => c.id));
        const met: number[] = [];
        const n = g.drops;
        for (let f = 0; f < 3000 && !(g.phase === 'falling' && g.drops > n); f++) {
          const cmd = { cmds: f ? [] : ['hard' as const], soft: false };
          for (const e of g.step(cmd)) if (e.type === 'candyMerge') met.push(...[e.a.id, e.b.id].filter((id) => here.has(id)));
          h.step(cmd);
        }
        expect(met.sort(), s.id).toEqual(want);
        expect(h.snapshot()).toEqual(g.snapshot());
      }
    }
  });

  it('★★★ takes its score within par Drops, in the Kitchen only', () => {
    const s = KITCHEN[0];
    expect(starsFor(s, true, s.targets[1], s.par)).toBe(3);
    expect(starsFor(s, true, s.targets[1], s.par + 1)).toBe(2);
    expect(starsFor(s, true, s.targets[1])).toBe(2); // a saved score alone never earns it
    expect(starsFor(ALL_STAGES[0], true, ALL_STAGES[0].targets[1], 999)).toBe(3);
  });
});
