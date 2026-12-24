import { describe, expect, it } from 'vitest';
import { ALL_STAGES, Board, Game, JOURNEY, MIRROR, MIRROR_FIRST, RAINBOW, W, journeyById, journeyByLabel, journeyOptions, mirrorBoard, mirrorRevealed, type Color } from '../src';

const jellyAt = (b: Board, x: number, y: number) => b.get(x, y)?.kind === 'jelly';

describe('Mirror Manor', () => {
  it('is the whole Journey again, keyed M + the Journey key, after Rainbow Ribbon', () => {
    expect(MIRROR).toHaveLength(JOURNEY.length);
    expect(MIRROR_FIRST).toBe(JOURNEY.length + RAINBOW.length);
    MIRROR.forEach((s, k) => {
      const o = JOURNEY[k];
      expect(s.index).toBe(MIRROR_FIRST + k);
      expect(ALL_STAGES[s.index]).toBe(s);
      expect(s.id).toBe(`M${o.id}`);
      expect(s.label).toBe(`M${o.label}`);
      expect(journeyById(s.id)).toBe(s);
      expect(journeyByLabel(s.label)).toBe(s);
      expect(s.mirrorOf).toBe(k);
      expect(s.world).toBe(o.world);
      expect(s.twist?.kind).toBe(o.twist?.kind);
      expect(s.seed).not.toBe(o.seed); // new Drops
      expect(s.par).toBeGreaterThan(0);
      expect(s.targets[1]).toBeGreaterThan(s.targets[0]);
    });
  });

  it('is never Slow, and climbs from 4-1\u2019s pace to 10-5\u2019s and no faster', () => {
    expect(MIRROR.some((s) => s.speed === 'low')).toBe(false);
    expect(MIRROR[0].pace.rows).toBeCloseTo(JOURNEY.find((s) => s.label === '4-1')!.pace.rows, 1);
    const top = JOURNEY[JOURNEY.length - 1].pace.rows;
    expect(MIRROR[MIRROR.length - 1].pace.rows).toBe(top);
    expect(Math.max(...MIRROR.map((s) => s.pace.rows))).toBeLessThanOrEqual(top);
    for (let k = 1; k < MIRROR.length; k++) if (!MIRROR[k].twist && !MIRROR[k - 1].twist) expect(MIRROR[k].pace.rows).toBeGreaterThanOrEqual(MIRROR[k - 1].pace.rows);
  });

  it('keys its speeds the way the scoreboard rules expect: M1-M7 Medium (M6-3 Fast), M8-M10 Fast', () => {
    for (const s of MIRROR) expect(s.speed).toBe(s.world >= 7 || s.id === 'M6-3' ? 'hi' : 'med');
  });

  it('flips a jar left to right and upside down, and swaps red and blue', () => {
    const b = new Board();
    b.set(0, 0, { kind: 'jelly', color: 0 as Color, link: null });
    b.set(2, 3, { kind: 'jelly', color: 2 as Color, link: null });
    const m = mirrorBoard(b);
    expect(m.get(W - 1, 3)).toEqual({ kind: 'jelly', color: 1, link: null });
    expect(m.get(W - 3, 0)).toEqual({ kind: 'jelly', color: 2, link: null });
    expect(m.countJellies()).toBe(2);
  });

  it('plays every Journey jar in the mirror: same Jellies, other places, other Drops', () => {
    MIRROR.forEach((s, k) => {
      const a = new Game(journeyOptions(JOURNEY[k]));
      const g = new Game(journeyOptions(s));
      expect(g.jellies).toBe(a.jellies);
      // jelly (x, y) in the Journey jar is at (7 - x, top - y) in the mirror
      let top = 0;
      a.board.cells.forEach((c, i) => c && (top = Math.max(top, Math.floor(i / W))));
      for (let y = 0; y <= top; y++) for (let x = 0; x < W; x++) expect(jellyAt(g.board, W - 1 - x, top - y)).toBe(jellyAt(a.board, x, y));
    });
  });

  it('turns the Sweetheart upside down: the point at the top', () => {
    const heart = MIRROR.find((s) => s.twist?.kind === 'heart')!;
    const g = new Game(journeyOptions(heart));
    let top = 0;
    g.board.cells.forEach((c, i) => c && (top = Math.max(top, Math.floor(i / W))));
    const row = (y: number) => Array.from({ length: W }, (_, x) => jellyAt(g.board, x, y)).filter(Boolean).length;
    expect(row(top)).toBeLessThanOrEqual(2);
    expect(row(top - 4)).toBeGreaterThan(row(top));
  });

  it('is hidden until R-5 is cleared', () => {
    expect(mirrorRevealed(() => false)).toBe(false);
    expect(mirrorRevealed((id) => id === 'R-4')).toBe(false);
    expect(mirrorRevealed((id) => id === 'R-5')).toBe(true);
  });
});
