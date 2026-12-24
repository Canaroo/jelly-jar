import { describe, expect, it } from 'vitest';
import { JOURNEY_TUNING } from '../src/journeyTuning';
import { STAR_TARGETS } from '../src/starTargets';
import { Game, JOURNEY, journeyById, journeyByLabel, journeyOptions, journeyPace, stageLabelOf, starsFor, worldGate } from '../src';

describe('Journey stages (2.0+)', () => {
  it('has 10 worlds of 5, special stage last (3.24+)', () => {
    expect(JOURNEY).toHaveLength(50);
    expect(JOURNEY.map((s) => s.label).slice(0, 6)).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5', '2-1']);
    for (const s of JOURNEY) expect(!!s.twist).toBe(s.stage === 4);
    expect(journeyByLabel('10-5')?.index).toBe(49);
    expect(journeyById('11-1')).toBeNull();
  });

  it('keeps the 30 old stages under their old keys, exactly as they were, with the new ones between', () => {
    // play order within a world: old 1, new, old 2, new, old 3 (the special)
    expect(JOURNEY.slice(0, 5).map((s) => s.id)).toEqual(['1-1', '1-4', '1-2', '1-5', '1-3']);
    expect(new Set(JOURNEY.map((s) => s.id)).size).toBe(50);
    const old = JOURNEY.filter((s) => !s.added);
    expect(old).toHaveLength(30);
    old.forEach((s, k) => {
      expect(s.level).toBe(k);
      expect(s.id).toBe(`${Math.floor(k / 3) + 1}-${(k % 3) + 1}`);
      expect(s.seed).toBe(JOURNEY_TUNING[k].seed);
      expect(s.par).toBe(JOURNEY_TUNING[k].par);
      expect(s.targets).toEqual(STAR_TARGETS[s.id] ?? [JOURNEY_TUNING[k].two, JOURNEY_TUNING[k].three]);
      expect(s.pace).toEqual(journeyPace(k, s.pace.rows > journeyPace(k, false).rows));
    });
    expect(stageLabelOf('1-3')).toBe('1-5');
    expect(stageLabelOf('1-4')).toBe('1-2');
  });

  it('an added stage sits between its neighbors', () => {
    for (const s of JOURNEY.filter((x) => x.added)) {
      const [a, b] = [JOURNEY[s.index - 1], JOURNEY[s.index + 1]];
      const plainB = journeyPace(b.level, false).rows;
      expect(s.pace.rows).toBeGreaterThanOrEqual(a.pace.rows);
      expect(s.pace.rows).toBeLessThanOrEqual(plainB);
      expect(s.twist).toBeNull();
      expect(s.speed).toBe(a.speed);
      const g = new Game(journeyOptions(s));
      expect(g.jellies).toBe(s.jellies);
    }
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
    const towers = new Game(journeyOptions(journeyByLabel('2-5')!));
    for (let y = 0; y < 18; y++) for (const x of [0, 3, 4, 7]) expect(towers.board.get(x, y)).toBeFalsy();
    const checker = new Game(journeyOptions(journeyByLabel('5-5')!));
    for (let y = 0; y < 18; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) expect(checker.board.get(x, y)).toBeFalsy();
    const solid = new Game(journeyOptions(journeyByLabel('3-5')!));
    expect(solid.nextDrop.a).toBe(solid.nextDrop.b);
    expect(new Game(journeyOptions(journeyByLabel('1-5')!)).rushMeter).toBe(1);
  });

  it('stars: clear for one, targets for two and three', () => {
    const s = { ...JOURNEY[0], targets: [1000, 2000] as const };
    expect(starsFor(s, false, 99999)).toBe(0);
    expect(starsFor(s, true, 999)).toBe(1);
    expect(starsFor(s, true, 1000)).toBe(2);
    expect(starsFor(s, true, 2000)).toBe(3);
  });

  it('uses every hand-set star target, for a stage that exists (3.36)', () => {
    for (const [id, t] of Object.entries(STAR_TARGETS)) expect(journeyById(id)?.targets, id).toEqual(t);
    expect(journeyByLabel('5-3')?.targets).toEqual([6300, 12000]);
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
      expect(worldGate(w)).toBeLessThanOrEqual(w * 5 * 2);
    }
  });
});
