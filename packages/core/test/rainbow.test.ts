import { describe, expect, it } from 'vitest';
import {
  ALL_STAGES,
  Board,
  Game,
  JOURNEY,
  RAINBOW,
  RAINBOW_GATES,
  W,
  journeyById,
  journeyOptions,
  rainbowOpen,
  rainbowRevealed,
  type Cell,
  type Color,
  type GameEvent,
} from '../src';

const R = 0 as Color;
const B = 1 as Color;
const jelly = (color: Color): Cell => ({ kind: 'jelly', color, link: null });

function play(g: Game, frames: number, hard = false): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < frames && g.phase !== 'won' && g.phase !== 'lost'; i++) {
    all.push(...g.step({ cmds: hard && g.active ? ['hard'] : [], soft: false }));
  }
  return all;
}

describe('Rainbow Ribbon stages', () => {
  it('has five tuned special stages after the Journey, keyed R-1..R-5', () => {
    expect(RAINBOW.map((s) => s.id)).toEqual(['R-1', 'R-2', 'R-3', 'R-4', 'R-5']);
    expect(RAINBOW.map((s) => s.index)).toEqual([50, 51, 52, 53, 54]);
    for (const s of RAINBOW) {
      expect(s.rainbow).toBe(true);
      expect(s.twist).not.toBeNull();
      expect(s.speed).toBe('hi');
      expect(s.par).toBeGreaterThan(0);
      expect(s.targets[1]).toBeGreaterThan(s.targets[0]);
      expect(ALL_STAGES[s.index]).toBe(s);
      expect(journeyById(s.id)).toBe(s);
    }
    expect(JOURNEY).toHaveLength(50);
    expect(JOURNEY.some((s) => s.rainbow)).toBe(false);
  });

  it('is hidden until 10-5 is cleared, then opens stage by stage on Journey stars', () => {
    const none = () => false;
    expect(rainbowRevealed(none)).toBe(false);
    expect(rainbowOpen(0, 150, none)).toBe(false);
    const done = new Set([JOURNEY[49].id]);
    const cleared = (id: string) => done.has(id);
    expect(rainbowOpen(0, 50, cleared)).toBe(true);
    expect(rainbowOpen(1, 150, cleared)).toBe(false); // R-1 not cleared yet
    done.add('R-1');
    expect(rainbowOpen(1, RAINBOW_GATES[1] - 1, cleared)).toBe(false);
    expect(rainbowOpen(1, RAINBOW_GATES[1], cleared)).toBe(true);
    for (const id of ['R-2', 'R-3', 'R-4']) done.add(id);
    expect(rainbowOpen(4, 149, cleared)).toBe(false);
    expect(rainbowOpen(4, 150, cleared)).toBe(true);
  });

  it('lays R-1 out in stripes: no two Jellies of a flavor side by side or stacked', () => {
    const g = new Game(journeyOptions(RAINBOW[0]));
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < W; x++) {
        const c = g.board.get(x, y);
        if (c?.kind !== 'jelly') continue;
        expect(c.color).toBe((x + y) % 3);
      }
    }
    expect(g.jellies).toBe(60);
  });

  it('gives R-3 a Drop Budget of its par, R-4 a shift every 8 Drops, R-5 three jars and a full Rush', () => {
    const r3 = new Game(journeyOptions(RAINBOW[2]));
    expect(r3.dropLimit).toBe(RAINBOW[2].par);
    expect(r3.dropsLeft).toBe(RAINBOW[2].par);
    const r4 = new Game(journeyOptions(RAINBOW[3]));
    expect(r4.chameleonIn).toBe(8);
    const r5 = new Game(journeyOptions(RAINBOW[4]));
    expect(r5.relayOf).toBe(3);
    expect(r5.relayJars).toHaveLength(2);
    expect(r5.rushReady).toBe(true);
  });
});

describe('Drop Budget', () => {
  it('ends the stage once the Drops run out, with Jellies left', () => {
    const board = new Board();
    board.set(7, 0, jelly(B));
    const g = new Game({ level: 0, speed: 'low', seed: 1, board, scripted: [{ a: R, b: R }, { a: R, b: R }, { a: R, b: R }], dropLimit: 2 });
    const ev = play(g, 2000, true);
    expect(g.drops).toBe(2);
    expect(g.phase).toBe('lost');
    expect(g.outOfDrops).toBe(true);
    expect(ev.find((e) => e.type === 'lost')).toEqual({ type: 'lost', outOfDrops: true });
  });
});

describe('Chameleon Jellies', () => {
  it('moves every Jelly to the next flavor after each N Drops, once', () => {
    const board = new Board();
    board.set(7, 0, jelly(B));
    board.set(0, 0, jelly(R));
    const g = new Game({ level: 0, speed: 'low', seed: 1, board, scripted: [{ a: R, b: B }, { a: B, b: R }], chameleon: 1 });
    let ev: GameEvent[] = [];
    for (let i = 0; i < 2000 && g.drops < 1; i++) ev.push(...g.step({ cmds: g.active ? ['hard'] : [], soft: false }));
    for (let i = 0; i < 2000 && !g.active; i++) ev.push(...g.step());
    expect(ev.filter((e) => e.type === 'chameleon')).toHaveLength(1);
    expect(g.board.get(7, 0)?.color).toBe(2);
    expect(g.board.get(0, 0)?.color).toBe(1);
    // the Drop's halves keep their flavors
    expect(g.board.get(3, 0)?.color).toBe(R);
  });
});

describe('Ribbon Relay', () => {
  it('drops the next jar in when one is cleared, and only wins after the last', () => {
    const board = new Board();
    for (let x = 0; x < 3; x++) board.set(x, 0, jelly(R));
    const next = new Board();
    next.set(7, 0, jelly(B));
    const g = new Game({ level: 0, speed: 'low', seed: 1, board, scripted: [{ a: R, b: B }, { a: R, b: R }], relay: [next.cells.slice()], rush: true, relayRush: true, par: 30 });
    const ev: GameEvent[] = [];
    for (let i = 0; i < 2000 && g.relayJar === 1; i++) ev.push(...g.step({ cmds: g.active ? ['hard'] : [], soft: false }));
    expect(ev.some((e) => e.type === 'relayJar' && e.jar === 2 && e.of === 2)).toBe(true);
    expect(ev.some((e) => e.type === 'won' || e.type === 'levelBonus')).toBe(false);
    expect(g.jellies).toBe(1);
    expect(g.startJellies).toBe(1);
    expect(g.rushReady).toBe(true);
    // the old jar is gone: only the new jar's Jelly is in it
    expect(g.board.cells.filter(Boolean)).toHaveLength(1);
  });

  it('survives a snapshot mid-relay', () => {
    const g = new Game(journeyOptions(RAINBOW[4]));
    for (let i = 0; i < 300; i++) g.step();
    const back = Game.restore(g.snapshot())!;
    expect(back.relayJars).toHaveLength(2);
    expect(back.relayOf).toBe(3);
    expect(back.relayRush).toBe(true);
  });
});
