import { describe, expect, it } from 'vitest';
import {
  JOURNEY,
  JOURNEY_PACE_FASTER,
  journeyOptions,
  journeyPace,
  SPEEDUP_FACTOR,
  SPEEDUP_MAX,
  Board,
  Game,
  LOCK_DELAY_FRAMES,
  FINALE_FRAMES,
  CLEAR_FRAMES,
  HARD_DROP_GRACE_FRAMES,
  MAX_LOCK_RESETS,
  PIECES_PER_SPEEDUP,
  SPAWN_X,
  SPAWN_Y,
  SPAWN_HOVER_FRAMES,
  OVERTIME_HOVER_FRAMES,
  type Cmd,
  type Color,
  type GameEvent,
  levelSpeedFactor,
  spawnHoverFrames,
  lockDelayFrames,
  RUSH_COOLDOWN_DROPS,
  RUSH_FRAMES,
  RUSH_POP_LOCK_FRAMES,
  SPEEDS,
  CRASH_MAX_POPS,
  CRASH_PER_POP2,
  SHAKE_FROM_Y,
  SHAKE_MIN_POPS,
  JELLY_POINTS,
  CLEAN_POINTS,
  PAR_BASE,
  PAR_CAP,
  PAR_PER_JELLY,
  PAR_POINTS,
  endlessPar,
  guideWaitFrames,
  GUIDE_WAIT_FRAMES,
  OVERTIME_GUIDE_WAIT_FRAMES,
} from '../src';

const R = 0 as Color;
const B = 1 as Color;
const Y = 2 as Color;

/** Board with one blue jelly in the corner so the round isn't won by accident. */
function boardWith(rows: string[] = []): Board {
  const b = rows.length ? Board.fromRows(rows) : new Board();
  if (!b.get(7, 0)) b.set(7, 0, { kind: 'jelly', color: B, link: null });
  return b;
}

function newGame(board = boardWith(), scripted = [{ a: R, b: B }]) {
  const g = new Game({ level: 0, speed: 'low', seed: 1, board, scripted });
  g.step(); // resolve the empty start → spawn
  return g;
}

function run(g: Game, frames: number, cmds: Cmd[] = [], soft = false): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < frames; i++) all.push(...g.step({ cmds: i === 0 ? cmds : [], soft }));
  return all;
}

/** Step until the next Drop is falling (or the round ends). */
function untilFalling(g: Game, max = 2000): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < max; i++) {
    all.push(...g.step());
    if (g.phase !== 'settling' && g.phase !== 'clearing') break;
  }
  return all;
}

describe('spawn', () => {
  it('spawns horizontal at row 15, columns 3–4', () => {
    const g = newGame();
    expect(g.phase).toBe('falling');
    expect(g.active).toMatchObject({ x: SPAWN_X, y: SPAWN_Y, rot: 0, a: R, b: B });
  });

  it('game over if a spawn cell is occupied after resolution', () => {
    const b = boardWith();
    b.set(4, 15, { kind: 'jelly', color: Y, link: null });
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: b });
    const ev = g.step();
    expect(g.phase).toBe('lost');
    expect(ev.some((e) => e.type === 'lost')).toBe(true);
  });
});

/** Step with a held guide (hold to guide) for up to `max` frames, or until `stop` says so. */
function guideRun(g: Game, guide: number | null, max: number, stop: (g: Game) => boolean = () => false): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < max && g.active; i++) {
    all.push(...g.step({ cmds: [], soft: false, guide }));
    if (stop(g)) break;
  }
  return all;
}

describe('hold to guide', () => {
  it('ends the hover and sends the Drop fast to the guided row, then waits there', () => {
    const g = newGame();
    const ev = guideRun(g, 6, 40, (g) => g.guideWait > 0);
    expect(g.active!.y).toBe(6);
    expect(g.guideWait).toBe(GUIDE_WAIT_FRAMES);
    expect(ev.some((e) => e.type === 'guideWait')).toBe(true);
    // 9 rows at Low speed: far quicker than normal gravity (1.65 rows/s, over 5 s) or soft drop (16.5 rows/s)
    expect(g.frame).toBeLessThan(20);
  });

  it('the wait holds the Drop still even with the finger still down, and moves and turns still work', () => {
    const g = newGame();
    guideRun(g, 6, 40, (g) => g.guideWait > 0);
    g.step({ cmds: ['left'], soft: false, guide: 6 });
    g.step({ cmds: ['cw'], soft: false, guide: null });
    guideRun(g, null, GUIDE_WAIT_FRAMES - 3);
    expect(g.active).toMatchObject({ y: 6, x: SPAWN_X - 1, rot: 1 });
    expect(g.guideWait).toBe(1);
    run(g, 60); // then normal gravity takes over
    expect(g.active!.y).toBeLessThan(6);
  });

  it('waits only once per Drop; a second guide sends it down without another wait', () => {
    const g = newGame();
    guideRun(g, 8, 40, (g) => g.guideWait > 0);
    guideRun(g, null, GUIDE_WAIT_FRAMES);
    expect(g.guideWait).toBe(0);
    const ev = guideRun(g, 3, 30, (g) => g.active!.y <= 3);
    expect(g.active!.y).toBe(3);
    expect(g.guideWait).toBe(0);
    expect(ev.some((e) => e.type === 'guideWait')).toBe(false);
  });

  it('a guide at or above the Drop does nothing (no speed-up, the hover still runs)', () => {
    const g = newGame();
    guideRun(g, SPAWN_Y, 10);
    expect(g.hoverTimer).toBe(SPAWN_HOVER_FRAMES.low - 10);
    expect(g.active!.y).toBe(SPAWN_Y);
  });

  it('a guide into the stack just lands it (no wait), with the usual landing grace', () => {
    const g = newGame(boardWith(['....RR..', '....BB..', '....YY..'].concat(Array(9).fill('........')).reverse()));
    // columns 3–4 are filled up to row 2 at column 4, so the Drop rests at row 3
    guideRun(g, 0, 40, (g) => g.grounded);
    expect(g.active!.y).toBe(3);
    expect(g.guideWait).toBe(0);
  });

  it('a hard drop during the wait ends it', () => {
    const g = newGame();
    guideRun(g, 6, 40, (g) => g.guideWait > 0);
    g.step({ cmds: ['hard'], soft: false });
    expect(g.guideWait).toBe(0);
    expect(g.active!.y).toBe(0);
  });

  it('the wait shrinks to 60% by Level 20, and to 0.2 s in versus overtime', () => {
    expect(guideWaitFrames(0)).toBe(36);
    expect(guideWaitFrames(19)).toBe(22);
    const g = newGame();
    g.overtime = true;
    guideRun(g, 6, 40, (g) => g.guideWait > 0);
    expect(g.guideWait).toBe(OVERTIME_GUIDE_WAIT_FRAMES);
  });

  it('the next Drop gets its own wait', () => {
    const g = newGame(boardWith(), [
      { a: R, b: B },
      { a: Y, b: B },
    ]);
    guideRun(g, 6, 40, (g) => g.guideWait > 0);
    g.step({ cmds: ['hard'], soft: false });
    g.step({ cmds: ['hard'], soft: false }); // lock it
    untilFalling(g);
    guideRun(g, 8, 40, (g) => g.guideWait > 0);
    expect(g.active!.y).toBe(8);
    expect(g.guideWait).toBe(GUIDE_WAIT_FRAMES);
  });
});

describe('spawn hover', () => {
  it('a new Drop waits at the top for the hover time before falling', () => {
    const g = newGame(); // speed 'low'
    expect(g.hoverTimer).toBe(SPAWN_HOVER_FRAMES.low);
    run(g, SPAWN_HOVER_FRAMES.low - 1);
    expect(g.active!.y).toBe(SPAWN_Y);
    run(g, 60); // then gravity takes over
    expect(g.active!.y).toBeLessThan(SPAWN_Y);
  });

  it('the Drop can be moved and turned while it hovers', () => {
    const g = newGame();
    run(g, 1, ['left']);
    run(g, 1, ['cw']);
    expect(g.active).toMatchObject({ x: SPAWN_X - 1, y: SPAWN_Y, rot: 1 });
  });

  it('soft drop ends the hover; hard drop works during it', () => {
    const g = newGame();
    run(g, 2, [], true);
    expect(g.hoverTimer).toBe(0);
    const h = newGame();
    expect(run(h, 1, ['hard', 'hard']).some((e) => e.type === 'lock')).toBe(true);
  });

  it('a Drop resting on a high stack does not lock during the hover', () => {
    const g = newGame();
    g.active = { ...g.active!, y: 0 }; // grounded straight away
    expect(run(g, SPAWN_HOVER_FRAMES.low).some((e) => e.type === 'lock')).toBe(false);
  });

  it('overtime shortens the hover', () => {
    const g = newGame();
    g.overtime = true;
    run(g, 1, ['hard', 'hard']);
    untilFalling(g);
    expect(g.hoverTimer).toBe(OVERTIME_HOVER_FRAMES);
  });
});

describe('locking', () => {
  it('hard drop slams down, then gives a short grace to turn before locking', () => {
    const g = newGame();
    const ev = run(g, 1, ['hard']);
    expect(ev.some((e) => e.type === 'hardDrop')).toBe(true);
    expect(ev.some((e) => e.type === 'lock')).toBe(false);
    expect(g.active!.y).toBe(0);
    run(g, 1, ['cw']); // still turnable on the floor
    expect(g.active!.rot).toBe(1);
    const g2 = newGame();
    run(g2, 1, ['hard']);
    expect(run(g2, HARD_DROP_GRACE_FRAMES - 2).some((e) => e.type === 'lock')).toBe(false);
    expect(run(g2, 2).some((e) => e.type === 'lock')).toBe(true);
  });

  it('a second hard drop press locks at once', () => {
    const g = newGame();
    const ev = run(g, 1, ['hard', 'hard']);
    expect(ev.find((e) => e.type === 'lock')).toBeTruthy();
    expect(g.board.get(3, 0)?.color).toBe(R);
    expect(g.board.get(4, 0)?.color).toBe(B);
  });

  it('waits the full lock delay after landing', () => {
    const g = newGame();
    g.active = { ...g.active!, y: 0 };
    g.hoverTimer = 0; // testing the landing grace, not the spawn hover
    expect(run(g, LOCK_DELAY_FRAMES - 1).some((e) => e.type === 'lock')).toBe(false);
    expect(run(g, 1).some((e) => e.type === 'lock')).toBe(true);
  });

  it('soft drop does not skip lock delay', () => {
    const g = newGame();
    g.active = { ...g.active!, y: 0 };
    expect(run(g, LOCK_DELAY_FRAMES - 1, [], true).some((e) => e.type === 'lock')).toBe(false);
  });

  it('successful moves refresh lock delay at most MAX_LOCK_RESETS times', () => {
    const g = newGame();
    g.active = { ...g.active!, y: 0 };
    g.hoverTimer = 0;
    let frames = 0;
    let locked = false;
    for (let i = 0; i < 20 && !locked; i++) {
      // move every 10 frames, alternating direction
      for (let f = 0; f < 10 && !locked; f++) {
        const cmd: Cmd[] = f === 0 ? [i % 2 ? 'left' : 'right'] : [];
        locked = g.step({ cmds: cmd, soft: false }).some((e) => e.type === 'lock');
        frames++;
      }
    }
    expect(locked).toBe(true);
    // MAX_LOCK_RESETS refreshes of ~10 frames each, plus the final full delay
    expect(frames).toBeLessThanOrEqual(LOCK_DELAY_FRAMES + MAX_LOCK_RESETS * 10 + 2);
  });

  it('gives 0.8 s of landing grace, refreshed up to 8 times', () => {
    expect(LOCK_DELAY_FRAMES).toBe(48);
    expect(MAX_LOCK_RESETS).toBe(8);
  });

  it('speeds up every N pieces', () => {
    const g = newGame(boardWith(), []);
    const before = g.rowsPerSec;
    for (let i = 0; i < PIECES_PER_SPEEDUP; i++) {
      // shuffle drops left/right so we don't top out
      g.step({ cmds: [i % 2 ? 'left' : 'right', i % 2 ? 'left' : 'right', 'hard', 'hard'], soft: false });
      untilFalling(g);
      if (g.phase !== 'falling') break;
    }
    expect(g.speedStep).toBe(1);
    expect(g.rowsPerSec).toBeGreaterThan(before);
  });
});

describe('speed-up cap (3.6+)', () => {
  it('stops the speed-ups within a level at SPEEDUP_MAX times the start', () => {
    const g = new Game({ level: 9, speed: 'med', seed: 1 });
    const start = g.rowsPerSec;
    g.speedStep = 3;
    expect(g.rowsPerSec).toBeCloseTo(start * SPEEDUP_FACTOR ** 3);
    g.speedStep = 50;
    expect(g.rowsPerSec).toBeCloseTo(start * SPEEDUP_MAX);
  });
});

describe('Journey pace (3.6+)', () => {
  const start = (i: number) => new Game(journeyOptions(JOURNEY[i])).rowsPerSec;
  it('climbs evenly, with no jump between worlds, and ends near the old 6-2', () => {
    for (let i = 1; i < JOURNEY.length; i++) {
      const plain = (k: number) => start(k) / (JOURNEY[k].twist && JOURNEY[k].pace.rows > journeyPace(JOURNEY[k].level, false).rows ? JOURNEY_PACE_FASTER : 1);
      expect(plain(i)).toBeGreaterThanOrEqual(plain(i - 1));
      // 3.24: five a world, so within a world each step is half of the three-a-world Journey's; the step into the
      // next world's x-1 is one of the kept stages' own, as before
      expect(plain(i) / plain(i - 1)).toBeLessThan(JOURNEY[i].stage === 0 ? 1.06 : 1.025);
    }
    expect(start(0)).toBeCloseTo(SPEEDS.low.base);
    expect(start(JOURNEY.length - 1)).toBeCloseTo(5.6, 1);
    expect(JOURNEY.at(-1)!.pace.hover).toBe(24);
  });

  it('keeps each stage\u2019s score multiplier', () => {
    expect(JOURNEY.map((s) => s.speed).join(',')).toContain('hi');
    expect(new Game(journeyOptions(JOURNEY[JOURNEY.length - 1])).speed).toBe('hi');
  });
});

describe('level speed', () => {
  it('rises gradually with level and is capped', () => {
    const at = (level: number) => new Game({ level, speed: 'med', seed: 1 }).rowsPerSec;
    expect(at(0)).toBeCloseTo(2.85);
    expect(at(9)).toBeGreaterThan(at(0));
    expect(at(10)).toBeGreaterThan(at(9));
    expect(at(9) / at(0)).toBeCloseTo(1.54);
    expect(at(19) / at(0)).toBeCloseTo(2.14);
    expect(levelSpeedFactor(500)).toBe(2.2);
  });
});

describe('spawn hover by level', () => {
  it('shrinks evenly to 60% by Level 20, never below', () => {
    expect(spawnHoverFrames('low', 0)).toBe(SPAWN_HOVER_FRAMES.low);
    expect(spawnHoverFrames('low', 1)).toBe(SPAWN_HOVER_FRAMES.low - 1);
    expect(spawnHoverFrames('low', 19)).toBe(SPAWN_HOVER_FRAMES.low * 0.6);
    expect(spawnHoverFrames('hi', 40)).toBe(Math.round(SPAWN_HOVER_FRAMES.hi * 0.6));
    const g = new Game({ level: 8, speed: 'med', seed: 1, board: boardWith(), scripted: [{ a: R, b: B }] });
    g.step(); // spawn
    expect(g.hoverTimer).toBe(spawnHoverFrames('med', 8));
    expect(g.hoverTimer).toBe(SPAWN_HOVER_FRAMES.med - 6);
  });
});

describe('landing grace by level', () => {
  it('0.8 s on Level 1, evenly down to 0.77 s by Level 20 (3.6+)', () => {
    expect(lockDelayFrames(0)).toBe(48);
    expect(lockDelayFrames(9)).toBeLessThan(48);
    expect(lockDelayFrames(9)).toBeGreaterThan(46);
    expect(lockDelayFrames(19)).toBe(46);
    expect(lockDelayFrames(60)).toBe(46);
  });

  it('a Level 20 Drop sets after 0.77 s on the floor', () => {
    const g = new Game({ level: 19, speed: 'low', seed: 1, board: boardWith(), scripted: [{ a: R, b: B }] });
    g.step();
    g.active = { ...g.active!, y: 0 };
    g.hoverTimer = 0;
    expect(run(g, 45).some((e) => e.type === 'lock')).toBe(false);
    expect(run(g, 1).some((e) => e.type === 'lock')).toBe(true);
  });
});

describe('versus fairness', () => {
  it('players on different levels get the same Drop sequence from the same seed', () => {
    const seq = (level: number) => {
      const g = new Game({ level, speed: 'low', seed: 4242 });
      const out: string[] = [];
      for (let i = 0; i < 12; i++) {
        g.step();
        if (g.active) out.push(`${g.active.a}${g.active.b}`);
        g.active = null; // peek the queue without playing: force the next spawn
        g.phase = 'settling';
      }
      return out;
    };
    expect(seq(0)).toHaveLength(12);
    expect(seq(0)).toEqual(seq(7));
  });

  it('overtime lifts gravity to at least Hi speed', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1 });
    const before = g.rowsPerSec;
    g.overtime = true;
    expect(g.rowsPerSec).toBeCloseTo(SPEEDS.hi.base);
    expect(g.rowsPerSec).toBeGreaterThan(before);
  });
});

describe('clears, chains & attacks', () => {
  it('clears 4 in a row and severs the partner', () => {
    // R R R jellies at x=0..2; drop R|B horizontally at x=3 → R at (3,0) completes the row
    const g = newGame(boardWith(['RRR.....']), [{ a: R, b: B }]);
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    const clear = ev.find((e) => e.type === 'clear');
    expect(clear).toMatchObject({ lines: 1, chain: 1, jellies: 3 });
    expect(g.board.get(4, 0)).toMatchObject({ color: B, link: null });
    expect(g.jellies).toBe(1);
    // popping Jellies sends one garbage segment, in the color that popped them
    const attack = ev.find((e) => e.type === 'attack') as { attack: { colors: Color[] } };
    expect(attack.attack.colors).toEqual([R]);
  });

  it('solo final bow: the pop that clears the last Jellies is slow, other pops are not', () => {
    const framesToWin = (finale: boolean) => {
      const g = new Game({ level: 0, speed: 'low', seed: 1, board: Board.fromRows(['RRR.....']), scripted: [{ a: R, b: B }], finale });
      g.step();
      run(g, 1, ['hard', 'hard']);
      let clear: GameEvent | undefined;
      let n = 0;
      for (; n < 400 && g.phase !== 'won'; n++) for (const e of g.step()) if (e.type === 'clear') clear = e;
      return { n, clear, g };
    };
    const slow = framesToWin(true);
    const quick = framesToWin(false);
    expect(slow.clear).toMatchObject({ jellies: 3, finale: true });
    expect(quick.clear).not.toHaveProperty('finale');
    expect(slow.n - quick.n).toBe(FINALE_FRAMES - CLEAR_FRAMES);
    // a pop that leaves a Jelly behind is an ordinary one
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['RRR.....']), scripted: [{ a: R, b: B }], finale: true });
    g.step();
    run(g, 1, ['hard', 'hard']);
    expect(untilFalling(g).find((e) => e.type === 'clear')).not.toHaveProperty('finale');
  });

  it('a 2-step cascade sends a 2-segment attack in the cleared colors', () => {
    const g = newGame(
      boardWith([
        'R.......',
        'R.......',
        'RYYY....',
      ]),
      [{ a: Y, b: R }],
    );
    // vertical with R (B-half) on the bottom, Y on top, in column 0
    g.active = { x: 0, y: 10, rot: 1, a: Y, b: R };
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    const clears = ev.filter((e) => e.type === 'clear');
    expect(clears.map((c) => (c as { chain: number }).chain)).toEqual([1, 2]);
    const attack = ev.find((e) => e.type === 'attack') as { attack: { colors: Color[] } };
    expect(attack.attack.colors).toEqual([R, Y]);
    expect(g.outgoing).toHaveLength(1);
  });

  it('a simultaneous L-shaped clear counts as 2 lines and attacks', () => {
    const g = newGame(
      boardWith([
        '..RR....',
        'R.......',
        'R.......',
        'R.......',
      ]),
    );
    g.active = { x: 0, y: 10, rot: 0, a: R, b: R };
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    expect(ev.find((e) => e.type === 'clear')).toMatchObject({ lines: 2, chain: 1 });
    expect(ev.some((e) => e.type === 'attack')).toBe(true);
  });

  it('emits pop with the cleared cells and their colors before removing them', () => {
    const g = newGame(boardWith(['RRR.....']), [{ a: R, b: B }]);
    run(g, 1, ['hard', 'hard']);
    const pop = untilFalling(g).find((e) => e.type === 'pop') as { cells: { color: Color; kind: string }[] };
    expect(pop.cells).toHaveLength(4);
    expect(pop.cells.every((c) => c.color === R)).toBe(true);
    expect(pop.cells.filter((c) => c.kind === 'jelly')).toHaveLength(3);
  });

  it('wins when the last jelly is cleared', () => {
    const g = newGame(Board.fromRows(['RRR.....']), [{ a: R, b: B }]);
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    expect(g.phase).toBe('won');
    expect(ev.some((e) => e.type === 'won')).toBe(true);
  });
});

describe('incoming garbage', () => {
  it('lands after the lock resolves and before the next Drop spawns', () => {
    const g = newGame();
    g.receiveGarbage({ colors: [Y, Y], columns: [0, 1] });
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    const order = ev.map((e) => e.type).filter((t) => t === 'garbageIn' || t === 'spawn');
    expect(order).toEqual(['garbageIn', 'spawn']);
    expect(g.board.get(0, 0)).toMatchObject({ color: Y, garbage: true });
    expect(g.pendingGarbage).toHaveLength(0);
  });

  it('drops at most one queued attack per Drop', () => {
    const g = newGame();
    g.receiveGarbage({ colors: [Y], columns: [0] });
    g.receiveGarbage({ colors: [Y], columns: [1] });
    run(g, 1, ['hard', 'hard']);
    untilFalling(g);
    expect(g.pendingGarbage).toHaveLength(1);
  });
});

describe('input', () => {
  it('a rotate pressed during the clear animation applies to the next Drop', () => {
    const g = newGame(boardWith(['RRR.....']), [{ a: R, b: B }, { a: Y, b: Y }]);
    run(g, 1, ['hard', 'hard']);
    // advance into the clearing phase, then press rotate near the end of resolution
    while (g.phase === 'settling') g.step();
    expect(g.phase).toBe('clearing');
    let spawned = false;
    let pressed = false;
    for (let i = 0; i < 200 && !spawned; i++) {
      // press once, within the buffer window before spawn
      const phase: string = g.phase; // re-read each loop (TS narrows from the while above)
      const near = phase === 'settling' && !pressed;
      if (near) pressed = true;
      spawned = g.step({ cmds: near ? ['cw'] : [], soft: false }).some((e) => e.type === 'spawn');
    }
    expect(spawned).toBe(true);
    expect(g.active!.rot).toBe(1);
  });

  /** Locks a Drop that clears a line, presses `cmds` on the first frame of the clear, then runs to the next spawn. */
  function turnDuringClear(cmds: Cmd[]): Game {
    const g = newGame(boardWith(['RRR.....']), [{ a: R, b: B }, { a: Y, b: Y }]);
    run(g, 1, ['hard', 'hard']);
    while (g.phase === 'settling') g.step();
    expect(g.phase).toBe('clearing');
    g.step({ cmds, soft: false });
    untilFalling(g);
    expect(g.phase).toBe('falling');
    return g;
  }

  it('a rotate tapped at the start of a clear still turns the next Drop (3.8+: not only in the last 8 frames)', () => {
    expect(CLEAR_FRAMES).toBeGreaterThan(8); // the tap really is outside the old window
    expect(turnDuringClear(['cw']).active!.rot).toBe(1);
  });

  it('turns pressed during a clear add up: cw + ccw cancel, two cw make a half turn, ccw alone turns back', () => {
    expect(turnDuringClear(['cw', 'ccw']).active!.rot).toBe(0);
    expect(turnDuringClear(['cw', 'cw']).active!.rot).toBe(2);
    expect(turnDuringClear(['ccw']).active!.rot).toBe(3);
  });

  it('a sideways move during a clear still expires (only turns carry over)', () => {
    expect(turnDuringClear(['left']).active!.x).toBe(SPAWN_X);
  });

  it('double-tap rotate in a 1-wide gap performs the 180° swap', () => {
    const b = boardWith();
    for (let y = 0; y < 12; y++) {
      b.set(2, y, { kind: 'jelly', color: (y % 2) as Color, link: null });
      b.set(4, y, { kind: 'jelly', color: (y % 2) as Color, link: null });
    }
    b.set(7, 0, { kind: 'jelly', color: B, link: null });
    const g = newGame(b, [{ a: R, b: Y }]);
    g.active = { x: 3, y: 5, rot: 1, a: R, b: Y };
    g.step({ cmds: ['cw'], soft: false }); // fails: both sides blocked
    expect(g.active!.rot).toBe(1);
    g.step({ cmds: ['cw'], soft: false }); // second tap within window → swap
    expect(g.active!.rot).toBe(3);
  });

  it('is fully deterministic for identical inputs', () => {
    const play = () => {
      const g = new Game({ level: 5, speed: 'med', seed: 99 });
      const script: Cmd[][] = [['left'], ['cw'], [], ['right', 'right'], ['hard', 'hard']];
      for (let i = 0; i < 3000; i++) g.step({ cmds: script[i % script.length], soft: i % 7 === 0 });
      return JSON.stringify([g.board.cells, g.score, g.phase, g.frame]);
    };
    expect(play()).toEqual(play());
  });
});

describe('Sugar Rush', () => {
  function rushGame(rows: string[], meter: number, rush = true, cooldown = 0) {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(rows), scripted: [{ a: R, b: B }, { a: Y, b: Y }], rush, rushMeter: meter, rushCooldown: cooldown });
    g.step();
    return g;
  }

  it('is off unless asked for: the rush command does nothing and the meter stays empty', () => {
    const g = rushGame(['RR......'], 1, false);
    expect(g.rushMeter).toBe(0);
    run(g, 1, ['rush']);
    expect(g.rushing).toBe(false);
  });

  it('needs a full meter', () => {
    const g = rushGame(['RR......'], 0.5);
    run(g, 1, ['rush']);
    expect(g.rushing).toBe(false);
    expect(g.rushMeter).toBe(0.5);
  });

  it('3 in a row does not pop normally', () => {
    const g = rushGame(['RR......'], 0);
    run(g, 1, ['left']);
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    expect(ev.some((e) => e.type === 'pop')).toBe(false);
  });

  it('during a Rush, 3 in a row pops, scores double, and the meter is spent', () => {
    const g = rushGame(['RR......'], 1);
    const start = run(g, 1, ['rush']);
    expect(start.some((e) => e.type === 'rushStart')).toBe(true);
    expect(g.rushing).toBe(true);
    expect(g.rushMeter).toBe(0);
    run(g, 1, ['left']);
    run(g, 1, ['hard', 'hard']);
    const pop = untilFalling(g).find((e) => e.type === 'pop') as { cells: unknown[] } | undefined;
    expect(pop?.cells).toHaveLength(3);
    // two Jellies pop: 10 then 20 (× the speed's multiplier), doubled by the Rush
    expect(g.score).toBe((JELLY_POINTS + JELLY_POINTS * 2) * SPEEDS.low.scoreMult * 2);
  });

  /** Soft-drop the Drop until it touches down, then count the frames until it sets (the lock event). */
  function framesToLock(g: Game): number {
    for (let i = 0; i < 400 && !g.grounded; i++) g.step({ cmds: [], soft: true });
    expect(g.grounded).toBe(true);
    for (let n = 1; n < 400; n++) if (g.step().some((e) => e.type === 'lock')) return n;
    return -1;
  }

  it('during a Rush, a Drop resting where it lines up 3 sets after a short beat, not the full landing grace', () => {
    const g = rushGame(['RR......'], 1);
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    const n = framesToLock(g);
    expect(n).toBeLessThanOrEqual(RUSH_POP_LOCK_FRAMES);
    expect(n).toBeLessThan(lockDelayFrames(0) / 2);
    expect(untilFalling(g).find((e) => e.type === 'pop')).toBeDefined();
  });

  it('during a Rush, a Drop that would not pop keeps the full landing grace', () => {
    const g = rushGame(['......YY'], 1);
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    expect(framesToLock(g)).toBeGreaterThanOrEqual(lockDelayFrames(0) - 1);
  });

  it('outside a Rush, lining up 3 keeps the full landing grace (and does not pop)', () => {
    const g = rushGame(['RR......'], 0);
    run(g, 1, ['left']);
    expect(framesToLock(g)).toBeGreaterThanOrEqual(lockDelayFrames(0) - 1);
  });

  it('during a Rush, a hard drop that lines up 3 pops right away (no hard-drop grace)', () => {
    const g = rushGame(['RR......'], 1);
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    const ev = [...run(g, 1, ['hard']), ...run(g, 1)];
    expect(ev.some((e) => e.type === 'lock')).toBe(true);
  });

  it('during a Rush, sliding across a match restarts the short beat, so it only sets where it stops', () => {
    const g = rushGame(['RR......'], 1);
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    for (let i = 0; i < 400 && !g.grounded; i++) g.step({ cmds: [], soft: true });
    run(g, RUSH_POP_LOCK_FRAMES - 3);
    const ev = run(g, 1, ['right']);
    expect(ev.some((e) => e.type === 'lock')).toBe(false);
    // off the match now: back to the full grace
    expect(run(g, RUSH_POP_LOCK_FRAMES + 2).some((e) => e.type === 'lock')).toBe(false);
  });

  it('ends after 30 seconds', () => {
    expect(RUSH_FRAMES).toBe(30 * 60);
    const g = rushGame([], 1);
    run(g, 1, ['rush']);
    const ev = run(g, RUSH_FRAMES + 5);
    expect(ev.some((e) => e.type === 'rushEnd')).toBe(true);
    expect(g.rushing).toBe(false);
  });

  it('the clock stands still while nothing can be moved (pops, cascades), and runs again with the next Drop', () => {
    const g = rushGame(['RR......'], 1);
    run(g, 1, ['rush']);
    expect(g.rushClockRunning).toBe(true);
    run(g, 1, ['left']);
    const start = g.rushFrames;
    // the Drop lands on the RR and pops: from the lock until the next Drop, no Rush time passes
    run(g, 1, ['hard', 'hard']);
    let idle = 0;
    let ran = 0;
    for (let i = 0; i < 400 && (g.phase !== 'falling' || idle === 0); i++) {
      const was = g.rushFrames;
      const running = g.rushClockRunning;
      g.step();
      if (!running) {
        idle++;
        expect(g.rushFrames).toBe(was);
      } else ran++;
    }
    expect(idle).toBeGreaterThan(10); // a pop alone is 13 frames
    expect(g.phase).toBe('falling');
    expect(g.rushClockRunning).toBe(true);
    expect(start - g.rushFrames).toBe(ran + 1); // the frames it ran (and the frame of the hard drop)
    const before = g.rushFrames;
    run(g, 10);
    expect(g.rushFrames).toBe(before - 10);
  });

  it('pops fill the meter, and it says when it is full', () => {
    const g = rushGame(['RRR.....'], 0.95);
    run(g, 1, ['hard', 'hard']);
    const ev = untilFalling(g);
    expect(g.rushMeter).toBe(1);
    expect(ev.some((e) => e.type === 'rushReady')).toBe(true);
  });

  it('after a Rush ends, the meter recharges for 20 Drops', () => {
    const g = rushGame([], 1);
    run(g, 1, ['rush']);
    run(g, RUSH_FRAMES + 5);
    expect(g.rushing).toBe(false);
    expect(g.rushCooldown).toBe(RUSH_COOLDOWN_DROPS);
  });

  it('while recharging, pops do not fill the meter; each landed Drop counts down', () => {
    const g = rushGame(['RRR.....'], 0.5, true, 2);
    const ev = [...run(g, 1, ['hard', 'hard']), ...untilFalling(g)];
    expect(ev.some((e) => e.type === 'pop')).toBe(true);
    expect(g.rushMeter).toBe(0.5);
    expect(g.rushCooldown).toBe(1);
    expect(ev.some((e) => e.type === 'rushRecharged')).toBe(false);
  });

  it('the Drop that finishes the recharge can fill the meter with its own pop', () => {
    const g = rushGame(['RRR.....'], 0.5, true, 1);
    const ev = [...run(g, 1, ['hard', 'hard']), ...untilFalling(g)];
    expect(ev.some((e) => e.type === 'rushRecharged')).toBe(true);
    expect(g.rushCooldown).toBe(0);
    expect(g.rushMeter).toBeGreaterThan(0.5);
  });
});

describe('Sugar Crash and Sugar Shake', () => {
  function rushing(opts: { shake?: boolean; speed?: 'low' | 'med' | 'hi' } = {}) {
    const g = new Game({ level: 0, speed: opts.speed ?? 'low', seed: 1, board: boardWith(['R......B']), rush: true, rushMeter: 1, shake: opts.shake });
    g.step();
    run(g, 1, ['rush']);
    expect(g.rushing).toBe(true);
    return g;
  }

  it('pays the Rush out when it ends: pops² ÷ 5, times the speed', () => {
    const g = rushing({ speed: 'med' });
    g.rushPops = 12;
    const before = g.score;
    const ev = run(g, RUSH_FRAMES + 5);
    const crash = ev.find((e) => e.type === 'sugarCrash') as { pops: number; bonus: number } | undefined;
    expect(crash).toEqual({ type: 'sugarCrash', pops: 12, bonus: Math.round(CRASH_PER_POP2 * 144) * SPEEDS.med.scoreMult });
    expect(g.score - before).toBe(crash!.bonus);
    expect(g.rushPops).toBe(0);
  });

  it('clearing the level mid-Rush ends it and pays the Crash before the win', () => {
    // a loose half in the corner instead of the usual spare Jelly: popping RR clears the level
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['RR.....y']), scripted: [{ a: R, b: B }], rush: true, rushMeter: 1 });
    g.step();
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    const ev = run(g, 300, ['hard', 'hard']).map((e) => e.type);
    expect(g.phase).toBe('won');
    expect(ev.indexOf('sugarCrash')).toBeGreaterThan(-1);
    expect(ev.indexOf('sugarCrash')).toBeLessThan(ev.indexOf('won'));
    expect(g.score).toBe((JELLY_POINTS + JELLY_POINTS * 2) * 2 + Math.round(CRASH_PER_POP2 * 3 ** 2));
    expect(g.rushing).toBe(false);
  });

  it('tallies the level’s Rush ×2 extra and Crash for the result card (3.5+)', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['RR.....y']), scripted: [{ a: R, b: B }], rush: true, rushMeter: 1, par: 10 });
    g.step();
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    const ev = run(g, 300, ['hard', 'hard']);
    const crash = Math.round(CRASH_PER_POP2 * 3 ** 2);
    expect(ev.find((e) => e.type === 'levelBonus')).toMatchObject({ rushExtra: JELLY_POINTS + JELLY_POINTS * 2, crashBonus: crash, crashPops: 3, crashes: 1, rushLeft: false });
  });

  it('notes a full meter left unused when the level is cleared', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['RRR....y']), scripted: [{ a: R, b: B }], rush: true, rushMeter: 1, par: 10 });
    g.step();
    const ev = run(g, 400, ['hard']);
    expect(g.phase).toBe('won');
    expect(ev.find((e) => e.type === 'levelBonus')).toMatchObject({ rushExtra: 0, crashBonus: 0, crashes: 0, rushLeft: true });
  });

  it('caps the pops that count', () => {
    const g = rushing();
    g.rushPops = CRASH_MAX_POPS + 25;
    const ev = run(g, RUSH_FRAMES + 5);
    expect(ev.find((e) => e.type === 'sugarCrash')).toMatchObject({ bonus: Math.round(CRASH_PER_POP2 * CRASH_MAX_POPS ** 2) });
  });

  it('counts every cell popped during the Rush', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['rr.....B']), scripted: [{ a: R, b: B }], rush: true, rushMeter: 1 });
    g.step();
    run(g, 1, ['rush']);
    run(g, 1, ['left']);
    run(g, 1, ['hard', 'hard']);
    untilFalling(g);
    expect(g.rushPops).toBe(3);
  });

  it('a big Crash earns the Sugar Shake in Endless, and a small one does not', () => {
    const big = rushing({ shake: true });
    big.rushPops = SHAKE_MIN_POPS;
    expect(run(big, RUSH_FRAMES + 5).some((e) => e.type === 'shakeEarned')).toBe(true);
    expect(big.shakeHeld).toBe(true);
    const small = rushing({ shake: true });
    small.rushPops = SHAKE_MIN_POPS - 1;
    run(small, RUSH_FRAMES + 5);
    expect(small.shakeHeld).toBe(false);
  });

  it('is never earned without the Shake on (Journey, versus)', () => {
    const g = rushing();
    g.rushPops = 30;
    run(g, RUSH_FRAMES + 5);
    expect(g.shakeHeld).toBe(false);
  });

  // columns 3–4 stacked to the spawn row with halves that never make a run; a Jelly at the bottom-left
  const full = (): string[] => {
    const rows: string[] = [];
    for (let y = 15; y >= 0; y--) rows.push(y === 0 ? 'R..' + (y % 2 ? 'by' : 'yb') + '...' : '...' + (y % 2 ? 'by' : 'yb') + '...');
    return rows;
  };

  it('rescues an overflow once: loose halves from row 9 up melt away and play goes on', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(full()), rush: true, shake: true, shakeHeld: true });
    const ev = untilFalling(g);
    const shake = ev.find((e) => e.type === 'shake') as { cells: { y: number }[] } | undefined;
    expect(shake?.cells.length).toBe(2 * (16 - SHAKE_FROM_Y));
    expect(shake!.cells.every((c) => c.y >= SHAKE_FROM_Y)).toBe(true);
    expect(g.phase).toBe('falling');
    expect(g.shakeHeld).toBe(false);
    expect(g.shakeUsed).toBe(true);
    expect(g.board.get(3, SHAKE_FROM_Y - 1)).not.toBeNull();
    expect(g.board.get(3, SHAKE_FROM_Y)).toBeNull();
  });

  it('only once a run: a run that used its Shake cannot hold another', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(full()), rush: true, shake: true, shakeHeld: true, shakeUsed: true });
    untilFalling(g, 50);
    expect(g.phase).toBe('lost');
  });

  it('without a Shake, an overflow ends the game as before', () => {
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(full()), rush: true, shake: true });
    untilFalling(g, 50);
    expect(g.phase).toBe('lost');
  });

  it('survives a snapshot mid-Rush (pops so far) and with a Shake held', () => {
    const g = rushing({ shake: true });
    g.rushPops = SHAKE_MIN_POPS + 1;
    const r = Game.restore(g.snapshot())!;
    expect(r.rushPops).toBe(SHAKE_MIN_POPS + 1);
    expect(r.shakeEnabled).toBe(true);
    run(r, RUSH_FRAMES + 5);
    expect(r.shakeHeld).toBe(true);
    expect(Game.restore(r.snapshot())!.shakeHeld).toBe(true);
  });
});

describe('last-Jelly mercy (2.0+)', () => {
  const reds = Array.from({ length: 12 }, () => ({ a: R, b: R }));
  const lastYellow = (mercy: boolean, scripted = reds) => {
    // one yellow Jelly left, a loose red half in the corner (so no spare Jelly is added)
    const g = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['Y......r']), scripted, mercy });
    g.step();
    return g;
  };

  it('brings the missing color into view when none of the last Drops had it', () => {
    const g = lastYellow(true);
    expect(g.nextDrop).toEqual({ a: R, b: R }); // what was already showing never changes
    expect(g.afterNextDrop.a).toBe(Y);
    expect(g.mercies).toBe(1);
  });

  it('stays out of it when a recent Drop had the color, with more Jellies left, and when off', () => {
    expect(lastYellow(true, [{ a: R, b: R }, { a: R, b: Y }, ...reds]).mercies).toBe(0);
    expect(lastYellow(false).afterNextDrop).toEqual({ a: R, b: R });
    const many = new Game({ level: 0, speed: 'low', seed: 1, board: boardWith(['YYB....r', 'B.......']), scripted: reds, mercy: true });
    many.step();
    expect(many.mercies).toBe(0);
  });
});

describe('efficiency bonus (2.0+)', () => {
  const win = (par: number | boolean | undefined, rows = ['RRR....y'], speed: 'low' | 'hi' = 'low') => {
    const g = new Game({ level: 0, speed, seed: 1, board: boardWith(rows), scripted: [{ a: R, b: B }], par });
    g.step();
    const ev = run(g, 400, ['hard']);
    expect(g.phase).toBe('won');
    return { g, ev };
  };
  const jellyScore = JELLY_POINTS + JELLY_POINTS * 2 + JELLY_POINTS * 4;

  it('pays Drops under par and a clean jar, before the win', () => {
    const { g, ev } = win(10);
    const b = ev.find((e) => e.type === 'levelBonus');
    expect(b).toMatchObject({ drops: 1, par: 10, speedBonus: 9 * PAR_POINTS, clean: true, cleanBonus: CLEAN_POINTS });
    expect(ev.findIndex((e) => e.type === 'levelBonus')).toBeLessThan(ev.findIndex((e) => e.type === 'won'));
    expect(g.score).toBe(jellyScore + 9 * PAR_POINTS + CLEAN_POINTS);
  });

  it('scales with speed, caps, and needs a clean jar for the clean bonus', () => {
    const fast = win(10_000, ['RRR....y'], 'hi').g;
    expect(fast.score).toBe(jellyScore * 3 + PAR_CAP * 3 + CLEAN_POINTS * 3);
    const messy = win(1, ['RRR....y', 'bybyby.b', 'ybybyb.y']).ev.find((e) => e.type === 'levelBonus');
    expect(messy).toMatchObject({ speedBonus: 0, clean: false, cleanBonus: 0 });
  });

  it('Endless par comes from the Jelly count; no par, no bonus (versus)', () => {
    expect(endlessPar(4)).toBe(Math.round(PAR_BASE + PAR_PER_JELLY * 4));
    expect(new Game({ level: 0, speed: 'low', seed: 1, par: true }).par).toBe(endlessPar(4));
    const { g, ev } = win(undefined);
    expect(ev.some((e) => e.type === 'levelBonus')).toBe(false);
    expect(g.score).toBe(jellyScore);
  });
});
