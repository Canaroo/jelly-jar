import { describe, expect, it } from 'vitest';
import { applyDiff, diffBoard, type Store } from '../src/net/beatenDiff';
import type { StageRow } from '../src/net/leaderboard';

const row = (uid: string, score: number, name = uid): StageRow => ({ uid, name, score, stars: 3, mine: uid === 'me', at: 0 });
const store = (): Store => ({ since: 0, checked: 0, snaps: {}, alerts: {}, yanked: [], revenge: {} });

describe('beaten-score alerts: diffBoard', () => {
  it('first look is a quiet baseline', () => {
    const d = diffBoard(undefined, [row('dad', 600), row('me', 550)], 'me')!;
    expect(d.snap).toEqual({ my: 550, rank: 2, above: ['dad'] });
    expect(d.passers).toEqual([]);
  });

  it('not on the board: nothing to track', () => {
    expect(diffBoard(undefined, [row('dad', 600)], 'me')).toBeNull();
  });

  it('someone new above you has passed you', () => {
    const d = diffBoard({ my: 550, rank: 1, above: [] }, [row('dad', 600), row('me', 550)], 'me')!;
    expect(d.passers.map((r) => r.uid)).toEqual(['dad']);
    expect(d.snap.rank).toBe(2);
  });

  it('someone already above you improving is not a new pass', () => {
    const d = diffBoard({ my: 550, rank: 2, above: ['dad'] }, [row('dad', 900), row('me', 550)], 'me')!;
    expect(d.passers).toEqual([]);
  });

  it('a tie is not a pass', () => {
    const d = diffBoard({ my: 550, rank: 1, above: [] }, [row('me', 550), row('dad', 550)], 'me')!;
    expect(d.passers).toEqual([]);
    expect(d.snap.rank).toBe(1);
  });

  it('a better best on this device (not posted yet) still counts', () => {
    const d = diffBoard({ my: 550, rank: 1, above: [] }, [row('dad', 600), row('me', 550)], 'me', 700)!;
    expect(d.passers).toEqual([]);
    expect(d.snap).toEqual({ my: 700, rank: 1, above: [] });
  });
});

describe('beaten-score alerts: applyDiff', () => {
  it('losing #1 makes a crown alert', () => {
    const s = store();
    s.snaps['1-1'] = { my: 550, rank: 1, above: [] };
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('dad', 600, 'Dad'), row('me', 550)], 'me')!, 5);
    expect(s.alerts['1-1']).toMatchObject({ rival: 'Dad', rivalScore: 600, my: 550, before: 1, after: 2, crown: true, more: 0, seen: false });
  });

  it('two players passing you: one alert, best rival, "+1 more"', () => {
    const s = store();
    s.snaps['1-1'] = { my: 550, rank: 1, above: [] };
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('sam', 800, 'Sam'), row('dad', 600, 'Dad'), row('me', 550)], 'me')!);
    expect(s.alerts['1-1']).toMatchObject({ rival: 'Sam', rivalScore: 800, more: 1, after: 3, crown: true });
  });

  it('passed again later: the alert grows and stays unseen', () => {
    const s = store();
    s.snaps['1-1'] = { my: 550, rank: 2, above: ['dad'] };
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('dad', 600, 'Dad'), row('nic', 580, 'Nicole'), row('me', 550)], 'me')!);
    expect(s.alerts['1-1']).toMatchObject({ rival: 'Nicole', before: 2, after: 3, crown: false });
    s.alerts['1-1'].seen = true;
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('sam', 900, 'Sam'), row('dad', 600, 'Dad'), row('nic', 580), row('me', 550)], 'me')!);
    expect(s.alerts['1-1']).toMatchObject({ rival: 'Sam', rivalScore: 900, more: 1, before: 2, after: 4, seen: false });
  });

  it('taking it back clears the alert, yanks the flag and records a revenge', () => {
    const s = store();
    s.snaps['1-1'] = { my: 550, rank: 1, above: [] };
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('dad', 600, 'Dad'), row('me', 550)], 'me')!);
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('me', 650), row('dad', 600, 'Dad')], 'me')!);
    expect(s.alerts['1-1']).toBeUndefined();
    expect(s.yanked).toEqual(['1-1']);
    expect(s.revenge['1-1']).toMatchObject({ rival: 'Dad', crown: true });
  });

  it('climbing part of the way back keeps the flag', () => {
    const s = store();
    s.snaps['1-1'] = { my: 550, rank: 1, above: [] };
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('sam', 800), row('dad', 600), row('me', 550)], 'me')!);
    applyDiff(s, '1-1', diffBoard(s.snaps['1-1'], [row('sam', 800), row('me', 700), row('dad', 600)], 'me')!);
    expect(s.alerts['1-1']).toMatchObject({ before: 1, after: 2, my: 700 });
    expect(s.yanked).toEqual([]);
  });
});

describe('beaten-score alerts: Endless boards (several runs per player, top 10 only)', () => {
  const run = (uid: string, score: number) => ({ uid, name: uid, score, mine: uid === 'me' });
  const K = 'e:med:all';

  it('your place counts every run above you; each player is one name', () => {
    const d = diffBoard(undefined, [run('dad', 900), run('dad', 800), run('me', 700), run('me', 500)], 'me')!;
    expect(d.snap).toEqual({ my: 700, rank: 3, above: ['dad'] });
  });

  it('a second run by someone already above you is not a pass, but you drop a place', () => {
    const d = diffBoard({ my: 700, rank: 2, above: ['dad'] }, [run('dad', 900), run('dad', 800), run('me', 700)], 'me')!;
    expect(d.passers).toEqual([]);
    expect(d.snap.rank).toBe(3);
  });

  it('a new player passing you is one passer, at their best run', () => {
    const d = diffBoard({ my: 700, rank: 1, above: [] }, [run('sam', 1000), run('sam', 750), run('me', 700)], 'me')!;
    expect(d.passers.map((r) => [r.uid, r.score])).toEqual([['sam', 1000]]);
  });

  it('a pass in the top 10 alerts', () => {
    const s = store();
    s.snaps[K] = { my: 700, rank: 10, above: [] };
    applyDiff(s, K, diffBoard(s.snaps[K], [run('sam', 800), run('me', 700)], 'me')!, 1, 10);
    expect(s.alerts[K]).toMatchObject({ rival: 'sam', before: 10, crown: false });
  });

  it('below the top 10, a pass is quiet (the snapshot still moves on)', () => {
    const s = store();
    s.snaps[K] = { my: 700, rank: 11, above: [] };
    applyDiff(s, K, diffBoard(s.snaps[K], [run('sam', 800), run('me', 700)], 'me')!, 1, 10);
    expect(s.alerts[K]).toBeUndefined();
    expect(s.snaps[K].above).toEqual(['sam']);
  });

  it('after being off the board, coming on is a baseline, not a flood of passes', () => {
    const d = diffBoard({ my: 0, rank: 999, above: [], off: true }, [run('dad', 900), run('me', 700)], 'me')!;
    expect(d.passers).toEqual([]);
  });
});
