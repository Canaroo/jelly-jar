/**
 * The pure part of the beaten-score alerts (2.7+ Journey, 2.8+ Endless): comparing a board with the last snapshot.
 * See beaten.ts. A board is a Journey stage's (key "1-3": one row per player) or an Endless board's (key
 * "e:med:all" or "e:med:w2950" for a week: one row per run, so a player can be on it several times).
 */

/** What the diff needs of a board row (a Journey stage best, or an Endless run). */
export interface BoardRow {
  uid: string;
  name: string;
  score: number;
  mine: boolean;
}

export interface Snap {
  /** Your score on the board when it was taken. */
  my: number;
  /** Your place then (1 = top). */
  rank: number;
  /** Who was above you then. */
  above: string[];
  /** You weren't on the board when it was read (a placeholder, so it isn't read again just to find that out). */
  off?: boolean;
}

export interface BeatenAlert {
  /** The board: a Journey stage ("1-3"), or an Endless board ("e:med:all", "e:med:w2950"). */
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
  /** Players above you now who weren't before (best first, once each). Empty on a first snapshot. */
  passers: BoardRow[];
}

/**
 * Compare a stage's board with the last snapshot. `me` is this player's id; `localBest` is their best on this device
 * (it can be ahead of the board while a post waits for a name: nobody below it counts as passing). Returns null when
 * you're not on the board (nothing to track).
 */
export function diffBoard(prev: Snap | undefined, rows: BoardRow[], me: string, localBest = 0): Diff | null {
  const isMe = (r: BoardRow) => r.uid === me || r.mine;
  const mine = rows.filter(isMe);
  if (!mine.length) return null;
  const my = Math.max(localBest, ...mine.map((r) => r.score));
  // your place is the board's: every row above you counts (on Endless, two runs of one player are two places)
  const aboveRows = rows.filter((r) => !isMe(r) && r.score > my).sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const above = aboveRows.filter((r) => !seen.has(r.uid) && !!seen.add(r.uid)); // each player once, at their best
  const snap: Snap = { my, rank: aboveRows.length + 1, above: above.map((r) => r.uid) };
  if (!prev || prev.off) return { snap, passers: [] };
  const was = new Set(prev.above);
  return { snap, passers: above.filter((r) => !was.has(r.uid)) };
}

/**
 * Fold a diff into the board's alert: a new one, a bigger one, or a cleared one ("yanked"). `maxRank`: only a pass
 * that pushes you down from this place or better starts an alert (Endless: the top 10).
 */
export function applyDiff(s: Store, stage: string, d: Diff, now = Date.now(), maxRank = Infinity): void {
  const prev = s.snaps[stage];
  s.snaps[stage] = d.snap;
  const a = s.alerts[stage];
  if (d.passers.length) {
    const best = d.passers[0];
    if (a) {
      // passed again: keep where you were before it all started; the rival shown is whoever's on top of you now
      const top = !a || best.score >= a.rivalScore ? best : null;
      s.alerts[stage] = { ...a, rival: top?.name ?? a.rival, rivalScore: top?.score ?? a.rivalScore, more: a.more + d.passers.length, my: d.snap.my, after: d.snap.rank, seen: false, at: now };
    } else if ((prev?.rank ?? 1) <= maxRank) {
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

