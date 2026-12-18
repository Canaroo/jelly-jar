import { describe, expect, it } from 'vitest';
import { DUCK, DUCK_DEEP, MAX_VOICES, pent, popNotes } from '../src/audio/audio';

const inPenta = (m: number) => [0, 2, 4, 7, 9].includes(((m % 12) + 12) % 12);

describe('keyed pops (3.10)', () => {
  it('walks the major pentatonic', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(pent)).toEqual([0, 2, 4, 7, 9, 12, 14]);
  });

  it('every bubble is in key (the old ones were random pitches)', () => {
    for (let chain = 1; chain <= 10; chain++) for (const m of popNotes(chain, 6)) expect(inPenta(m)).toBe(true);
  });

  it('runs upward within a pop, and starts a step higher each chain', () => {
    const one = popNotes(1, 4);
    expect(one[0]).toBe(60);
    for (let i = 1; i < one.length; i++) expect(one[i]).toBeGreaterThan(one[i - 1]);
    for (let chain = 1; chain < 8; chain++) expect(popNotes(chain + 1, 1)[0]).toBeGreaterThan(popNotes(chain, 1)[0]);
  });

  it('a pop sits an octave under its chain step of the clear arpeggio (72, 74, 76, 79, 81, ...)', () => {
    expect([1, 2, 3, 4, 5].map((c) => popNotes(c, 1)[0] + 12)).toEqual([72, 74, 76, 79, 81]);
  });
});

describe('mix settings (3.10)', () => {
  it('ducks the music 3 dB, and 6 dB on bigger chains', () => {
    expect(20 * Math.log10(DUCK)).toBeCloseTo(-3, 1);
    expect(20 * Math.log10(DUCK_DEEP)).toBeCloseTo(-6, 1);
    expect(MAX_VOICES).toBe(6);
  });
});
