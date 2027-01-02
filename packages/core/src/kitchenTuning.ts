/**
 * The Candy Kitchen Journey's 50 stages (4.4+): the seed (jar and Drops), par and star scores of each, written by
 * sim/kitchen.sim.ts. A bot plays every stage in several different styles; see there for how the numbers follow.
 */
export const KITCHEN_TUNING: readonly { seed: number; par: number; two: number; three: number }[] = [
  { seed: 4213, par: 17, two: 330, three: 550 }, // K1-1: bot won 8 of 8, 650 to 1100
  { seed: 4297, par: 18, two: 1000, three: 1800 }, // K1-2: bot won 8 of 8, 2160 to 2430
  { seed: 4394, par: 22, two: 1000, three: 1800 }, // K1-3: bot won 8 of 8, 1890 to 2230
  { seed: 4504, par: 29, two: 1200, three: 2000 }, // K1-4: bot won 8 of 8, 2370 to 2570
  { seed: 4588, par: 23, two: 1000, three: 1700 }, // K1-5: bot won 8 of 8, 2020 to 3830
  { seed: 4685, par: 41, two: 1400, three: 2400 }, // K2-1: bot won 8 of 8, 2860 to 3130
  { seed: 4782, par: 17, two: 1000, three: 2400 }, // K2-2: bot won 8 of 8, 1220 to 3820
  { seed: 4879, par: 38, two: 900, three: 1500 }, // K2-3: bot won 8 of 8, 1430 to 2390
  { seed: 4989, par: 25, two: 1400, three: 2400 }, // K2-4: bot won 8 of 8, 2740 to 2930
  { seed: 5164, par: 30, two: 1200, three: 2000 }, // K2-5: bot won 8 of 8, 2030 to 2540
  { seed: 5170, par: 37, two: 1900, three: 3200 }, // K3-1: bot won 8 of 8, 3800 to 4630
  { seed: 5267, par: 30, two: 4500, three: 7600 }, // K3-2: bot won 6 of 8, 5660 to 9030
  { seed: 5364, par: 28, two: 2800, three: 4800 }, // K3-3: bot won 8 of 8, 5740 to 7540
  { seed: 5461, par: 29, two: 2400, three: 4000 }, // K3-4: bot won 8 of 8, 4770 to 6090
  { seed: 5558, par: 13, two: 2100, three: 3500 }, // K3-5: bot won 8 of 8, 4170 to 10490
  { seed: 5655, par: 41, two: 3400, three: 5800 }, // K4-1: bot won 8 of 8, 5320 to 6900
  { seed: 5752, par: 26, two: 8400, three: 14000 }, // K4-2: bot won 8 of 8, 10480 to 26900
  { seed: 5849, par: 29, two: 3600, three: 6000 }, // K4-3: bot won 8 of 8, 6220 to 7100
  { seed: 5946, par: 17, two: 7200, three: 12000 }, // K4-4: bot won 8 of 8, 13020 to 16060
  { seed: 6043, par: 35, two: 8400, three: 14000 }, // K4-5: bot won 8 of 8, 17320 to 20820
  { seed: 6140, par: 35, two: 5100, three: 8600 }, // K5-1: bot won 8 of 8, 9760 to 14820
  { seed: 6237, par: 34, two: 5300, three: 8900 }, // K5-2: bot won 8 of 8, 9460 to 10540
  { seed: 6360, par: 32, two: 7200, three: 12000 }, // K5-3: bot won 8 of 8, 10400 to 15960
  { seed: 22894, par: 28, two: 10000, three: 18000 }, // K5-4: bot won 8 of 8, 17280 to 21540
  { seed: 6528, par: 29, two: 6600, three: 11000 }, // K5-5: bot won 8 of 8, 13160 to 13220
  { seed: 6638, par: 21, two: 14000, three: 24000 }, // K6-1: bot won 8 of 8, 17940 to 31700
  { seed: 6722, par: 32, two: 8400, three: 14000 }, // K6-2: bot won 8 of 8, 13700 to 21140
  { seed: 6819, par: 15, two: 11000, three: 19000 }, // K6-3: bot won 8 of 8, 23420 to 23500
  { seed: 6916, par: 37, two: 22000, three: 37000 }, // K6-4: bot won 6 of 8, 43900 to 47840
  { seed: 7039, par: 42, two: 11000, three: 19000 }, // K6-5: bot won 6 of 8, 22800 to 28960
  { seed: 7110, par: 22, two: 15000, three: 25000 }, // K7-1: bot won 8 of 8, 27440 to 30740
  { seed: 7207, par: 33, two: 14000, three: 24000 }, // K7-2: bot won 8 of 8, 16800 to 34520
  { seed: 7304, par: 30, two: 18000, three: 30000 }, // K7-3: bot won 8 of 8, 35220 to 56300
  { seed: 7401, par: 21, two: 9600, three: 16000 }, // K7-4: bot won 8 of 8, 16420 to 36600
  { seed: 7498, par: 16, two: 7200, three: 12000 }, // K7-5: bot won 8 of 8, 15100 to 20900
  { seed: 7595, par: 43, two: 16000, three: 28000 }, // K8-1: bot won 8 of 8, 22200 to 92520
  { seed: 7705, par: 32, two: 29000, three: 49000 }, // K8-2: bot won 8 of 8, 50490 to 106260
  { seed: 7802, par: 29, two: 36000, three: 61000 }, // K8-3: bot won 7 of 8, 41100 to 124920
  { seed: 23777, par: 26, two: 30000, three: 53000 }, // K8-4: bot won 7 of 8, 36120 to 63270
  { seed: 23809, par: 26, two: 35000, three: 59000 }, // K8-5: bot won 8 of 8, 36270 to 69840
  { seed: 8080, par: 30, two: 25000, three: 42000 }, // K9-1: bot won 8 of 8, 47250 to 71280
  { seed: 8177, par: 35, two: 31000, three: 53000 }, // K9-2: bot won 8 of 8, 54270 to 66330
  { seed: 8274, par: 25, two: 37000, three: 62000 }, // K9-3: bot won 8 of 8, 44130 to 91110
  { seed: 8371, par: 28, two: 55000, three: 92000 }, // K9-4: bot won 8 of 8, 108540 to 108540
  { seed: 8468, par: 35, two: 31000, three: 53000 }, // K9-5: bot won 6 of 8, 56550 to 119700
  { seed: 8578, par: 38, two: 53000, three: 120000 }, // K10-1: bot won 6 of 8, 63510 to 273300
  { seed: 8662, par: 40, two: 52000, three: 88000 }, // K10-2: bot won 8 of 8, 65070 to 241050
  { seed: 8759, par: 25, two: 66000, three: 110000 }, // K10-3: bot won 8 of 8, 58020 to 193020
  { seed: 8856, par: 23, two: 28000, three: 47000 }, // K10-4: bot won 8 of 8, 56250 to 124650
  { seed: 8953, par: 18, two: 42000, three: 70000 }, // K10-5: bot won 8 of 8, 77970 to 83340
];
