import type { StageRow } from './leaderboard';

/** The pure part of the beaten-score alerts (2.7+): comparing a board with the last snapshot. See beaten.ts. */

export interface Snap {
  /** Your score on the board when it was taken. */
  my: number;
  /** Your place then (1 = top). */
  rank: number;
  /** Who was above you then. */
  above: string[];
}

export interface BeatenAlert {
  stage: string;
  /** The best of the players who passed you, as their board shows now. */
  rival: string;
  rivalScore: number;
  /** How many others passed you on this stage too. */
  more: number;
  /** Your score, and your place before and after being passed. */
  my: number;
  before: number;
  after: number;
  /** You were #1 and aren't any more. */
  crown: boolean;
  /** Seen on the "While you were away" card. */
  seen: boolean;
  /** When it was spotted (device time). */
  at: number;
}

export interface Store {
  /** Newest post time seen (server time, ms): the next check asks for posts after it. null: never checked. */
  since: number | null;
  /** When this device last checked (device time). */
  checked: number;
  snaps: Record<string, Snap>;
  alerts: Record<string, BeatenAlert>;
  /** Stages whose flag should be pulled out the next time the map shows. */
  yanked: string[];
  /** Stages taken back by a new best, for the result card's cheer (cleared as it's read). */
  revenge: Record<string, { rival: string; crown: boolean; at?: number }>;
}

// ------------------------------------------------------------------------------------------------ the diff

export interface Diff {
  snap: Snap;
  /** Players above you now who weren't before (best first). Empty on a first snapshot. */
  passers: StageRow[];
}

/**
 * Compare a stage's board with the last snapshot. `me` is this player's id; `localBest` is their best on this device
 * (it can be ahead of the board while a post waits for a name: nobody below it counts as passing). Returns null when
 * you're not on the board (nothing to track).
 */
export function diffBoard(prev: Snap | undefined, rows: StageRow[], me: string, localBest = 0): Diff | null {
  const mine = rows.find((r) => r.uid === me || r.mine);
  if (!mine) return null;
  const my = Math.max(mine.score, localBest);
  const above = rows.filter((r) => r !== mine && r.uid !== me && r.score > my).sort((a, b) => b.score - a.score);
  const snap: Snap = { my, rank: above.length + 1, above: above.map((r) => r.uid) };
  if (!prev) return { snap, passers: [] };
  const was = new Set(prev.above);
  return { snap, passers: above.filter((r) => !was.has(r.uid)) };
}

/** Fold a diff into the stage's alert: a new one, a bigger one, or a cleared one ("yanked"). */
export function applyDiff(s: Store, stage: string, d: Diff, now = Date.now()): void {
  const prev = s.snaps[stage];
  s.snaps[stage] = d.snap;
  const a = s.alerts[stage];
  if (d.passers.length) {
    const best = d.passers[0];
    if (a) {
      // passed again: keep where you were before it all started; the rival shown is whoever's on top of you now
      const top = !a || best.score >= a.rivalScore ? best : null;
      s.alerts[stage] = { ...a, rival: top?.name ?? a.rival, rivalScore: top?.score ?? a.rivalScore, more: a.more + d.passers.length, my: d.snap.my, after: d.snap.rank, seen: false, at: now };
    } else {
      const before = prev?.rank ?? 1;
      s.alerts[stage] = { stage, rival: best.name, rivalScore: best.score, more: d.passers.length - 1, my: d.snap.my, before, after: d.snap.rank, crown: before === 1, seen: false, at: now };
    }
  } else if (a && d.snap.rank <= a.before) {
    // back where you were (or better): the flag comes out
    delete s.alerts[stage];
    if (!s.yanked.includes(stage)) s.yanked.push(stage);
    if (d.snap.my > a.my) s.revenge[stage] = { rival: a.rival, crown: a.crown, at: now };
  } else if (a) {
    s.alerts[stage] = { ...a, my: d.snap.my, after: d.snap.rank };
  }
}

