import { beforeEach, describe, expect, it } from "vitest";
import { barOf, loadPeak, peakLine, peakOf, savePeak } from "../src/ui/peak";

const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};

const n = (v: number) => v.toLocaleString("en-US");

describe("stage Peak", () => {
  it("is world #1, or you when your best is higher", () => {
    expect(peakOf([{ name: "Maya", score: 1860 }], 1240)).toEqual({
      score: 1860,
      name: "Maya",
      mine: false,
    });
    expect(peakOf([{ name: "Maya", score: 1860 }], 2000)).toMatchObject({
      score: 2000,
      mine: true,
    });
    expect(peakOf([{ name: "John", score: 1860, mine: true }], 1500)).toEqual({
      score: 1860,
      name: "John",
      mine: true,
    });
    expect(peakOf([], 300)).toMatchObject({ score: 300, mine: true });
    expect(peakOf([], 0)).toBeNull();
  });

  it("bar runs to ★★★ without a higher Peak, and past it with one", () => {
    expect(barOf(425, 850, null)).toEqual({ fill: 50, star: null });
    expect(barOf(900, 850, 600)).toEqual({ fill: 100, star: null });
    expect(barOf(1240, 850, 1860)).toEqual({ fill: 66.7, star: 45.7 });
    expect(barOf(0, 850, 1700)).toEqual({ fill: 0, star: 50 });
  });

  it("says how far the Peak is", () => {
    expect(
      peakLine(1240, { score: 1860, name: "Maya", mine: false }, n),
    ).toContain("<b>620</b> more to reach the world Peak");
    expect(
      peakLine(1860, { score: 1860, name: "Maya", mine: false }, n),
    ).toContain("you hold the world Peak");
    expect(peakLine(1240, null, n)).toBe("Your best: 1,240. All 3 stars!");
  });

  describe("saved", () => {
    beforeEach(() => store.clear());
    it("keeps the last Peak seen per stage", () => {
      expect(loadPeak("2-1")).toBeNull();
      savePeak("2-1", { score: 1860, name: "Maya", mine: false });
      expect(loadPeak("2-1")).toEqual({
        score: 1860,
        name: "Maya",
        mine: false,
      });
      localStorage.setItem("jellyjar.peak", "not json");
      expect(loadPeak("2-1")).toBeNull();
    });
  });
});
