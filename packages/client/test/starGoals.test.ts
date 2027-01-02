import { describe, expect, it } from 'vitest';
import { bestLine, starGoals } from '../src/ui/starGoals';

const T = [6300, 12000] as const;

describe('star goals before a stage (4.2)', () => {
  it('says what each star takes, and lights the ones you have', () => {
    expect(starGoals(T, 0).map((g) => [g.stars, g.text, g.got])).toEqual([[1, 'Clear it', false], [2, '6,300', false], [3, '12,000', false]]);
    expect(starGoals(T, 2).map((g) => g.got)).toEqual([true, true, false]);
  });

  it('says how far the next star is', () => {
    expect(bestLine(T, undefined)).toBe('');
    expect(bestLine(T, { score: 5000, stars: 1 })).toBe('Your best: 5,000. 1,300 more for ★★');
    expect(bestLine(T, { score: 7814, stars: 2 })).toBe('Your best: 7,814. 4,186 more for ★★★');
    expect(bestLine(T, { score: 13466, stars: 3 })).toBe('Your best: 13,466. All 3 stars!');
  });

  it('says the Drops ★★★ takes in the Candy Kitchen', () => {
    expect(starGoals(T, 0, 26).map((g) => g.text)).toEqual(['Clear it', '6,300', '12,000 in 26 Drops']);
    expect(bestLine(T, { score: 12500, stars: 2 }, 26)).toBe('Your best: 12,500. Now do it in 26 Drops for ★★★');
    expect(bestLine(T, { score: 7000, stars: 2 }, 26)).toBe('Your best: 7,000. ★★★ takes 12,000 in 26 Drops');
  });
});
