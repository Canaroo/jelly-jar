import { beforeEach, describe, expect, it } from 'vitest';

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const { JOURNEY, KITCHEN, KITCHEN_FIRST, worldGate } = await import('@jelly/core');
const { journeyStars, kitchenStars, kitchenWorldOpen, nextKitchen, nextStage, stageOpen } = await import('../src/ui/profile');
const { checkChampion, championKind, kitchenKind, loadChampion } = await import('../src/ui/championStore');
const { kitchenMapSvg } = await import('../src/ui/kitchenMap');
const { mapSvg } = await import('../src/ui/journeyMap');

const cooked = (n: number, stars = 1) => Object.fromEntries(KITCHEN.slice(0, n).map((s) => [s.id, { score: 100, stars }]));
const journey = Object.fromEntries(JOURNEY.map((s) => [s.id, { score: 100, stars: 1 }]));

describe('the Candy Kitchen Journey beside the Journey', () => {
  beforeEach(() => store.clear());

  it('is open from the start, one stage after another', () => {
    expect(stageOpen(KITCHEN_FIRST, {})).toBe(true);
    expect(stageOpen(KITCHEN_FIRST + 1, {})).toBe(false);
    expect(stageOpen(KITCHEN_FIRST + 1, cooked(1))).toBe(true);
    expect(nextKitchen({})).toBe(KITCHEN_FIRST);
    expect(nextKitchen(cooked(3))).toBe(KITCHEN_FIRST + 3);
  });

  it('opens its worlds on its own stars, and leaves the Journey alone', () => {
    const p = { ...journey, ...cooked(5) }; // 50 Journey stars don't help
    expect(kitchenStars(p)).toBe(5);
    expect(journeyStars(p)).toBe(50);
    expect(kitchenWorldOpen(1, p)).toBe(false);
    expect(kitchenWorldOpen(1, cooked(5, 2))).toBe(10 >= worldGate(1));
    expect(kitchenWorldOpen(1, cooked(4, 3))).toBe(false); // its last stage still has to be cleared
    expect(nextStage(cooked(50, 3))).toBe(0);
    expect(journeyStars(cooked(50, 3))).toBe(0);
  });

  it('has its own badge, with or without the Journey finished, and the Journey badge stays its own', () => {
    expect(checkChampion(cooked(49), 5)).toBeNull();
    expect(loadChampion()).toBeNull();
    expect(checkChampion(cooked(50), 5)).toBe('chef');
    expect(championKind()).toBeNull();
    expect(kitchenKind()).toBe('chef');
    // then the Journey is finished
    expect(checkChampion({ ...journey, ...cooked(50) }, 6)).toBe('champ');
    expect(championKind()).toBe('champ');
    expect(kitchenKind()).toBe('chef');
    expect(loadChampion()).toMatchObject({ at: 6, chefAt: 5 });
    expect(checkChampion({ ...journey, ...cooked(50, 3) }, 7)).toBe('maestro');
    expect(kitchenKind()).toBe('maestro');
    expect(championKind()).toBe('champ');
  });

  it('draws all its jars, and the Journey map still draws only its own', () => {
    const m = kitchenMapSvg(cooked(3));
    expect(m.svg.match(/class="jjar"/g)).toHaveLength(50);
    expect(m.current).toBe(KITCHEN_FIRST + 3);
    expect(m.svg).not.toMatch(/NaN|undefined/);
    expect(mapSvg(cooked(3)).svg.match(/class="jjar"/g)).toHaveLength(50);
  });
});
