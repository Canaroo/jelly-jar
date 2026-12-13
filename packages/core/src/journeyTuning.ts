/**
 * Journey stage seeds and star targets, written by sim/journey.sim.ts (a bot plays every stage).
 * Regenerate after a change to scoring, timings or level generation:
 *   rm -f packages/core/sim/journey-results.jsonl
 *   JSTAGES=0-29 npx vitest run --config packages/core/sim/vitest.config.ts journey -t journey-play   (ranges run in parallel)
 *   npx vitest run --config packages/core/sim/vitest.config.ts journey -t journey-write --silent=false
 */
export const JOURNEY_TUNING: readonly { seed: number; two: number; three: number }[] = [
  { seed: 4868608, two: 60, three: 90 }, // 1-1: bot 40, slower bot 40
  { seed: 4868709, two: 110, three: 170 }, // 1-2: bot 80, slower bot 80
  { seed: 4868810, two: 250, three: 470 }, // 1-3 (Sugar to start): bot 559, slower bot 559
  { seed: 4868932, two: 280, three: 530 }, // 2-1: bot 631, slower bot 631
  { seed: 4869012, two: 520, three: 990 }, // 2-2: bot 1173, slower bot 1060
  { seed: 4869134, two: 540, three: 1000 }, // 2-3 (Twin towers): bot 1209, slower bot 1209
  { seed: 4869214, two: 410, three: 780 }, // 3-1: bot 919, slower bot 919
  { seed: 4869329, two: 440, three: 700 }, // 3-2: bot 680, slower bot 680
  { seed: 4869416, two: 950, three: 1800 }, // 3-3 (Solid Drops): bot 2132, slower bot 2735
  { seed: 4869566, two: 2300, three: 4300 }, // 4-1: bot 5112, slower bot 5254
  { seed: 4869618, two: 4300, three: 8100 }, // 4-2: bot 9570, slower bot -1
  { seed: 4869726, two: 2900, three: 5500 }, // 4-3 (Fizz tower): bot 6584, slower bot -1
  { seed: 4869820, two: 4200, three: 8000 }, // 5-1: bot 9428, slower bot -1
  { seed: 4869921, two: 8100, three: 15000 }, // 5-2: bot 18126, slower bot -1
  { seed: 4870036, two: 2500, three: 4700 }, // 5-3 (Checkerboard): bot 5598, slower bot -1
  { seed: 4870228, two: 5600, three: 10000 }, // 6-1: bot 12558, slower bot -1
  { seed: 4870308, two: 5000, three: 9500 }, // 6-2: bot 11226, slower bot -1
  { seed: 4870451, two: 9700, three: 18000 }, // 6-3 (Speed up): bot 21717, slower bot -1
  { seed: 4870426, two: 5700, three: 10000 }, // 7-1: bot 12878, slower bot -1
  { seed: 4870534, two: 9600, three: 18000 }, // 7-2: bot 21462, slower bot -1
  { seed: 4870628, two: 3000, three: 5600 }, // 7-3 (Sweetheart): bot 6704, slower bot -1
  { seed: 4870757, two: 15000, three: 29000 }, // 8-1: bot 34863, slower bot -1
  { seed: 4870949, two: 9400, three: 17000 }, // 8-2: bot 21093, slower bot -1
  { seed: 4871015, two: 13000, three: 25000 }, // 8-3 (Solid and speedy): bot 29949, slower bot -1
  { seed: 4871123, two: 7400, three: 14000 }, // 9-1: bot 16584, slower bot -1
  { seed: 4871154, two: 16000, three: 31000 }, // 9-2: bot 36750, slower bot -1
  { seed: 4871276, two: 9600, three: 18000 }, // 9-3 (Midnight tower): bot 21540, slower bot -1
  { seed: 4871349, two: 18000, three: 34000 }, // 10-1: bot 40635, slower bot -1
  { seed: 4871436, two: 10000, three: 20000 }, // 10-2: bot 23847, slower bot -1
  { seed: 4871544, two: 11000, three: 22000 }, // 10-3 (Grand finale): bot 26253, slower bot -1
];
