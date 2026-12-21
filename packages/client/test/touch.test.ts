import { describe, expect, it } from 'vitest';
import type { ActiveDrop } from '@jelly/core';
import { Touch } from '../src/input/touch';

// A stand-in element: Touch only listens to it and captures the pointer.
const el = () => ({ addEventListener: () => {}, setPointerCapture: () => {} }) as unknown as HTMLElement;
const COL = 40;
const make = () => new Touch(el(), () => ({ left: 0, width: COL }));
const ev = (x: number, y = 300) => ({ pointerId: 1, clientX: x, clientY: y, timeStamp: 0, target: { closest: () => null } }) as unknown as PointerEvent;
const drop = (x = 3): ActiveDrop => ({ x, y: 15, rot: 0, a: 0, b: 1 }) as unknown as ActiveDrop;
// private handlers, as the browser would call them
const fire = (t: Touch, kind: 'down' | 'move' | 'up', x: number) => (t as unknown as Record<string, (e: PointerEvent) => void>)[kind](ev(x));

describe('touch swipes (3.6+)', () => {
  it('a swipe that lifts before the next frame still moves the Drop all the way', () => {
    const t = make();
    t.tick(drop(), false, 5);
    fire(t, 'down', 100);
    fire(t, 'move', 100 + 2 * COL);
    fire(t, 'up', 100 + 2 * COL);
    expect(t.tick(drop(), false, 5)).toEqual(['right', 'right']);
    expect(t.tick(drop(5), false, 5)).toEqual([]); // and then it lets go
  });

  it('a swipe made between Drops aims the next one as it appears', () => {
    const t = make();
    t.tick(null, false, 5);
    fire(t, 'down', 200);
    t.tick(null, false, 5);
    fire(t, 'move', 200 - 2 * COL);
    fire(t, 'up', 200 - 2 * COL);
    t.tick(null, false, 5);
    expect(t.tick(drop(3), false, 6)).toEqual(['left', 'left']);
  });

  it('a finger held over from the last Drop does not shove the next one', () => {
    const t = make();
    fire(t, 'down', 100);
    t.tick(drop(3), false, 5);
    t.tick(null, false, 5);
    fire(t, 'move', 100 + 2 * COL);
    expect(t.tick(drop(3), false, 6)).toEqual([]);
  });

  it('moves a column at 0.6 of a column of travel', () => {
    const t = make();
    fire(t, 'down', 100);
    t.tick(drop(3), false, 5);
    fire(t, 'move', 100 + 0.55 * COL);
    expect(t.tick(drop(3), false, 5)).toEqual([]);
    fire(t, 'move', 100 + 0.65 * COL);
    expect(t.tick(drop(3), false, 5)).toEqual(['right']);
  });

  it('a tap still rotates and nothing lingers', () => {
    const t = make();
    t.tick(drop(3), false, 5);
    fire(t, 'down', 100);
    fire(t, 'up', 100);
    expect(t.tick(drop(3), false, 5)).toEqual(['cw']);
    expect(t.grabbing).toBe(false);
  });
});

describe('flick on the parachuting Toon Blob (3.26+)', () => {
  const at = (t: Touch, kind: 'down' | 'move' | 'up', y: number) =>
    (t as unknown as Record<string, (e: PointerEvent) => void>)[kind](ev(100, y));
  const flick = (flickable: boolean) => {
    const t = make();
    const blob = { x: 3, y: 12, rot: 1, a: 0, b: 0 } as unknown as ActiveDrop;
    t.tick(blob, false, -1, flickable);
    at(t, 'down', 300);
    t.tick(blob, false, -1, flickable);
    at(t, 'move', 340);
    at(t, 'move', 400);
    at(t, 'up', 400);
    return t.tick(blob, false, -1, flickable);
  };

  it('a quick drag down slams a Drop', () => {
    expect(flick(true)).toEqual(['hard']);
  });

  it('but not the blob being steered', () => {
    expect(flick(false)).not.toContain('hard');
  });
});

describe('hold to guide rows (3.29+)', () => {
  // floor (bottom of row 0) at y=640, rows 40 px tall
  const guided = (y: number) => {
    const t = new Touch(el(), () => ({ left: 0, width: COL, floor: 640, rowH: 40 }));
    (t as unknown as Record<string, (e: PointerEvent) => void>).down(ev(100, y));
    return (t as unknown as { guideRow: () => number | null }).guideRow();
  };
  it('a finger on the bottom row takes it to the floor: no need to reach the screen edge below the jar', () => {
    expect(guided(630)).toBe(0);
    expect(guided(660)).toBe(0); // below the jar still does too
  });
  it('higher up it still stops just above the finger', () => {
    expect(guided(590)).toBe(2); // finger on row 1
    expect(guided(470)).toBe(5); // finger on row 4
  });
});
