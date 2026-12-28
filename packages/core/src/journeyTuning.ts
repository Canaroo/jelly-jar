/**
 * Journey stage seeds and star targets, written by sim/journey.sim.ts (a bot plays every stage).
 * JOURNEY_TUNING is the 30 stages of the three-a-world Journey, by their old number (0 = 1-1 … 29 = 10-3), kept as they
 * were when 3.24 added two stages a world (John's call: their star targets stay; 3.36 lowered some, for these and the added stages, in starTargets.ts, which wins over this file). JOURNEY_TUNING_ADDED is those 20 added
 * stages, world by world (each world's x-2, then its x-4); only these are re-run by default.
 * Regenerate after a change to scoring, timings or level generation:
 *   rm -f packages/core/sim/journey-results.jsonl
 *   JSTAGES=0-49 npx vitest run --config packages/core/sim/vitest.config.ts journey -t journey-play   (ranges run in parallel)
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

/** Rainbow Ribbon's 5 stages, R-1 to R-5 (3.33+), written by sim/rainbow.sim.ts. */
export const RAINBOW_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [
  { seed: 7700001, par: 202, two: 7100, three: 13000 }, // R-1: bot 13005 + bonus 2820 in 155 Drops
  { seed: 7700002, par: 99, two: 5300, three: 10000 }, // R-2: bot 10440 + bonus 1380 in 76 Drops
  { seed: 7999750, par: 155, two: 6700, three: 12000 }, // R-3: bot 12903 + bonus 2160 in 119 Drops
  { seed: 7999881, par: 59, two: 6800, three: 12000 }, // R-4: bot 12942 + bonus 2340 in 45 Drops
  { seed: 8000026, par: 286, two: 11000, three: 22000 }, // R-5: bot 21951 + bonus 3960 in 220 Drops
];

/** The 20 stages added in 3.24: world 1's x-2 and x-4, then world 2's, and so on. */
export const JOURNEY_TUNING_ADDED: readonly { seed: number; par: number; two: number; three: number }[] = [
  { seed: 5921280, par: 40, two: 100, three: 200 }, // 1-2 (key 1-4): bot 60 + bonus 180 in 31 Drops
  { seed: 5921381, par: 74, two: 190, three: 370 }, // 1-4 (key 1-5): bot 100 + bonus 340 in 57 Drops
  { seed: 5921482, par: 74, two: 640, three: 1200 }, // 2-2 (key 2-4): bot 1095 + bonus 340 in 57 Drops
  { seed: 5921583, par: 72, two: 920, three: 1700 }, // 2-4 (key 2-5): bot 1724 + bonus 340 in 55 Drops
  { seed: 5921684, par: 73, two: 1700, three: 3300 }, // 3-2 (key 3-4): bot 3625 + bonus 340 in 56 Drops
  { seed: 5921785, par: 68, two: 850, three: 1600 }, // 3-4 (key 3-5): bot 1570 + bonus 320 in 52 Drops
  { seed: 5921886, par: 164, two: 3500, three: 6600 }, // 4-2 (key 4-4): bot 6312 + bonus 1520 in 126 Drops
  { seed: 5921987, par: 140, two: 4300, three: 8100 }, // 4-4 (key 4-5): bot 8290 + bonus 1280 in 108 Drops
  { seed: 5923401, par: 151, two: 4700, three: 8900 }, // 5-2 (key 5-4): bot 9112 + bonus 1400 in 116 Drops
  { seed: 5923603, par: 73, two: 6300, three: 12000 }, // 5-4 (key 5-5): bot 13540 + bonus 680 in 56 Drops
  { seed: 5923906, par: 161, two: 4600, three: 8700 }, // 6-2 (key 6-4): bot 8808 + bonus 1480 in 124 Drops
  { seed: 5922391, par: 185, two: 7000, three: 13000 }, // 6-4 (key 6-5): bot 13964 + bonus 1720 in 142 Drops
  { seed: 5922492, par: 195, two: 8000, three: 15000 }, // 7-2 (key 7-4): bot 16048 + bonus 1800 in 150 Drops
  { seed: 5922593, par: 199, two: 6700, three: 12000 }, // 7-4 (key 7-5): bot 13132 + bonus 1840 in 153 Drops
  { seed: 5924923, par: 185, two: 11000, three: 21000 }, // 8-2 (key 8-4): bot 22650 + bonus 2580 in 142 Drops
  { seed: 5922795, par: 156, two: 8800, three: 16000 }, // 8-4 (key 8-5): bot 17493 + bonus 2160 in 120 Drops
  { seed: 5922896, par: 224, two: 12000, three: 24000 }, // 9-2 (key 9-4): bot 25140 + bonus 3120 in 172 Drops
  { seed: 5922997, par: 178, two: 16000, three: 30000 }, // 9-4 (key 9-5): bot 33405 + bonus 2460 in 137 Drops
  { seed: 5923098, par: 146, two: 14000, three: 26000 }, // 10-2 (key 10-4): bot 29205 + bonus 2040 in 112 Drops
  { seed: 5923199, par: 150, two: 9900, three: 18000 }, // 10-4 (key 10-5): bot 19947 + bonus 2100 in 115 Drops
];

/** Mirror Manor's 50 stages, M1-1 to M10-5 in play order (4.0+), written by sim/mirror.sim.ts. */
export const MIRROR_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [
  { seed: 7147520, par: 14, two: 80, three: 160 }, // M1-1 (key M1-1): bot 80 + bonus 120 in 11 Drops
  { seed: 7147617, par: 43, two: 190, three: 360 }, // M1-2 (key M1-4): bot 120 + bonus 400 in 33 Drops
  { seed: 7147714, par: 57, two: 250, three: 480 }, // M1-3 (key M1-2): bot 180 + bonus 520 in 44 Drops
  { seed: 7147811, par: 48, two: 240, three: 460 }, // M1-4 (key M1-5): bot 220 + bonus 440 in 37 Drops
  { seed: 7147908, par: 48, two: 790, three: 1500 }, // M1-5 (key M1-3): bot 1762 + bonus 440 in 37 Drops
  { seed: 7148005, par: 55, two: 400, three: 760 }, // M2-1 (key M2-1): bot 576 + bonus 520 in 42 Drops
  { seed: 7148115, par: 65, two: 740, three: 1400 }, // M2-2 (key M2-4): bot 1482 + bonus 600 in 50 Drops
  { seed: 7148199, par: 79, two: 630, three: 1200 }, // M2-3 (key M2-2): bot 1020 + bonus 720 in 61 Drops
  { seed: 7148296, par: 72, two: 680, three: 1300 }, // M2-4 (key M2-5): bot 1258 + bonus 680 in 55 Drops
  { seed: 7148393, par: 114, two: 1400, three: 2800 }, // M2-5 (key M2-3): bot 3086 + bonus 1040 in 88 Drops
  { seed: 7148490, par: 85, two: 1800, three: 3400 }, // M3-1 (key M3-1): bot 4170 + bonus 800 in 65 Drops
  { seed: 7148587, par: 66, two: 2300, three: 4400 }, // M3-2 (key M3-4): bot 5734 + bonus 600 in 51 Drops
  { seed: 7148684, par: 61, two: 1300, three: 2600 }, // M3-3 (key M3-2): bot 3160 + bonus 560 in 47 Drops
  { seed: 7148781, par: 95, two: 2100, three: 4100 }, // M3-4 (key M3-5): bot 5008 + bonus 880 in 73 Drops
  { seed: 7148878, par: 88, two: 1500, three: 3000 }, // M3-5 (key M3-3): bot 3490 + bonus 800 in 68 Drops
  { seed: 7148975, par: 72, two: 2100, three: 4000 }, // M4-1 (key M4-1): bot 5056 + bonus 680 in 55 Drops
  { seed: 7149072, par: 82, two: 2400, three: 4700 }, // M4-2 (key M4-4): bot 6060 + bonus 760 in 63 Drops
  { seed: 7149169, par: 61, two: 2200, three: 4300 }, // M4-3 (key M4-2): bot 5712 + bonus 560 in 47 Drops
  { seed: 7149279, par: 103, two: 2800, three: 5300 }, // M4-4 (key M4-5): bot 6630 + bonus 960 in 79 Drops
  { seed: 7149390, par: 61, two: 3100, three: 5900 }, // M4-5 (key M4-3): bot 7956 + bonus 560 in 47 Drops
  { seed: 7149460, par: 100, two: 3200, three: 6100 }, // M5-1 (key M5-1): bot 7800 + bonus 920 in 77 Drops
  { seed: 7149557, par: 69, two: 3400, three: 6600 }, // M5-2 (key M5-4): bot 8880 + bonus 640 in 53 Drops
  { seed: 7149654, par: 87, two: 4500, three: 8500 }, // M5-3 (key M5-2): bot 11360 + bonus 800 in 67 Drops
  { seed: 7149751, par: 176, two: 3900, three: 7500 }, // M5-4 (key M5-5): bot 9190 + bonus 1640 in 135 Drops
  { seed: 7149848, par: 73, two: 1800, three: 3500 }, // M5-5 (key M5-3): bot 4412 + bonus 680 in 56 Drops
  { seed: 7149945, par: 143, two: 4300, three: 8200 }, // M6-1 (key M6-1): bot 10510 + bonus 1320 in 110 Drops
  { seed: 7150042, par: 233, two: 5200, three: 10000 }, // M6-2 (key M6-4): bot 12728 + bonus 2160 in 179 Drops
  { seed: 7150139, par: 87, two: 9000, three: 17000 }, // M6-3 (key M6-2): bot 23620 + bonus 800 in 67 Drops
  { seed: 7150236, par: 104, two: 3800, three: 7200 }, // M6-4 (key M6-5): bot 9460 + bonus 960 in 80 Drops
  { seed: 7150346, par: 189, two: 7400, three: 14000 }, // M6-5 (key M6-3): bot 18711 + bonus 2640 in 145 Drops
  { seed: 7150430, par: 143, two: 4900, three: 9300 }, // M7-1 (key M7-1): bot 12100 + bonus 1320 in 110 Drops
  { seed: 7150540, par: 100, two: 4900, three: 9400 }, // M7-2 (key M7-4): bot 12520 + bonus 920 in 77 Drops
  { seed: 7150624, par: 129, two: 5200, three: 10000 }, // M7-3 (key M7-2): bot 14238 + bonus 1200 in 99 Drops
  { seed: 7150721, par: 157, two: 4900, three: 9300 }, // M7-4 (key M7-5): bot 11860 + bonus 1440 in 121 Drops
  { seed: 7150818, par: 79, two: 2900, three: 5500 }, // M7-5 (key M7-3): bot 7200 + bonus 720 in 61 Drops
  { seed: 7150915, par: 101, two: 6300, three: 12000 }, // M8-1 (key M8-1): bot 17010 + bonus 1380 in 78 Drops
  { seed: 7151032, par: 100, two: 9500, three: 18000 }, // M8-2 (key M8-4): bot 24810 + bonus 1380 in 77 Drops
  { seed: 7151109, par: 205, two: 13000, three: 25000 }, // M8-3 (key M8-2): bot 33465 + bonus 2820 in 158 Drops
  { seed: 7151233, par: 204, two: 8400, three: 16000 }, // M8-4 (key M8-5): bot 20580 + bonus 2820 in 157 Drops
  { seed: 7151303, par: 168, two: 6300, three: 12000 }, // M8-5 (key M8-3): bot 15450 + bonus 2340 in 129 Drops
  { seed: 7151609, par: 94, two: 7900, three: 15000 }, // M9-1 (key M9-1): bot 21480 + bonus 1320 in 72 Drops
  { seed: 7151497, par: 95, two: 7900, three: 15000 }, // M9-2 (key M9-4): bot 20730 + bonus 1320 in 73 Drops
  { seed: 7151607, par: 173, two: 10000, three: 19000 }, // M9-3 (key M9-2): bot 25446 + bonus 2400 in 133 Drops
  { seed: 7151704, par: 100, two: 7400, three: 14000 }, // M9-4 (key M9-5): bot 18867 + bonus 1380 in 77 Drops
  { seed: 7151857, par: 73, two: 5800, three: 11000 }, // M9-5 (key M9-3): bot 15480 + bonus 1020 in 56 Drops
  { seed: 7151912, par: 157, two: 7400, three: 14000 }, // M10-1 (key M10-1): bot 18579 + bonus 2160 in 121 Drops
  { seed: 7151982, par: 137, two: 10000, three: 20000 }, // M10-2 (key M10-4): bot 27210 + bonus 1920 in 105 Drops
  { seed: 7152079, par: 138, two: 7900, three: 15000 }, // M10-3 (key M10-2): bot 20820 + bonus 1920 in 106 Drops
  { seed: 7152176, par: 235, two: 11000, three: 22000 }, // M10-4 (key M10-5): bot 28710 + bonus 3240 in 181 Drops
  { seed: 7152273, par: 129, two: 5200, three: 10000 }, // M10-5 (key M10-3): bot 13014 + bonus 1800 in 99 Drops
];

/** Duet Hall's stages, D-1 to D-11 (4.3+), written by sim/duet.sim.ts: each jar's seed and par, and the targets for all of them together. */
export const DUET_TUNING: readonly { jars: readonly { seed: number; par: number }[]; two: number; three: number }[] = [
  { jars: [{ seed: 13691633, par: 117 }, { seed: 13691664, par: 103 }], two: 2700, three: 5100 }, // D-1: bot 7418
  { jars: [{ seed: 13692739, par: 94 }, { seed: 13691761, par: 83 }], two: 7400, three: 14000 }, // D-2: bot 21420
  { jars: [{ seed: 13694854, par: 68 }, { seed: 13692867, par: 81 }], two: 9000, three: 17000 }, // D-3: bot 24476
  { jars: [{ seed: 13693942, par: 55 }, { seed: 13692964, par: 59 }], two: 4500, three: 8600 }, // D-4: bot 12410
  { jars: [{ seed: 13696057, par: 60 }, { seed: 13691043, par: 42 }], two: 7900, three: 15000 }, // D-5: bot 22300
  { jars: [{ seed: 13704226, par: 135 }, { seed: 13692149, par: 74 }], two: 10000, three: 19000 }, // D-6: bot 27909
  { jars: [{ seed: 13695242, par: 107 }, { seed: 13691237, par: 101 }], two: 5200, three: 10000 }, // D-7: bot 14757
  { jars: [{ seed: 13692312, par: 98 }, { seed: 13715550, par: 122 }], two: 10000, three: 20000 }, // D-8: bot 29967
  { jars: [{ seed: 13693418, par: 100 }, { seed: 13694458, par: 100 }], two: 10000, three: 20000 }, // D-9: bot 28617
  { jars: [{ seed: 13698560, par: 94 }, { seed: 13692537, par: 87 }], two: 10000, three: 19000 }, // D-10: bot 27600
  { jars: [{ seed: 13692603, par: 57 }, { seed: 13692634, par: 83 }, { seed: 13693674, par: 46 }], two: 21000, three: 40000 }, // D-11: bot 57960
];
