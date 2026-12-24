/**
 * Star targets set by hand from what real players score (3.36), by stage key. They replace the bot's targets in
 * journeyTuning.ts, and live apart from it so that running the tuning sims again can't undo them.
 *
 * All 55 stages were checked against the world boards and 32 bot runs each (think 30-60, Rush early and late). These
 * 15 had a ★★★ no player had reached; one out of reach also keeps R-5 (all 150 stars) shut. Where ★★★ was beaten,
 * the target stayed. The rule: ★★★ is the higher of 90% of the best player's score and 70% of the bot's median win
 * (the best player got 73% or more on every stage from World 5 up where they had ★★★); ★★ is 45/85 of ★★★. Both
 * round down to two figures.
 */
export const STAR_TARGETS: Readonly<Record<string, readonly [two: number, three: number]>> = {
  '5-2': [6300, 12000], // 5-3: was 9500/18000, best player 13466, bot 15280
  '5-5': [5200, 10000], // 5-4: was 6300/12000, best player 11146, bot 12991
  '7-4': [6800, 13000], // 7-2: was 8000/15000, best player 12786, bot 18960
  '8-1': [11000, 22000], // 8-1: was 17000/33000, best player 25395, bot 31890
  '8-2': [9000, 17000], // 8-3: was 11000/21000, best player 19041, bot 22620
  '9-1': [6300, 12000], // 9-1: was 8500/16000, best player 12309, bot 18074 (4 wins of 32)
  '9-4': [10000, 20000], // 9-2: was 12000/24000, best player 22452, bot 24597
  '9-2': [13000, 25000], // 9-3: was 16000/31000, best player 28308, bot 35166 (6 wins)
  '9-5': [13000, 25000], // 9-4: was 16000/30000, best player 28452, bot 34599 (4 wins)
  '9-3': [7400, 14000], // 9-5: was 12000/23000, best player 12036, bot 20070
  '10-1': [14000, 27000], // 10-1: was 20000/38000, best player 22203, bot 38588
  '10-4': [11000, 21000], // 10-2: was 14000/26000, best player 14499, bot 30094
  '10-2': [10000, 19000], // 10-3: was 13000/25000, best player 17955, bot 27243 (6 wins)
  '10-3': [10000, 19000], // 10-5: was 14000/26000, best player 21228, bot 24420
  'R-3': [5800, 11000], // R-3: was 6700/12000, best player 11307, bot 17130
};
