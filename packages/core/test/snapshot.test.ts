import { describe, expect, it } from 'vitest';
import { Board, Game, Rng, type Cmd, type FrameInput, type GameEvent } from '../src';

/** Erratic but repeatable inputs: the same seed gives the same list. */
function inputs(seed: number, n: number): FrameInput[] {
  const rng = new Rng(seed);
  const out: FrameInput[] = [];
  for (let i = 0; i < n; i++) {
    const cmds: Cmd[] = [];
    const r = rng.next();
    if (r < 0.08) cmds.push('left');
    else if (r < 0.16) cmds.push('right');
    else if (r < 0.22) cmds.push('cw');
    else if (r < 0.235) cmds.push('hard');
    else if (r < 0.245) cmds.push('rush');
    out.push({ cmds, soft: rng.next() < 0.15 });
  }
  return out;
}

/**
 * Plays `script` from the start, saving every `every` frames. Then, from each save, a restored game
 * (through JSON, as stored on the phone) replays the rest and must end identical, event for event.
 */
function checkEverySave(make: () => Game, script: FrameInput[], every: number): number {
  const a = make();
  const saves: { at: number; snap: string; events: GameEvent[][] }[] = [];
  const events: GameEvent[][] = [];
  for (let i = 0; i < script.length; i++) {
    if (i % every === 0) saves.push({ at: i, snap: JSON.stringify(a.snapshot()), events: [] });
    events.push(a.step(script[i]).map((e) => ({ ...e })));
  }
  const end = a.snapshot();
  for (const s of saves) {
    const b = Game.restore(JSON.parse(s.snap));
    expect(b, `save at frame ${s.at}`).not.toBeNull();
    for (let i = s.at; i < script.length; i++) expect(b!.step(script[i]), `frame ${i} after a save at ${s.at}`).toEqual(events[i]);
    expect(b!.snapshot()).toEqual(end);
  }
  return saves.length;
}

describe('saved games (snapshot / restore)', () => {
  it('a restored game carries on exactly like the original, wherever it was saved', () => {
    for (const level of [0, 4, 6, 9, 12, 19]) {
      const script = inputs(99 + level, 1500);
      const n = checkEverySave(
        () => new Game({ level, speed: 'low', seed: 1234 + level, rush: true, rushMeter: 1, toon: ['tick', 'copy'] }),
        script,
        20,
      );
      expect(n).toBe(75);
    }
    // six levels x 75 restores x up to 1,500 frames: 5-8 s on a slow machine, so it gets more than the 5 s default
  }, 30_000);

  it('a save in the middle of a Toon Blob going off carries on the same', () => {
    for (const kind of ['boom', 'zap', 'slick', 'squish', 'tick', 'copy'] as const) {
      const make = () => {
        const b = Board.fromRows(['.......B', 'B.R.Y...', 'RYB.B.RR', '.RRR..YB']);
        b.set(0, 0, { kind: 'half', color: 0, link: null, toon: kind });
        return new Game({ level: 5, speed: 'low', seed: 3, board: b, rush: true, rushMeter: 0.2, toon: [kind, 'boom'] });
      };
      // the blob goes off in the opening settle; save every 7 frames through it and the Drops after
      const script = inputs(5, 700);
      checkEverySave(make, script, 7);
      const g = make();
      const seen = script.slice(0, 200).flatMap((f) => g.step(f).map((e) => e.type));
      expect(seen).toContain('toonFire');
    }
  });

  it('keeps the upcoming Drops, Sugar Rush and Toon Blobs', () => {
    const a = new Game({ level: 6, speed: 'hi', seed: 7, rush: true, rushMeter: 0.4, toon: ['squish', 'boom'] });
    for (const f of inputs(3, 300)) a.step(f);
    const b = Game.restore(a.snapshot())!;
    expect(b.nextDrop).toEqual(a.nextDrop);
    expect(b.rushMeter).toBe(a.rushMeter);
    expect(b.toonKinds).toEqual(['squish', 'boom']);
    expect(b.level).toBe(6);
    expect(b.speed).toBe('hi');
    expect(b.score).toBe(a.score);
    expect(b.board.cells).toEqual(a.board.cells);
    expect(b.board.cells).not.toBe(a.board.cells);
  });

  it('refuses a save it cannot read', () => {
    const snap = new Game({ level: 0, speed: 'low', seed: 1 }).snapshot();
    expect(Game.restore({ ...snap, v: 999 })).toBeNull();
    expect(Game.restore({ ...snap, cells: [] })).toBeNull();
    expect(Game.restore(null as never)).toBeNull();
  });
});
