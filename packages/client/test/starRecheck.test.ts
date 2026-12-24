import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { JOURNEY } = await import('@jelly/core');
const { loadJourney } = await import('../src/ui/profile');

const s53 = JOURNEY.find((s) => s.label === '5-3')!;
const save = (p: object) => store.set('jellyjar.journey', JSON.stringify(p));

describe('saved stars re-checked against the targets (3.36)', () => {
  beforeEach(() => store.clear());

  it('5-3 is now 6,300 / 12,000', () => {
    expect(s53.targets).toEqual([6300, 12000]);
  });

  it('a saved best that beats a lowered target earns its stars, and they are saved', () => {
    save({ [s53.id]: { score: 13000, stars: 2 } });
    expect(loadJourney()[s53.id]).toEqual({ score: 13000, stars: 3 });
    expect(JSON.parse(store.get('jellyjar.journey')!)[s53.id].stars).toBe(3);
  });

  it('never takes stars away, and leaves stages it does not know alone', () => {
    save({ [s53.id]: { score: 100, stars: 3 }, 'zz-9': { score: 5, stars: 1 } });
    const p = loadJourney();
    expect(p[s53.id].stars).toBe(3);
    expect(p['zz-9']).toEqual({ score: 5, stars: 1 });
  });

  it('between the targets: two stars', () => {
    save({ [s53.id]: { score: 7000, stars: 1 } });
    expect(loadJourney()[s53.id].stars).toBe(2);
  });
});
