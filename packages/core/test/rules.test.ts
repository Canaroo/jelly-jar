import { describe, expect, it } from 'vitest';
import {
  Board,
  DropQueue,
  Rng,
  buildAttack,
  clearCells,
  dropCells,
  findMatches,
  fits,
  generateLevel,
  jellyCount,
  lockDrop,
  maxJellyRow,
  placeGarbage,
  quickTurn,
  stepGravity,
  tryRotate,
  W,
  type ActiveDrop,
  type Color,
} from '../src';

const R = 0 as Color;
const B = 1 as Color;
const Y = 2 as Color;
const drop = (x: number, y: number, rot: 0 | 1 | 2 | 3, a = R, b = B): ActiveDrop => ({ x, y, rot, a, b });
const settle = (b: Board) => {
  while (stepGravity(b));
};

describe('rng & randomizer', () => {
  it('is deterministic per seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect([a.next(), a.next(), a.next()]).toEqual([b.next(), b.next(), b.next()]);
  });

  it('two queues with the same seed deal the same Drops', () => {
    const q1 = new DropQueue(7);
    const q2 = new DropQueue(7);
    for (let i = 0; i < 50; i++) expect(q1.next()).toEqual(q2.next());
  });

  it('never deals the same Drop 4 times in a row', () => {
    const q = new DropQueue(123);
    const seq = Array.from({ length: 5000 }, () => q.next());
    for (let i = 3; i < seq.length; i++) {
      const same = [1, 2, 3].every((k) => seq[i - k].a === seq[i].a && seq[i - k].b === seq[i].b);
      expect(same).toBe(false);
    }
  });

  it('peek matches next', () => {
    const q = new DropQueue(9);
    const p = q.peek();
    expect(q.next()).toEqual(p);
  });

  it('looking ahead (second preview) never changes the Drops dealt', () => {
    for (const seed of [1, 9, 123, 777]) {
      const plain = new DropQueue(seed);
      const ahead = new DropQueue(seed);
      for (let i = 0; i < 2000; i++) {
        const after = ahead.peekAt(1);
        expect(ahead.next()).toEqual(plain.next());
        expect(ahead.peek()).toEqual(after);
      }
    }
  });

  it('serves scripted Drops first', () => {
    const q = new DropQueue(1, [{ a: Y, b: Y }]);
    expect(q.next()).toEqual({ a: Y, b: Y });
  });
});

describe('rotation states', () => {
  it('maps the four states to the documented cells', () => {
    expect(dropCells(drop(3, 5, 0)).map((c) => [c.x, c.y])).toEqual([[3, 5], [4, 5]]);
    expect(dropCells(drop(3, 5, 1)).map((c) => [c.x, c.y])).toEqual([[3, 6], [3, 5]]);
    expect(dropCells(drop(3, 5, 2)).map((c) => [c.x, c.y])).toEqual([[4, 5], [3, 5]]);
    expect(dropCells(drop(3, 5, 3)).map((c) => [c.x, c.y])).toEqual([[3, 5], [3, 6]]);
  });

  it('cycles CW through all four states in open space', () => {
    const b = new Board();
    let d = drop(3, 5, 0);
    for (const expected of [1, 2, 3, 0]) {
      d = tryRotate(b, d, 1)!;
      expect(d.rot).toBe(expected);
      expect(d.x).toBe(3);
    }
  });

  it('CCW is the inverse of CW', () => {
    const b = new Board();
    const d = drop(3, 5, 0);
    expect(tryRotate(b, tryRotate(b, d, 1)!, -1)).toEqual(d);
  });
});

describe('wall kicks', () => {
  it('kicks one column left when rotating to horizontal against the right wall', () => {
    const b = new Board();
    const d = tryRotate(b, drop(W - 1, 5, 1), 1)!;
    expect(d).toMatchObject({ x: W - 2, rot: 2 });
  });

  it('kicks left when the right side is blocked by a piece, not just the wall', () => {
    const b = new Board();
    b.set(4, 5, { kind: 'jelly', color: R, link: null });
    const d = tryRotate(b, drop(3, 5, 1), 1)!;
    expect(d).toMatchObject({ x: 2, rot: 2 });
  });

  it('fails when both the rotation and the kick are blocked', () => {
    const b = new Board();
    b.set(2, 5, { kind: 'jelly', color: R, link: null });
    b.set(4, 5, { kind: 'jelly', color: R, link: null });
    expect(tryRotate(b, drop(3, 5, 1), 1)).toBeNull();
  });

  it('does not kick upward when rotating to vertical under an overhang', () => {
    const b = new Board();
    b.set(3, 6, { kind: 'jelly', color: R, link: null });
    expect(tryRotate(b, drop(3, 5, 0), 1)).toBeNull();
  });

  it('quick turn swaps the colors of a vertical Drop in a 1-wide gap', () => {
    const b = new Board();
    const d = drop(3, 5, 1, R, Y);
    const q = quickTurn(b, d)!;
    expect(q.rot).toBe(3);
    const [a1, b1] = dropCells(d);
    const [a2, b2] = dropCells(q);
    expect([a2.x, a2.y]).toEqual([b1.x, b1.y]);
    expect([b2.x, b2.y]).toEqual([a1.x, a1.y]);
  });

  it('fits() rejects out-of-bounds', () => {
    expect(fits(new Board(), drop(-1, 0, 0))).toBe(false);
    expect(fits(new Board(), drop(0, -1, 0))).toBe(false);
  });
});

describe('locking & links', () => {
  it('links the two halves toward each other in every state', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      const b = new Board();
      lockDrop(b, drop(3, 3, rot));
      const [a] = dropCells(drop(3, 3, rot));
      const p = b.partnerOf(a.x, a.y)!;
      expect(b.partnerOf(p.x, p.y)).toEqual({ x: a.x, y: a.y });
    }
  });
});

describe('matching', () => {
  it('finds a horizontal run of 4', () => {
    const b = Board.fromRows(['RRrR']);
    expect(findMatches(b).lines).toHaveLength(1);
  });

  it('finds a vertical run of 4', () => {
    const b = Board.fromRows(['b', 'B', 'b', 'B']);
    expect(findMatches(b).lines[0].cells).toHaveLength(4);
  });

  it('ignores runs of 3', () => {
    expect(findMatches(Board.fromRows(['YYY.Y'])).lines).toHaveLength(0);
  });

  it('counts a run of 5 as one line', () => {
    const m = findMatches(Board.fromRows(['RRRRR']));
    expect(m.lines).toHaveLength(1);
    expect(m.cells).toHaveLength(5);
  });

  it('counts an L shape as two lines with the corner deduplicated', () => {
    const m = findMatches(Board.fromRows(['R...', 'R...', 'R...', 'RRRR']));
    expect(m.lines).toHaveLength(2);
    expect(m.cells).toHaveLength(7);
  });

  it('does not match across different colors', () => {
    expect(findMatches(Board.fromRows(['RRBRR'])).lines).toHaveLength(0);
  });

  it('clearing severs the surviving partner', () => {
    const b = Board.fromRows(['ry']);
    b.linkH(0, 0);
    clearCells(b, [{ x: 0, y: 0 }]);
    expect(b.get(1, 0)!.link).toBeNull();
  });
});

describe('cascade gravity', () => {
  it('drops a loose half to the floor', () => {
    const b = Board.fromRows(['r', '.', '.']);
    settle(b);
    expect(b.get(0, 0)?.color).toBe(R);
  });

  it('never moves jellies', () => {
    const b = Board.fromRows(['R', '.', '.']);
    expect(stepGravity(b)).toBe(false);
  });

  it('a horizontal pair with one supported half stays put', () => {
    const b = Board.fromRows(['ry', 'R.']);
    b.linkH(0, 1);
    expect(stepGravity(b)).toBe(false);
  });

  it('a horizontal pair with no support falls as a unit', () => {
    const b = Board.fromRows(['ry', '..', '..']);
    b.linkH(0, 2);
    settle(b);
    expect(b.get(0, 0)?.link).toBe('R');
    expect(b.get(1, 0)?.link).toBe('L');
  });

  it('a vertical pair falls as a unit', () => {
    const b = Board.fromRows(['y', 'r', '.', '.']);
    b.linkV(0, 2);
    settle(b);
    expect(b.get(0, 0)?.color).toBe(R);
    expect(b.get(0, 1)?.color).toBe(Y);
    expect(b.get(0, 0)?.link).toBe('U');
  });

  it('a stack of loose halves falls together one step at a time', () => {
    const b = Board.fromRows(['y', 'r', '.']);
    stepGravity(b);
    expect(b.get(0, 0)?.color).toBe(R);
    expect(b.get(0, 1)?.color).toBe(Y);
  });
});

describe('level generation', () => {
  it('follows the jelly count and row cap formulas', () => {
    expect(jellyCount(0)).toBe(4);
    expect(jellyCount(20)).toBe(84);
    expect(jellyCount(25)).toBe(84);
    expect(maxJellyRow(14)).toBe(9);
    expect(maxJellyRow(16)).toBe(10);
    expect(maxJellyRow(18)).toBe(11);
    expect(maxJellyRow(19)).toBe(12);
  });

  it('builds every level 0–20 with the right count, under the cap, with no 3-in-a-row', () => {
    for (let level = 0; level <= 20; level++) {
      const b = generateLevel(level, 1000 + level);
      expect(b.countJellies()).toBe(jellyCount(level));
      for (let y = 0; y < 18; y++)
        for (let x = 0; x < W; x++) {
          const c = b.get(x, y);
          if (!c) continue;
          expect(y).toBeLessThanOrEqual(maxJellyRow(level));
          for (const [dx, dy] of [[1, 0], [0, 1]]) {
            const same =
              b.get(x + dx, y + dy)?.color === c.color && b.get(x + 2 * dx, y + 2 * dy)?.color === c.color;
            expect(same).toBe(false);
          }
        }
    }
  });

  it('is deterministic per seed', () => {
    expect(generateLevel(10, 5).cells).toEqual(generateLevel(10, 5).cells);
  });

  it('keeps colors roughly balanced', () => {
    const b = generateLevel(20, 77);
    const counts = [0, 0, 0];
    for (const c of b.cells) if (c) counts[c.color]++;
    for (const n of counts) expect(n).toBeGreaterThanOrEqual(20);
  });
});

describe('garbage', () => {
  it('sends nothing for no lines, or one line that pops no Jelly', () => {
    expect(buildAttack([], new Rng(1))).toBeNull();
    expect(buildAttack([R], new Rng(1))).toBeNull();
    expect(buildAttack([R], new Rng(1), 0)).toBeNull();
  });

  it('popping a Jelly always sends one segment in the popping line color', () => {
    const a = buildAttack([R], new Rng(1), 1)!;
    expect(a.colors).toEqual([R]);
    expect(buildAttack([Y], new Rng(1), 3)!.colors).toEqual([Y]);
  });

  it('sends one segment per line, colored by the lines, in distinct columns', () => {
    const a = buildAttack([R, Y, B], new Rng(1))!;
    expect(a.colors).toEqual([R, Y, B]);
    expect(new Set(a.columns).size).toBe(3);
  });

  it('caps at 4 per attack', () => {
    expect(buildAttack([R, R, B, B, Y, Y], new Rng(1))!.colors).toHaveLength(4);
  });

  it('lands in the hidden buffer rows and settles', () => {
    const b = new Board();
    placeGarbage(b, { colors: [R, B], columns: [0, 7] });
    settle(b);
    expect(b.get(0, 0)).toMatchObject({ color: R, garbage: true });
    expect(b.get(7, 0)).toMatchObject({ color: B, garbage: true });
  });
});
