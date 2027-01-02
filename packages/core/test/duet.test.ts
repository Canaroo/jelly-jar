import { describe, expect, it } from 'vitest';
import { ALL_STAGES, Board, DUET, DUET_FIRST, GIFT_MAX_Y, Game, H, JOURNEY, MIRROR, RAINBOW, duetOptions, duetRevealed, starsFor, type Color, type GameEvent, type Gift } from '../src';
import { playLevel } from '../src/bot';

/** A quiet jar: one Jelly far from everything, so nothing pops unless a test wants it to. */
const quiet = (gifts: Gift[], fill?: (b: Board) => void) => {
  const b = new Board();
  b.set(0, 0, { kind: 'jelly', color: 0 as Color, link: null });
  fill?.(b);
  return new Game({ level: 5, speed: 'low', seed: 3, board: b, gifts } as ConstructorParameters<typeof Game>[0]);
};
/** Drops straight down until `drops` have locked (or the end), with every event and the Drop count it came at. */
function run(g: Game, drops: number) {
  const seen: { at: number; e: GameEvent }[] = [];
  for (let i = 0; i < 60 * 240 && g.drops < drops && g.phase !== 'won' && g.phase !== 'lost'; i++) for (const e of g.step({ cmds: [], soft: true } as never)) seen.push({ at: g.drops, e });
  return seen;
}

describe('Duet Hall (4.3+)', () => {
  it('adds eleven stages after everything else, moving none', () => {
    expect(DUET).toHaveLength(11);
    expect(DUET_FIRST).toBe(JOURNEY.length + RAINBOW.length + MIRROR.length);
    ALL_STAGES.forEach((s, i) => expect(s.index).toBe(i));
    expect(new Set(ALL_STAGES.map((s) => s.id)).size).toBe(ALL_STAGES.length);
    expect(DUET.map((s) => s.duet!.jars.length)).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3]);
    for (const s of DUET) expect(s.targets[1]).toBeGreaterThan(s.targets[0]);
    expect(starsFor(DUET[0], true, DUET[0].targets[1])).toBe(3);
  });

  it('stays hidden until M10-5 is cleared', () => {
    const last = MIRROR[MIRROR.length - 1];
    expect(last.label).toBe('M10-5');
    expect(duetRevealed((id) => id !== last.id)).toBe(false);
    expect(duetRevealed((id) => id === last.id)).toBe(true);
  });

  it('lands each gift in its column just before its own Drop, in its color', () => {
    const g = quiet([{ drop: 4, color: 2, x: 7 }, { drop: 3, color: 1, x: 0 }]);
    const ins = run(g, 5).filter((s) => s.e.type === 'giftIn');
    expect(ins.map((s) => s.at)).toEqual([2, 3]); // Drops locked so far: Drop 3 and Drop 4 come next
    expect(ins.map((s) => (s.e as Extract<GameEvent, { type: 'giftIn' }>).cells[0].x)).toEqual([0, 7]);
    expect(g.giftsGot).toBe(2);
    expect(g.board.get(7, 0)).toMatchObject({ kind: 'half', color: 2, gift: true });
  });

  it('never blocks the jar: a gift for a full column is lost', () => {
    const g = quiet([{ drop: 2, color: 1, x: 6 }], (b) => {
      for (let y = 0; y <= GIFT_MAX_Y; y++) b.set(6, y, { kind: 'jelly', color: ((y >> 1) % 3) as Color, link: null });
    });
    const ins = run(g, 2).filter((s) => s.e.type === 'giftIn').map((s) => s.e as Extract<GameEvent, { type: 'giftIn' }>);
    expect(ins[0].cells).toHaveLength(0);
    expect(ins[0].missed).toHaveLength(1);
    expect(g.giftsGot).toBe(0);
    expect(g.phase).not.toBe('lost');
    for (let x = 0; x < 8; x++) expect(g.board.get(x, H - 1)).toBeFalsy();
  });

  it('makes one gift for each Drop that chains, and none without one', () => {
    const st = DUET[2];
    const g = new Game(duetOptions(st, 0));
    const chains = new Set<number>(); // by Drop: a Toon Blob that arrives mid-chain settles the jar twice
    const step = g.step.bind(g);
    g.step = ((...a: Parameters<typeof step>) => {
      const ev = step(...a);
      if (ev.some((e) => e.type === 'settled' || e.type === 'won') && g.chain >= 2) chains.add(g.drops);
      return ev;
    }) as typeof g.step;
    playLevel(g, { think: 45 });
    expect(g.giftsMade.length).toBe(chains.size);
    expect(g.giftsMade.length).toBeGreaterThan(0);
    for (const m of g.giftsMade) expect(m.x >= 0 && m.x < 8 && m.drop >= 1 && m.drop <= g.drops).toBe(true);
  }, 20000); // the bot plays a whole stage: near the usual 5 s on a busy machine

  it('plays the same with the same gifts, and picks up a frozen game with gifts still coming', () => {
    const gifts: Gift[] = [{ drop: 3, color: 0, x: 2 }, { drop: 9, color: 1, x: 5 }];
    const a = new Game(duetOptions(DUET[8], 1, gifts));
    const b = new Game(duetOptions(DUET[8], 1, gifts));
    run(a, 6);
    run(b, 6);
    expect(a.snapshot()).toEqual(b.snapshot());
    expect(a.gifts).toHaveLength(1);
    const c = Game.restore(JSON.parse(JSON.stringify(a.snapshot())))!;
    run(a, 12);
    run(c, 12);
    expect(c.giftsGot).toBe(a.giftsGot);
    expect(c.score).toBe(a.score);
  });

  it('leaves every other stage without gifts', () => {
    const g = new Game({ level: 3, speed: 'med', seed: 9 });
    expect(g.gifts).toEqual([]);
  });

  it("mirrors Opposites Attract's first jar in its second", () => {
    const cells = (jar: number) => new Game(duetOptions(DUET[8], jar)).board.cells.filter((c) => c?.kind === 'jelly').length;
    expect(cells(1)).toBe(cells(0));
  });
});
