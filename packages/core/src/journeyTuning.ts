/**
 * Journey stage seeds and star targets, written by sim/journey.sim.ts (a bot plays every stage).
 * Regenerate after a change to scoring, timings or level generation:
 *   rm -f packages/core/sim/journey-results.jsonl
 *   JSTAGES=0-29 npx vitest run --config packages/core/sim/vitest.config.ts journey -t journey-play   (ranges run in parallel)
 *   npx vitest run --config packages/core/sim/vitest.config.ts journey -t journey-write --silent=false
 */
export const JOURNEY_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [
  { seed: 4868608, par: 12, two: 60, three: 90 }, // 1-1: bot 40 + bonus 60 in 9 Drops
  { seed: 4868709, par: 43, two: 120, three: 230 }, // 1-2: bot 80 + bonus 200 in 33 Drops
  { seed: 4868810, par: 20, two: 290, three: 560 }, // 1-3 (Sugar to start): bot 559 + bonus 100 in 15 Drops
  { seed: 4868932, par: 81, two: 450, three: 850 }, // 2-1: bot 631 + bonus 380 in 62 Drops
  { seed: 4869012, par: 87, two: 700, three: 1300 }, // 2-2: bot 1173 + bonus 400 in 67 Drops
  { seed: 4869134, par: 94, two: 740, three: 1400 }, // 2-3 (Dueling Peaks): bot 1209 + bonus 440 in 72 Drops
  { seed: 4869214, par: 83, two: 580, three: 1100 }, // 3-1: bot 919 + bonus 380 in 64 Drops
  { seed: 4869329, par: 75, two: 450, three: 860 }, // 3-2: bot 680 + bonus 340 in 58 Drops
  { seed: 4869416, par: 81, two: 1100, three: 2100 }, // 3-3 (Solid Drops): bot 2132 + bonus 380 in 62 Drops
  { seed: 4869566, par: 48, two: 2400, three: 4700 }, // 4-1: bot 5112 + bonus 440 in 37 Drops
  { seed: 4869618, par: 124, two: 4800, three: 9100 }, // 4-2: bot 9570 + bonus 1160 in 95 Drops
  { seed: 4869726, par: 75, two: 3200, three: 6100 }, // 4-3 (Fizz tower): bot 6584 + bonus 680 in 58 Drops
  { seed: 4869820, par: 200, two: 5000, three: 9500 }, // 5-1: bot 9428 + bonus 1840 in 154 Drops
  { seed: 4869921, par: 343, two: 9500, three: 18000 }, // 5-2: bot 18126 + bonus 3160 in 264 Drops
  { seed: 4870036, par: 75, two: 2800, three: 5300 }, // 5-3 (Checkerboard): bot 5598 + bonus 680 in 58 Drops
  { seed: 4870228, par: 156, two: 6200, three: 11000 }, // 6-1: bot 12558 + bonus 1440 in 120 Drops
  { seed: 4870308, par: 191, two: 5800, three: 11000 }, // 6-2: bot 11226 + bonus 1760 in 147 Drops
  { seed: 4870451, par: 168, two: 10000, three: 20000 }, // 6-3 (Speed up): bot 21717 + bonus 2340 in 129 Drops
  { seed: 4870426, par: 187, two: 6500, three: 12000 }, // 7-1: bot 12878 + bonus 1720 in 144 Drops
  { seed: 4870534, par: 196, two: 10000, three: 19000 }, // 7-2: bot 21462 + bonus 1800 in 151 Drops
  { seed: 4870628, par: 53, two: 3200, three: 6100 }, // 7-3 (Sweetheart): bot 6704 + bonus 480 in 41 Drops
  { seed: 4870757, par: 316, two: 17000, three: 33000 }, // 8-1: bot 34863 + bonus 4380 in 243 Drops
  { seed: 4870949, par: 308, two: 11000, three: 21000 }, // 8-2: bot 21093 + bonus 4260 in 237 Drops
  { seed: 4871015, par: 209, two: 14000, three: 27000 }, // 8-3 (Solid and speedy): bot 29949 + bonus 2880 in 161 Drops
  { seed: 4871123, par: 176, two: 8500, three: 16000 }, // 9-1: bot 16584 + bonus 2460 in 135 Drops
  { seed: 4871154, par: 326, two: 16000, three: 31000 }, // 9-2: bot 32631 + bonus 4500 in 251 Drops
  { seed: 4871276, par: 416, two: 12000, three: 23000 }, // 9-3 (Midnight tower): bot 21540 + bonus 5760 in 320 Drops
  { seed: 4871349, par: 304, two: 20000, three: 38000 }, // 10-1: bot 40635 + bonus 4200 in 234 Drops
  { seed: 4871478, par: 397, two: 13000, three: 25000 }, // 10-2: bot 24393 + bonus 5520 in 305 Drops
  { seed: 4871544, par: 358, two: 14000, three: 26000 }, // 10-3 (Grand finale): bot 26253 + bonus 4980 in 275 Drops
];
