import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, KITCHEN, kitchenOptions, type GameEvent } from '@jelly/core';
import { Tape, bestRunOn, hasBestRun, keepBestRun, loadBestRun, setBestRunOn } from '../src/ui/bestRun';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) });
});
const st = KITCHEN[20];

const key = (cells: { x: number; y: number }[]) => cells.map((p) => `${p.x},${p.y}`).sort().join(' ');

/** Drops every Drop where it comes in, nudged by `move`, writing it down. */
function play(tape: Tape, drops: number, move: (n: number) => 'left' | 'right', each?: (g: Game) => void, sets?: string[]): Game {
  const g = new Game(kitchenOptions(st));
  for (let n = 0; n < drops; n++) {
    for (let f = 0; f < 3000 && g.phase !== 'falling'; f++) tape.note(g.step(), g.board);
    each?.(g);
    let set: GameEvent | undefined;
    for (let f = 0; f < 200 && !set; f++) {
      const ev = g.step({ cmds: f ? [] : [move(n), 'hard'], soft: false });
      tape.note(ev, g.board);
      set = ev.find((e) => e.type === 'lock');
    }
    if (set?.type === 'lock') sets?.push(key(set.cells));
  }
  return g;
}

describe('Show my best run (4.7)', () => {
  it('is for the Medium and Fast Kitchen worlds', () => {
    expect(KITCHEN.filter(hasBestRun).map((s) => s.world)).toEqual(KITCHEN.filter((s) => s.world >= 3).map((s) => s.world));
  });

  it('shows each Drop just where the best run set it while the run is the same, and says so when it is not', () => {
    const first = new Tape();
    const landed: boolean[] = [];
    const sets: string[] = [];
    const move = (n: number) => (n % 2 ? 'left' : 'right') as 'left' | 'right';
    play(first, 6, move);
    keepBestRun(st, { seed: st.seed, score: 10, stars: 1, drops: first.drops });
    const best = loadBestRun(st)!;
    expect(best.drops).toEqual(first.drops);
    const again = new Tape();
    const spots: string[] = [];
    play(again, 6, move, (h) => {
      const spot = again.next(best, h.board)!;
      spots.push(key(spot.cells));
      landed.push(spot.same);
    }, sets);
    expect(sets).toHaveLength(6);
    expect(spots).toEqual(sets);
    expect(landed).toEqual(Array(6).fill(true));
    const other = new Tape();
    const same: boolean[] = [];
    play(other, 3, () => 'left', (h) => same.push(other.next(best, h.board)!.same));
    expect(same).toEqual([true, false, false]);
  });

  it('keeps the run with more stars, then the better score, and drops a run from another jar', () => {
    const run = (score: number, stars: number) => keepBestRun(st, { seed: st.seed, score, stars, drops: ['0001'] });
    run(50, 2);
    run(90, 1);
    expect(loadBestRun(st)).toMatchObject({ score: 50, stars: 2 });
    run(60, 2);
    expect(loadBestRun(st)).toMatchObject({ score: 60 });
    expect(loadBestRun({ ...st, seed: st.seed + 1 })).toBeNull();
  });

  it('still works for the session where storage is blocked', () => {
    const no = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no });
    const other = KITCHEN[30];
    keepBestRun(other, { seed: other.seed, score: 5, stars: 1, drops: ['0001'] });
    setBestRunOn(true);
    expect(loadBestRun(other)).toMatchObject({ score: 5 });
    expect(bestRunOn()).toBe(true);
  });

  it('marks the Drop the jar was shaken on', () => {
    const t = new Tape();
    const g = new Game(kitchenOptions(st));
    const lock = { type: 'lock', cells: [{ x: 2, y: 0 }, { x: 2, y: 1 }] } as GameEvent;
    t.note([{ type: 'rattle' }], g.board);
    t.note([lock], g.board);
    t.note([lock], g.board);
    expect(t.drops.map((d) => d[0] === '*')).toEqual([true, false]);
    expect(new Tape().next({ seed: 1, score: 1, stars: 1, drops: t.drops }, g.board)).toMatchObject({ shake: true, same: true });
  });
});
