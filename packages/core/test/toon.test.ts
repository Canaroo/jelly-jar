import { describe, expect, it } from 'vitest';
import {
  Board,
  Game,
  Rng,
  SPAWN_X,
  SLICK_MAX,
  COPY_MAX,
  RUSH_FRAMES,
  TICK_HOVER_DROPS,
  TICK_HOVER_FRAMES,
  TICK_RUSH_FRAMES,
  copyCatRepaint,
  unlinkAll,
  squishLandings,
  findMatches,
  findToon,
  pickToonColumn,
  toonBag,
  toonPower,
  toonTrigger,
  toonPreview,
  type Color,
  type GameEvent,
  type ToonKind,
  TOON_AFTER_FRAMES,
  TOON_FIRE_FRAMES,
  TOON_QUICK_FIRE_FRAMES,
} from '../src';

const R = 0 as Color;
const B = 1 as Color;

const toonAt = (b: Board, x: number, y: number, kind: ToonKind = 'boom') => b.set(x, y, { kind: 'half', color: 0, link: null, toon: kind });
const has = (cells: { x: number; y: number }[], x: number, y: number) => cells.some((p) => p.x === x && p.y === y);

function untilFalling(g: Game, max = 3000): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < max; i++) {
    all.push(...g.step());
    if (g.phase !== 'settling' && g.phase !== 'clearing') break;
  }
  return all;
}

/** Hard-drop the current Drop, wait out its grace, then settle until the next Drop falls. */
function dropAndSettle(g: Game): GameEvent[] {
  const all: GameEvent[] = [...g.step({ cmds: ['hard'], soft: false })];
  for (let i = 0; i < 300 && g.phase === 'falling'; i++) all.push(...g.step());
  return [...all, ...untilFalling(g)];
}

describe('toon helpers', () => {
  it('a toon never joins a match, even between same colors', () => {
    const b = Board.fromRows(['RR.RR...']);
    toonAt(b, 2, 0);
    expect(findMatches(b).lines).toHaveLength(0);
  });

  it('a straight run of 3 touching any side triggers', () => {
    const b = Board.fromRows(['.RRR....']);
    toonAt(b, 0, 0);
    expect(toonTrigger(b, 0, 0, 3)).toMatchObject({ color: R, cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }] });
  });

  it('the blob is a wildcard: 2 of a color in a line with it make the 3rd', () => {
    const two = Board.fromRows(['.RR.....']);
    toonAt(two, 0, 0);
    expect(toonTrigger(two, 0, 0, 3)).toMatchObject({ color: R, cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }] });
    // two stacked on top of it
    const top = Board.fromRows(['B.......', 'B.......', '........', 'Y.......']);
    toonAt(top, 0, 1);
    expect(toonTrigger(top, 0, 1, 3)).toMatchObject({ color: B, cells: [{ x: 0, y: 2 }, { x: 0, y: 3 }] });
    // one above and one below: it fills the gap
    const split = Board.fromRows(['Y.......', '........', 'Y.......']);
    toonAt(split, 0, 1);
    expect(toonTrigger(split, 0, 1, 3)?.cells).toEqual([{ x: 0, y: 0 }, { x: 0, y: 2 }]);
    // one on each side but different colors: no line
    const mixed = Board.fromRows(['.R......', 'B.......', '.Y......']);
    toonAt(mixed, 1, 1);
    expect(toonTrigger(mixed, 1, 1, 3)).toBeNull();
    // a single neighbor is not enough
    const one = Board.fromRows(['.R......']);
    toonAt(one, 0, 0);
    expect(toonTrigger(one, 0, 0, 3)).toBeNull();
  });

  it('your screenshot: 2 Blues above and 2 below it set it off as one line of 4', () => {
    const b = Board.fromRows(['B.......', 'B.......', '........', 'B.......', 'B.......', 'Y.......']);
    toonAt(b, 0, 3);
    expect(toonTrigger(b, 0, 3, 3)?.cells).toHaveLength(4);
  });

  it('counts a run passing beside the blob (a vertical run touching its side)', () => {
    const b = Board.fromRows(['.B......', '.B......', '.B......']);
    toonAt(b, 0, 1);
    expect(toonTrigger(b, 0, 1, 3)?.cells).toHaveLength(3);
  });

  it('Boom-Boom hits a diamond 2 steps out; Zap-Zany its whole row and column', () => {
    const b = Board.fromRows(['BBBBBBBB', 'BBBBBBBB', 'BBBBBBBB']);
    toonAt(b, 3, 1, 'boom');
    const boom = toonPower(b, 'boom', 3, 1, R);
    expect(boom).toHaveLength(10); // the 3×3 (8) plus 2 along the row; the board is only 3 rows tall
    expect(has(boom, 2, 0) && has(boom, 4, 2) && has(boom, 1, 1) && has(boom, 5, 1)).toBe(true);
    expect(has(boom, 0, 1) || has(boom, 1, 0)).toBe(false); // 3 steps out / off the diamond
    const zap = toonPower(b, 'zap', 3, 1, R);
    expect(zap).toHaveLength(7 + 2); // the rest of its row, the rest of its column
    expect(has(zap, 0, 1) && has(zap, 7, 1) && has(zap, 3, 0) && has(zap, 3, 2)).toBe(true);
    expect(has(zap, 2, 0)).toBe(false); // not the diagonals
  });

  it('Ka-Poof takes at most 6 Jellies of the trigger color, lowest first', () => {
    const b = Board.fromRows(['R.R.R...', 'R.R.R...', 'R.r.R..B']);
    toonAt(b, 7, 5, 'slick');
    const hit = toonPower(b, 'slick', 7, 5, R);
    expect(hit).toHaveLength(SLICK_MAX);
    expect(hit.every((p) => b.get(p.x, p.y)?.kind === 'jelly' && b.get(p.x, p.y)?.color === R)).toBe(true);
    expect(hit.filter((p) => p.y === 0)).toHaveLength(2); // both bottom-row Red Jellies (the r is a half)
  });

  it('lands in a random low column, never a spawn column or one much taller than the lowest', () => {
    // column 7 is 5 tall, the rest 1-2: 7 is out (more than 3 above the lowest), spawn columns always out
    const b = Board.fromRows(['.......B', '.......B', '.......B', 'B.BB.BBB', 'BBBBBBBB']);
    const seen = new Set<number | null>();
    for (let s = 0; s < 60; s++) seen.add(pickToonColumn(b, new Rng(s)));
    expect([...seen].sort()).toEqual([0, 1, 2, 5, 6]);
    const flat = new Board();
    for (let s = 0; s < 50; s++) expect([SPAWN_X, SPAWN_X + 1]).not.toContain(pickToonColumn(flat, new Rng(s)));
  });

  it('the bag holds all six and never repeats across a refill', () => {
    for (let s = 0; s < 30; s++) {
      const bag = toonBag(new Rng(s), 'zap');
      expect([...bag].sort()).toEqual(['boom', 'copy', 'slick', 'squish', 'tick', 'zap']);
      expect(bag[0]).not.toBe('zap');
    }
  });
});

/**
 * Hard-drop R R onto the two Yellow Jellies: the row of four Reds pops, then the three blue halves drop
 * onto the Blue Jelly below them: a second clear, a chain of 2.
 */
const CHAIN_ROWS = ['......b.', '......b.', '......b.', '.....RR.', '...YYBBY'];

function chainGame(level: number, toon: ToonKind | ToonKind[] | null = 'boom') {
  const g = new Game({ level, speed: 'low', seed: 7, board: Board.fromRows(CHAIN_ROWS), scripted: [{ a: R, b: R }, { a: B, b: R }], toon });
  g.step();
  return g;
}

describe('earning a Toon Blob', () => {
  it('the first chain of 2 on Level 5+ earns one, which parachutes into a non-spawn column', () => {
    const g = chainGame(4);
    const ev = dropAndSettle(g);
    expect(ev.some((e) => e.type === 'clear' && e.chain === 2)).toBe(true);
    expect(ev.filter((e) => e.type === 'toonEarned')).toHaveLength(1);
    const inEv = ev.find((e) => e.type === 'toonIn');
    expect(inEv).toBeTruthy();
    const t = findToon(g.board)!;
    expect(t.kind).toBe('boom');
    expect([SPAWN_X, SPAWN_X + 1]).not.toContain(t.x);
    expect(g.board.get(t.x, t.y - 1) || t.y === 0).toBeTruthy(); // it came to rest
    expect(g.phase).toBe('falling');
  });

  it('nothing below Level 5, and nothing without a blob for the level', () => {
    for (const g of [chainGame(3), chainGame(6, null)]) {
      const ev = dropAndSettle(g);
      expect(ev.some((e) => e.type === 'toonEarned' || e.type === 'toonIn')).toBe(false);
      expect(findToon(g.board)).toBeNull();
    }
  });

  it('never deals the same one twice in a row, even when the list repeats (3.24+)', () => {
    expect(new Game({ level: 4, speed: 'low', seed: 1, toon: ['boom', 'zap', 'slick', 'tick'] }).toonKinds).toEqual(['boom', 'zap', 'slick', 'tick']);
    expect(new Game({ level: 4, speed: 'low', seed: 1, toon: ['zap', 'zap', 'boom', 'boom', 'tick'] }).toonKinds).toEqual(['zap', 'boom', 'tick']);
    // the list repeats, so a last that matches the first is dropped
    const g = new Game({ level: 4, speed: 'low', seed: 1, toon: ['zap', 'boom', 'zap'] });
    expect(g.toonKinds).toEqual(['zap', 'boom']);
    expect([0, 1, 2, 3].map((n) => g.toonKindAt(n))).toEqual(['zap', 'boom', 'zap', 'boom']);
  });

  it('no second while the first is still on the board', () => {
    const g = chainGame(4, ['boom', 'zap']);
    toonAt(g.board, 0, 0, 'boom'); // the first, still waiting to go off
    expect(dropAndSettle(g).some((e) => e.type === 'toonEarned')).toBe(false);
  });

  it('once the first has gone off, the next chain of 2 earns the second, a different one', () => {
    const g = chainGame(4, ['boom', 'zap']);
    g.toonsEarned = 1;
    const ev = dropAndSettle(g);
    expect(ev.find((e) => e.type === 'toonEarned')).toMatchObject({ kind: 'zap' });
    expect(findToon(g.board)?.kind).toBe('zap');
  });

  it('the third skips the next free combo and comes on the one after', () => {
    const g = chainGame(4, ['boom', 'zap', 'slick']);
    g.toonsEarned = 2;
    expect(dropAndSettle(g).some((e) => e.type === 'toonEarned')).toBe(false); // let pass
    expect(g.toonSkipped).toBe(true);
    const g2 = chainGame(4, ['boom', 'zap', 'slick']);
    g2.toonsEarned = 2;
    g2.toonSkipped = true;
    const ev = dropAndSettle(g2);
    expect(ev.find((e) => e.type === 'toonEarned')).toMatchObject({ kind: 'slick' });
    expect(findToon(g2.board)?.kind).toBe('slick');
    expect(g2.toonSkipped).toBe(false);
  });

  it('a combo while the second is still on the board does not count as the skip', () => {
    const g = chainGame(4, ['boom', 'zap', 'slick']);
    g.toonsEarned = 2;
    toonAt(g.board, 0, 0, 'zap');
    dropAndSettle(g);
    expect(g.toonSkipped).toBe(false);
  });

  it('the skip survives a save and restore', () => {
    const g = chainGame(4, ['boom', 'zap', 'slick']);
    g.toonsEarned = 2;
    g.toonSkipped = true;
    expect(Game.restore(g.snapshot())!.toonSkipped).toBe(true);
  });

  it('no cap (3.24+): a fourth comes the same way as the third, the list starting over', () => {
    const g = chainGame(4, ['boom', 'zap', 'slick']);
    g.toonsEarned = 3;
    expect(dropAndSettle(g).some((e) => e.type === 'toonEarned')).toBe(false); // the skipped combo
    expect(g.toonSkipped).toBe(true);
    const g2 = chainGame(4, ['boom', 'zap', 'slick']);
    g2.toonsEarned = 3;
    g2.toonSkipped = true;
    expect(dropAndSettle(g2).find((e) => e.type === 'toonEarned')).toMatchObject({ kind: 'boom' });
    expect(findToon(g2.board)?.kind).toBe('boom');
  });
});

describe('setting a Toon Blob off', () => {
  function fireGame(kind: ToonKind, level = 4) {
    const b = Board.fromRows(['.Y......', '.RRR...B']);
    toonAt(b, 0, 0, kind);
    const g = new Game({ level, speed: 'low', seed: 1, board: b, scripted: [{ a: B, b: B }], toon: kind });
    return g;
  }

  it('a run of 3 beside it pops the run, the blob and its power, as one chain step', () => {
    const g = fireGame('boom');
    const ev = untilFalling(g);
    const fire = ev.find((e) => e.type === 'toonFire');
    expect(fire).toMatchObject({ kind: 'boom', x: 0, y: 0, color: R });
    expect(findToon(g.board)).toBeNull();
    for (const [x, y] of [[1, 0], [2, 0], [3, 0], [1, 1]]) expect(g.board.get(x, y)).toBeNull();
    expect(g.board.get(7, 0)).not.toBeNull(); // out of reach
    expect(g.score).toBeGreaterThan(0);
    expect(g.jellies).toBe(1);
  });

  it('the hold after a blast can be skipped (3.8+), and nothing else changes', () => {
    const frames = (skip: boolean) => {
      const g = fireGame('boom');
      let n = 0;
      let held = 0;
      while (g.phase !== 'falling' && n < 3000) {
        g.step();
        n++;
        if (g.toonHold) {
          held++;
          if (skip) expect(g.skipToonHold()).toBe(true);
        }
      }
      expect(g.skipToonHold()).toBe(false); // nothing to skip once the next Drop is in
      return { n, held, score: g.score, board: JSON.stringify(g.board.cells) };
    };
    const full = frames(false);
    const cut = frames(true);
    expect(full.held).toBeGreaterThanOrEqual(TOON_AFTER_FRAMES - 1);
    expect(cut.held).toBe(1);
    expect(full.n - cut.n).toBe(full.held - cut.held);
    expect(cut.score).toBe(full.score);
    expect(cut.board).toBe(full.board);
  });

  it('a short show (3.27+) cuts only the build-up: same board and score, TOON_FIRE_FRAMES - TOON_QUICK_FIRE_FRAMES sooner', () => {
    const run = (quick: boolean) => {
      const g = fireGame('zap');
      let n = 0;
      let cut = false;
      while (g.phase !== 'falling' && n < 3000) {
        const ev = g.step();
        n++;
        if (quick && ev.some((e) => e.type === 'toonFire')) {
          cut = g.quickToonFire();
          expect(g.clearFrames).toBe(TOON_QUICK_FIRE_FRAMES);
          expect(g.quickToonFire()).toBe(false); // once only
        }
      }
      if (quick) expect(cut).toBe(true);
      return { n, score: g.score, board: JSON.stringify(g.board.cells) };
    };
    const full = run(false);
    const quick = run(true);
    expect(full.n - quick.n).toBe(TOON_FIRE_FRAMES - TOON_QUICK_FIRE_FRAMES);
    expect(quick.score).toBe(full.score);
    expect(quick.board).toBe(full.board);
  });

  it('a normal clear cannot be shortened', () => {
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: Board.fromRows(['RRR.....']), scripted: [{ a: R, b: B }] });
    expect(g.quickToonFire()).toBe(false);
  });

  it('stays put on a level without blobs (and in versus, where none are given)', () => {
    const g = fireGame('boom', 2);
    expect(untilFalling(g).some((e) => e.type === 'toonFire')).toBe(false);
    expect(findToon(g.board)).not.toBeNull();
  });

  it('Zap-Zany clears its whole row and its whole column at once', () => {
    const b = Board.fromRows(['B.......', 'Y.......', '.RRR...B']); // top row first
    toonAt(b, 0, 0, 'zap');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, scripted: [{ a: B, b: B }], toon: 'zap' });
    const fire = untilFalling(g).find((e) => e.type === 'toonFire');
    expect(fire).toMatchObject({ kind: 'zap', x: 0, y: 0 });
    expect(findToon(g.board)).toBeNull();
    expect(g.board.get(7, 0)).toBeNull(); // far end of its row
    for (let y = 0; y < 3; y++) expect(g.board.get(0, y)).toBeNull(); // its column
  });
});

describe('the new blobs', () => {
  const Y = 2 as Color;

  it('Squish-O: unlinkAll breaks every pair, horizontal and vertical', () => {
    const b = Board.fromRows(['b.......', 'b.......', 'rr......']);
    b.linkH(0, 0);
    b.linkV(0, 1);
    expect(unlinkAll(b)).toBe(2);
    for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 2]]) expect(b.get(x, y)!.link).toBeNull();
  });

  it('Squish-O: a pair hanging over a gap comes apart and its loose half drops into the gap', () => {
    // a horizontal pair resting on one Jelly, with a hole under its right half
    const b = Board.fromRows(['.......B', '.rb.....', '.Y......', '.RRR....']);
    b.linkH(1, 2);
    toonAt(b, 0, 0, 'squish');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, scripted: [{ a: B, b: B }], toon: 'squish' });
    const ev = untilFalling(g);
    expect(ev.find((e) => e.type === 'toonFire')).toMatchObject({ kind: 'squish' });
    expect(ev.find((e) => e.type === 'squished')).toMatchObject({ pairs: 1 });
    expect(findToon(g.board)).toBeNull();
    // everything with room under it dropped to the first thing below, Jellies too, and pairs stay split
    expect(ev.find((e) => e.type === 'squishLand')).toMatchObject({ rows: 3 });
    expect(g.board.get(1, 0)).toMatchObject({ kind: 'jelly', color: Y });
    expect(g.board.get(1, 1)).toMatchObject({ kind: 'half', color: R, link: null });
    expect(g.board.get(2, 0)).toMatchObject({ kind: 'half', color: B, link: null });
    expect(g.board.get(7, 0)).toMatchObject({ kind: 'jelly', color: B });
    expect(g.board.get(2, 2)).toBeNull();
    expect(g.board.get(7, 3)).toBeNull();
    expect(g.squishFall).toBe(false);
  });

  it('Squish-O: a floating Jelly that lands on its own color pops, as the next step of the chain', () => {
    const b = Board.fromRows(['.....B..', '........', '........', '........', '.....B..', '.....B..', '.RRR.B.Y']);
    toonAt(b, 0, 0, 'squish');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, scripted: [{ a: R, b: B }], toon: 'squish' });
    const ev = untilFalling(g);
    const land = ev.findIndex((e) => e.type === 'squishLand');
    expect(land).toBeGreaterThan(-1);
    expect(ev[land]).toMatchObject({ rows: 3, cells: [{ x: 5, y: 3 }] });
    const after = ev.slice(land).find((e) => e.type === 'clear');
    expect(after).toMatchObject({ chain: 2, jellies: 4 });
    expect(g.board.get(5, 1)).toBeNull(); // the column of four is gone (a chain of 2 also earned the next blob, landing at its foot)
    expect(g.board.get(7, 0)).toMatchObject({ kind: 'jelly', color: Y });
  });

  it('squishLandings: each column packs down; nothing moves when nothing floats', () => {
    const b = Board.fromRows(['Y...', '....', 'R.b.', '..r.', 'B...']);
    expect(squishLandings(b)).toEqual({ cells: [{ x: 0, y: 1 }, { x: 0, y: 2 }, { x: 2, y: 0 }, { x: 2, y: 1 }], rows: 2 });
    const flat = Board.fromRows(['RB..', 'BR..']);
    expect(squishLandings(flat)).toEqual({ cells: [], rows: 0 });
  });

  it('Dizzy-Tick: cuts a Sugar Rush recharge short, then fills the meter', () => {
    const b = Board.fromRows(['.......B', '.RRR....']);
    toonAt(b, 0, 0, 'tick');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, rush: true, rushMeter: 0.1, rushCooldown: 12, toon: 'tick' });
    const ev = untilFalling(g);
    const boost = ev.find((e) => e.type === 'tickBoost') as { recharged: boolean } | undefined;
    expect(boost?.recharged).toBe(true);
    expect(g.rushCooldown).toBe(0);
    expect(g.rushMeter).toBeGreaterThanOrEqual(0.6);
  });

  it('Dizzy-Tick: fills half the Sugar Rush meter, and the next 3 Drops hover until dropped', () => {
    const b = Board.fromRows(['.......B', '.RRR....']);
    toonAt(b, 0, 0, 'tick');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, rush: true, rushMeter: 0.1, toon: 'tick' });
    const ev = untilFalling(g);
    const boost = ev.find((e) => e.type === 'tickBoost');
    expect(boost).toBeTruthy();
    expect(g.rushMeter).toBeGreaterThanOrEqual(0.6);
    expect(g.tickHover).toBe(TICK_HOVER_DROPS);
    expect(g.tickDrop).toBe(true);
    expect(g.hoverTimer).toBe(TICK_HOVER_FRAMES);
    // it waits: 2 s later it is still at the top
    const y0 = g.active!.y;
    for (let i = 0; i < 120; i++) g.step();
    expect(g.active!.y).toBe(y0);
    // dropping it uses one up
    dropAndSettle(g);
    expect(g.tickHover).toBe(TICK_HOVER_DROPS - 1);
    dropAndSettle(g);
    dropAndSettle(g);
    expect(g.tickHover).toBe(0);
    expect(g.tickDrop).toBe(false);
    expect(g.hoverTimer).toBeLessThan(TICK_HOVER_FRAMES);
  });

  it('Dizzy-Tick free grip: a frozen Drop moves up and down through empty space only, then falls from there', () => {
    // a shelf across the middle with room underneath
    const b = Board.fromRows(['..RBRB..', '........', '........', '........', '........', '........']);
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, scripted: [{ a: B, b: B }, { a: R, b: R }] });
    untilFalling(g);
    g.tickDrop = true;
    g.hoverTimer = TICK_HOVER_FRAMES;
    expect(g.frozen).toBe(true);
    const go = (cmd: 'left' | 'right' | 'up' | 'down', n: number) => {
      for (let i = 0; i < n; i++) g.step({ cmds: [cmd], soft: false });
    };
    const top = g.active!.y;
    // up past the spawn row: not allowed
    go('up', 3);
    expect(g.active!.y).toBe(top);
    // down until the shelf stops it (it never passes through Jellies)
    go('down', 20);
    expect(g.active!.y).toBe(6);
    // soft drop doesn't end the freeze, and time doesn't pull it down
    for (let i = 0; i < 60; i++) g.step({ cmds: [], soft: true });
    expect(g.active!.y).toBe(6);
    expect(g.frozen).toBe(true);
    // around the shelf, to the floor, then tucked in under it
    go('left', 8);
    expect(g.active!.x).toBe(0);
    go('down', 20);
    expect(g.active!.y).toBe(0);
    go('right', 2);
    expect(g.active!.x).toBe(2);
    go('up', 2);
    expect(g.active!.y).toBe(2);
    go('up', 10);
    expect(g.active!.y).toBe(4); // the shelf is right above
    // time runs out: gravity takes over from that exact spot, and it lands under the shelf
    while (g.frozen) g.step();
    for (let i = 0; i < 300 && g.phase === 'falling'; i++) g.step();
    expect(g.board.get(2, 0)).toMatchObject({ color: B });
    expect(g.board.get(3, 0)).toMatchObject({ color: B });
    expect(g.board.get(2, 5)).toBeTruthy();
  });

  it('Dizzy-Tick free grip: up and down do nothing to an ordinary Drop, and a drop press releases it early', () => {
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: new Board(), scripted: [{ a: B, b: B }] });
    untilFalling(g);
    const y0 = g.active!.y;
    g.step({ cmds: ['down'], soft: false });
    g.step({ cmds: ['up'], soft: false });
    expect(g.active!.y).toBeLessThanOrEqual(y0);
    expect(g.frozen).toBe(false);
    // frozen, then a hard drop: slams from where it is and ends the freeze
    const h = new Game({ level: 4, speed: 'low', seed: 1, board: new Board(), scripted: [{ a: B, b: B }] });
    untilFalling(h);
    h.tickDrop = true;
    h.hoverTimer = TICK_HOVER_FRAMES;
    h.step({ cmds: ['hard'], soft: false });
    expect(h.frozen).toBe(false);
    expect(h.active!.y).toBe(0);
  });

  it('Dizzy-Tick: during a Rush it adds 8 s instead, never past a full Rush', () => {
    const b = Board.fromRows(['.......B', '.RR.....']); // in a Rush 3 in a row pops by itself, so 2 + the blob
    toonAt(b, 0, 0, 'tick');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, rush: true, rushMeter: 0, toon: 'tick' });
    g.rushFrames = 600; // a Rush already running, 10 s left
    const boost = untilFalling(g).find((e) => e.type === 'tickBoost');
    expect(boost).toMatchObject({ meter: 0, seconds: TICK_RUSH_FRAMES / 60 });
    expect(g.rushFrames).toBeGreaterThan(600 + TICK_RUSH_FRAMES - 200);
    expect(g.rushFrames).toBeLessThanOrEqual(RUSH_FRAMES);
  });

  it('Copy-Cat: repaints only its 3×3, Jellies and halves alike', () => {
    const b = Board.fromRows(['YYYY', 'Y.bY', 'YYYY', 'BBBB']); // blob at (1,2)
    toonAt(b, 1, 2, 'copy');
    const changed = copyCatRepaint(b, 1, 2, R);
    expect(changed).toHaveLength(8);
    for (let y = 1; y <= 3; y++) for (let x = 0; x <= 2; x++) if (!(x === 1 && y === 2)) expect(b.get(x, y)!.color).toBe(R);
    expect(b.get(3, 2)!.color).toBe(Y); // outside its 3×3
    expect(b.get(1, 0)!.color).toBe(B);
  });

  it('Copy-Cat: pops the joined cluster of the trigger color, nearest first, capped', () => {
    const b = new Board();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) b.set(x, y, { kind: 'jelly', color: R, link: null });
    toonAt(b, 0, 0, 'copy');
    const cells = toonPower(b, 'copy', 0, 0, R);
    expect(cells).toHaveLength(COPY_MAX);
    // nearest first: every neighbour of the blob is in, the far corner is not
    for (const [x, y] of [[1, 0], [0, 1], [1, 1]]) expect(has(cells, x, y)).toBe(true);
    expect(has(cells, 7, 7)).toBe(false);
  });

  it('Copy-Cat in play: its neighbours turn the trigger color and pop with the run', () => {
    const b = Board.fromRows(['.......B', 'BY......', '.RRR....']);
    toonAt(b, 0, 0, 'copy');
    const g = new Game({ level: 4, speed: 'low', seed: 1, board: b, scripted: [{ a: B, b: B }], toon: 'copy' });
    const fire = untilFalling(g).find((e) => e.type === 'toonFire');
    expect(fire).toMatchObject({ kind: 'copy', color: R });
    if (fire?.type === 'toonFire') expect(fire.repainted.length).toBe(2); // the Blue above it and the Yellow beside that
    for (const [x, y] of [[0, 1], [1, 1], [1, 0], [2, 0], [3, 0]]) expect(g.board.get(x, y)).toBeNull();
    expect(g.board.get(7, 2)).not.toBeNull();
  });
});

describe('steering the parachuting Toon Blob (2.0+)', () => {
  /** Play the chain that earns the blob, and stop as it appears at the jar's mouth. */
  function arriving() {
    const g = chainGame(4);
    const ev: GameEvent[] = [...g.step({ cmds: ['hard'], soft: false })];
    for (let i = 0; i < 3000 && !ev.some((e) => e.type === 'toonIn'); i++) ev.push(...g.step());
    expect(g.toonSteer).not.toBeNull();
    return g;
  }
  const land = (g: Game) => untilFalling(g);

  it('left alone, it lands where the game picked, as before', () => {
    const g = arriving();
    const x = g.toonSteer!.x;
    land(g);
    expect(findToon(g.board)!.x).toBe(x);
    expect(g.toonSteer).toBeNull();
  });

  it('moves a column at a time with left and right while it falls', () => {
    const g = arriving();
    const x = g.toonSteer!.x;
    const dir = x > 3 ? 'left' : 'right';
    const ev = g.step({ cmds: [dir], soft: false });
    expect(ev.some((e) => e.type === 'toonMove')).toBe(true);
    expect(g.toonSteer!.x).toBe(x + (dir === 'left' ? -1 : 1));
    g.step({ cmds: [dir], soft: false });
    land(g);
    expect(findToon(g.board)!.x).toBe(x + (dir === 'left' ? -2 : 2));
  });

  it('stops at the walls', () => {
    const g = arriving();
    for (let i = 0; i < 10; i++) g.step({ cmds: ['left'], soft: false });
    expect(g.toonSteer!.x).toBe(0);
    const ev = g.step({ cmds: ['left'], soft: false });
    expect(ev.some((e) => e.type === 'bump')).toBe(true);
    expect(g.toonSteer!.x).toBe(0);
  });

  it('a hard drop sends it straight down, and the next Drop follows', () => {
    const g = arriving();
    const ev = g.step({ cmds: ['hard'], soft: false });
    expect(ev.some((e) => e.type === 'toonDrop')).toBe(true);
    let frames = 0;
    while (g.phase === 'settling' && frames < 200) {
      g.step();
      frames++;
    }
    expect(frames).toBeLessThan(40);
    expect(g.phase).toBe('falling');
  });

  it('steering never leaks into the next Drop', () => {
    const g = arriving();
    g.step({ cmds: ['left'], soft: false });
    land(g);
    expect(g.active!.x).toBe(SPAWN_X);
  });
});

describe('blast preview (3.27+)', () => {
  it('marks the columns where landing sets the blob off, and what it would pop where it is', () => {
    // a Red pair at the bottom of columns 1-2; the blob up in column 0 lands beside them and makes 3
    const b = Board.fromRows(['........', '........', '.RR....Y']);
    b.set(0, 6, { kind: 'half', color: 0, link: null, toon: 'zap' });
    const { spots, hit } = toonPreview(b, 0, 6, 3);
    expect(spots.map((s) => s.x)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(spots[0]).toEqual({ x: 0, y: 0, hot: true });
    expect(spots[3]).toEqual({ x: 3, y: 0, hot: true }); // the other end of the pair
    expect(spots[5].hot).toBe(false);
    expect(spots[1]).toEqual({ x: 1, y: 1, hot: false }); // on top of the pair: nothing in line
    // Zap-Zany from (0, 0): the pair, its whole row and column
    const keys = hit.map((p) => `${p.x},${p.y}`);
    expect(keys).toContain('0,0');
    expect(keys).toContain('1,0');
    expect(keys).toContain('7,0');
    expect(b.get(0, 6)?.toon).toBe('zap'); // the board is untouched
  });

  it('stops at whatever blocks the row', () => {
    const b = Board.fromRows(['..Y.....', '..Y.....', '..Y.....']);
    b.set(0, 2, { kind: 'half', color: 0, link: null, toon: 'boom' });
    expect(toonPreview(b, 0, 2, 3).spots.map((s) => s.x)).toEqual([0, 1]);
  });

  it('nothing when it would not go off', () => {
    const b = Board.fromRows(['R.......']);
    b.set(4, 5, { kind: 'half', color: 0, link: null, toon: 'boom' });
    const p = toonPreview(b, 4, 5, 3);
    expect(p.hit).toEqual([]);
    expect(p.spots.every((s) => !s.hot)).toBe(true);
  });
});
