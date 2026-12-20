import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { JOURNEY } = await import('@jelly/core');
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
