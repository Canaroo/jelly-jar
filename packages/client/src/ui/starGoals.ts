/** What each star takes, for the card before a Journey stage (4.2+). No DOM here, so it can be tested. */

export interface StarGoal {
  stars: 1 | 2 | 3;
  /** What it takes: clearing the jar, or a score. */
  text: string;
  got: boolean;
}

const n = (v: number) => v.toLocaleString('en-US');

/** `par`: ★★★ takes its score within this many Drops too (the Candy Kitchen, 4.7+). */
export function starGoals(targets: readonly [number, number], have: number, par = 0): StarGoal[] {
  return ([1, 2, 3] as const).map((stars) => ({ stars, text: stars === 1 ? 'Clear it' : `${n(targets[stars - 2])}${par && stars === 3 ? ` in ${par} Drops` : ''}`, got: have >= stars }));
}

/** How your best compares: what the next star still takes. Empty on a stage you haven't cleared. */
export function bestLine(targets: readonly [number, number], best: { score: number; stars: number } | undefined, par = 0): string {
  if (!best || best.stars < 1) return '';
  if (best.stars >= 3) return `Your best: ${n(best.score)}. All 3 stars!`;
  const next = best.stars === 1 ? 0 : 1;
  if (par && next === 1) return best.score >= targets[1] ? `Your best: ${n(best.score)}. Now do it in ${par} Drops for ★★★` : `Your best: ${n(best.score)}. ★★★ takes ${n(targets[1])} in ${par} Drops`;
  return `Your best: ${n(best.score)}. ${n(Math.max(1, targets[next] - best.score))} more for ${'★'.repeat(next + 2)}`;
}
