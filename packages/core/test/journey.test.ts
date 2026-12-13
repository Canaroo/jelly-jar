import { describe, expect, it } from 'vitest';
import { Game, JOURNEY, JOURNEY_STAGES, journeyById, journeyOptions, starsFor, worldGate } from '../src';

describe('Journey stages (1.51+)', () => {
  it('has 10 worlds of 3, special stage last', () => {
    expect(JOURNEY).toHaveLength(JOURNEY_STAGES);
    expect(JOURNEY.map((s) => s.id).slice(0, 4)).toEqual(['1-1', '1-2', '1-3', '2-1']);
    for (const s of JOURNEY) expect(!!s.twist).toBe(s.stage === 2);
    expect(journeyById('10-3')?.index).toBe(29);
    expect(journeyById('11-1')).toBeNull();
  });

  it('is the same board and Drops for everyone', () => {
    for (const s of JOURNEY) {
      const a = new Game(journeyOptions(s));
      const b = new Game(journeyOptions(s));
      expect(a.board.cells).toEqual(b.board.cells);
      expect([a.nextDrop, a.afterNextDrop]).toEqual([b.nextDrop, b.afterNextDrop]);
      expect(a.jellies).toBeGreaterThan(0);
    }
  });

  it('special layouts keep their shape', () => {
    const towers = new Game(journeyOptions(journeyById('2-3')!));
    for (let y = 0; y < 18; y++) for (const x of [0, 3, 4, 7]) expect(towers.board.get(x, y)).toBeFalsy();
    const checker = new Game(journeyOptions(journeyById('5-3')!));
    for (let y = 0; y < 18; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) expect(checker.board.get(x, y)).toBeFalsy();
    const solid = new Game(journeyOptions(journeyById('3-3')!));
    expect(solid.nextDrop.a).toBe(solid.nextDrop.b);
    expect(new Game(journeyOptions(journeyById('1-3')!)).rushMeter).toBe(1);
  });

  it('stars: clear for one, targets for two and three', () => {
    const s = { ...JOURNEY[0], targets: [1000, 2000] as const };
    expect(starsFor(s, false, 99999)).toBe(0);
    expect(starsFor(s, true, 999)).toBe(1);
    expect(starsFor(s, true, 1000)).toBe(2);
    expect(starsFor(s, true, 2000)).toBe(3);
  });

  it('every stage has targets, ★★ below ★★★', () => {
    for (const s of JOURNEY) {
      expect(s.targets[0]).toBeGreaterThan(0);
      expect(s.targets[1]).toBeGreaterThan(s.targets[0]);
    }
  });

  it('worlds open with stars, never more than there are', () => {
    expect(worldGate(0)).toBe(0);
    for (let w = 1; w < 10; w++) {
      expect(worldGate(w)).toBeGreaterThan(worldGate(w - 1));
      expect(worldGate(w)).toBeLessThanOrEqual(w * 3 * 2);
    }
  });
});
