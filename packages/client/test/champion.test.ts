import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { JOURNEY, RAINBOW } = await import('@jelly/core');
const { journeyStars, rainbowStars } = await import('../src/ui/profile');
const { checkChampion, championKind, journeyFinished, journeyPerfect, loadChampion, pendingChampion } = await import('../src/ui/championStore');

const progress = (upTo: number, stars: (i: number) => number = () => 1) =>
  Object.fromEntries(JOURNEY.slice(0, upTo).map((s, i) => [s.id, { score: 1000, stars: stars(i) }]));

describe('Journey Champion', () => {
  beforeEach(() => store.clear());

  it('is earned by clearing the last stage there is, whatever the stage count', () => {
    expect(journeyFinished(progress(JOURNEY.length - 1))).toBe(false);
    expect(journeyFinished(progress(JOURNEY.length))).toBe(true);
    expect(checkChampion(progress(JOURNEY.length - 1))).toBeNull();
    expect(loadChampion()).toBeNull();
    expect(checkChampion(progress(JOURNEY.length), 5)).toBe('champ');
    expect(loadChampion()).toMatchObject({ at: 5, stars: JOURNEY.length, score: JOURNEY.length * 1000, pending: 'champ' });
    expect(championKind()).toBe('champ');
  });

  it('keeps the party pending until shown, and the title once earned', () => {
    checkChampion(progress(JOURNEY.length));
    expect(pendingChampion()).toBe('champ');
    store.set('jellyjar.champion', JSON.stringify({ ...loadChampion(), pending: undefined }));
    expect(checkChampion(progress(JOURNEY.length))).toBeNull();
    // the Journey grows (more stages): the badge stays
    expect(checkChampion(progress(3))).toBeNull();
    expect(championKind()).toBe('champ');
  });

  it('upgrades to gold once every stage has 3 stars, with its own party', () => {
    checkChampion(progress(JOURNEY.length), 1);
    store.set('jellyjar.champion', JSON.stringify({ ...loadChampion(), pending: undefined }));
    const all3 = progress(JOURNEY.length, () => 3);
    expect(journeyPerfect(all3)).toBe(true);
    expect(checkChampion(all3, 9)).toBe('gold');
    expect(loadChampion()).toMatchObject({ at: 1, goldAt: 9, stars: JOURNEY.length * 3 });
    expect(championKind()).toBe('gold');
  });

  it('goes straight to gold when the first finish is already perfect', () => {
    expect(checkChampion(progress(JOURNEY.length, () => 3))).toBe('gold');
  });
});

describe('Rainbow Ribbon titles (3.33+)', () => {
  beforeEach(() => store.clear());
  const perfect = () => progress(JOURNEY.length, () => 3);
  const withRainbow = (n: number, stars: number) => ({ ...perfect(), ...Object.fromEntries(RAINBOW.slice(0, n).map((s) => [s.id, { score: 500, stars }])) });

  it('keeps Rainbow stars out of the Journey count', () => {
    const p = withRainbow(5, 3);
    expect(journeyStars(p)).toBe(JOURNEY.length * 3);
    expect(rainbowStars(p)).toBe(15);
  });

  it('earns Rainbow Legend for clearing R-5, then Prismatic for all 15 stars', () => {
    expect(checkChampion(perfect(), 1)).toBe('gold');
    expect(checkChampion(withRainbow(4, 3), 2)).toBe('gold'); // still pending from before
    store.set('jellyjar.champion', JSON.stringify({ ...loadChampion(), pending: undefined }));
    expect(checkChampion(withRainbow(4, 3), 2)).toBeNull();
    expect(checkChampion(withRainbow(5, 2), 3)).toBe('legend');
    expect(championKind()).toBe('legend');
    expect(loadChampion()).toMatchObject({ legendAt: 3 });
    expect(checkChampion(withRainbow(5, 3), 4)).toBe('prism');
    expect(championKind()).toBe('prism');
  });
});
