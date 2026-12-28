import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { DUET, JOURNEY, MIRROR, RAINBOW } = await import('@jelly/core');
const { duetShown, duetStars, journeyStars, mirrorStars, nextDuet, stageOpen } = await import('../src/ui/profile');
const { checkChampion, loadChampion } = await import('../src/ui/championStore');
const { bestDiffers, giftsFrom, loadDuet, nextJar, noteTake, takesTotal, useBest } = await import('../src/ui/duetStore');

const take = (score: number, x = 0) => ({ score, drops: 20, gifts: [{ drop: 5, color: 1 as const, x }], film: ['a', 'b'] });
const all = Object.fromEntries([...JOURNEY, ...RAINBOW, ...MIRROR].map((s) => [s.id, { score: 100, stars: 3 }]));
const withDuets = (n: number, stars = 1) => ({ ...all, ...Object.fromEntries(DUET.slice(0, n).map((s) => [s.id, { score: 500, stars }])) });

describe("Duet Hall's saved jars", () => {
  beforeEach(() => store.clear());

  it('goes on to the next jar with the gifts of the ones before', () => {
    const d = noteTake('D-1', 2, [], take(100, 3));
    expect(nextJar(d, 2)).toBe(1);
    expect(giftsFrom(loadDuet('D-1', 2).takes)).toEqual([{ drop: 5, color: 1, x: 3 }]);
    expect(d.best).toHaveLength(0);
  });

  it('keeps the best total through a worse go, and can go back to it', () => {
    const a = take(1000, 1);
    noteTake('D-1', 2, [], a);
    noteTake('D-1', 2, [a], take(500));
    const worse = noteTake('D-1', 2, [], take(200, 6)); // a new Jar A: Jar B has to be played again with its gifts
    expect(worse.takes).toHaveLength(1);
    expect(takesTotal(worse.best)).toBe(1500);
    expect(bestDiffers(worse, 1)).toBe(true);
    const back = useBest('D-1', 2, 1);
    expect(giftsFrom(back.takes)[0].x).toBe(1);
    expect(bestDiffers(back, 1)).toBe(false);
    expect(takesTotal(noteTake('D-1', 2, back.takes, take(400)).best)).toBe(1500);
    expect(takesTotal(noteTake('D-1', 2, back.takes, take(900)).best)).toBe(1900);
  });

  it('starts over on broken data, and never throws', () => {
    store.set('jellyjar.duet.D-2', '{oops');
    expect(loadDuet('D-2', 2)).toEqual({ takes: [], best: [] });
    store.set('jellyjar.duet.D-2', JSON.stringify({ takes: [{ score: 'x' }, take(1)], best: 4 }));
    expect(loadDuet('D-2', 2)).toEqual({ takes: [], best: [] });
  });
});

describe("Duet Hall's place in the Journey", () => {
  beforeEach(() => store.clear());

  it('opens on M10-5, one Duet after the other', () => {
    const { [MIRROR[MIRROR.length - 1].id]: _, ...before } = all;
    expect(duetShown(before)).toBe(false);
    expect(stageOpen(DUET[0].index, before)).toBe(false);
    expect(stageOpen(DUET[0].index, all)).toBe(true);
    expect(stageOpen(DUET[1].index, all)).toBe(false);
    expect(stageOpen(DUET[3].index, withDuets(3))).toBe(true);
    expect(nextDuet(withDuets(3))).toBe(DUET[3].index);
    expect(nextDuet(withDuets(11, 3))).toBe(DUET[10].index);
  });

  it("keeps its stars out of the Journey's and the Manor's", () => {
    const p = withDuets(11, 3);
    expect([journeyStars(p), mirrorStars(p), duetStars(p)]).toEqual([JOURNEY.length * 3, MIRROR.length * 3, 33]);
  });

  it('gives its two titles once each, after the older ones', () => {
    for (let i = 0; i < 6; i++) {
      checkChampion(all, 1);
      store.set('jellyjar.champion', JSON.stringify({ ...loadChampion(), pending: undefined }));
    }
    expect(loadChampion()?.monarchAt).toBe(1);
    expect(loadChampion()?.duoAt).toBeUndefined();
    expect(checkChampion(withDuets(10), 2)).toBeNull();
    expect(checkChampion(withDuets(11), 3)).toBe('duo');
    store.set('jellyjar.champion', JSON.stringify({ ...loadChampion(), pending: undefined }));
    expect(checkChampion(withDuets(11, 3), 4)).toBe('harmony');
    expect(loadChampion()).toMatchObject({ monarchAt: 1, duoAt: 3, harmonyAt: 4 });
  });
});
