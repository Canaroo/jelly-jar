/**
 * Menu music and Sugar Rush tunes (1.37). Our own melodies, played on the game's synth instruments.
 *
 * A theme is a loop of bars on a sixteenth-note grid (16 steps a bar in 4/4, 12 in 3/4). `play` is
 * called for every step with its start time; it schedules whatever sounds on that step.
 *
 *   Menu (calm, low, bubbly):   Bubble Bath · Jelly Lullaby · Lava Lamp Lounge
 *   Sugar Rush (excited, in the spirit of a sugar-plum dance):  Candy Gallop · Fizzy Chase · Twirl Waltz
 */

/** The engine's instruments, lent to the themes. */
export interface Kit {
  osc(type: OscillatorType, freq: number, t: number, peak: number, decay: number, dest: AudioNode, opts?: { attack?: number; freqEnd?: number; detune?: number }): void;
  noise(t: number, dur: number, peak: number, filter: BiquadFilterType, f0: number, dest: AudioNode, f1?: number): void;
  marimba(midi: number, t: number, vel: number, dest: AudioNode): void;
  bell(midi: number, t: number, vel: number, dest: AudioNode, ring?: number): void;
}

export interface Theme {
  name: string;
  bpm: number;
  /** 16 (4/4) or 12 (3/4). */
  stepsPerBar: number;
  bars: number;
  /** Delay of the off-sixteenths, as a share of a sixteenth (0 = straight). */
  swing?: number;
  /** `s` is the step within the loop; `k` transposes (semitones). */
  play(kit: Kit, s: number, t: number, bus: AudioNode, k: number): void;
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** A bubble: a quick sine that pops up in pitch ("bloop"). */
function bloop(kit: Kit, midi: number, t: number, bus: AudioNode, vel = 0.05): void {
  const f = mtof(midi);
  kit.osc('sine', f, t, vel, 0.09, bus, { freqEnd: f * 2.3 });
}

/** A soft held chord that swells in and fades (a pad). */
function pad(kit: Kit, notes: number[], t: number, bus: AudioNode, vel: number, len: number): void {
  for (const n of notes) {
    kit.osc('sine', mtof(n), t, vel, len, bus, { attack: 0.45 });
    kit.osc('triangle', mtof(n), t, vel * 0.35, len * 0.8, bus, { attack: 0.5, detune: 6 });
  }
}

/** Low round bass note. */
function bass(kit: Kit, midi: number, t: number, bus: AudioNode, vel: number, len: number): void {
  kit.osc('sine', mtof(midi), t, vel, len, bus);
  kit.osc('triangle', mtof(midi), t, vel * 0.4, len * 0.6, bus);
}

// ---------------------------------------------------------------------------------------------- menu

/**
 * Bubble Bath (84 BPM, F major): a warm pad, a lazy low marimba, a soft round bass and bubbles that
 * float up off the beat. Sleepy, warm, a little silly.
 */
const BATH_CHORDS = [
  [53, 57, 60, 64], // Fmaj7
  [50, 53, 57, 60], // Dm7
  [46, 50, 53, 57], // Bbmaj7
  [48, 53, 55, 58], // C7sus4
  [53, 57, 60, 64], // Fmaj7
  [45, 48, 52, 55], // Am7
  [46, 50, 53, 57], // Bbmaj7
  [48, 52, 55, 58], // C7
];
const BATH_MEL: Record<number, number>[] = [
  { 4: 69, 6: 72, 8: 76, 14: 74 },
  { 0: 72, 4: 69, 8: 65, 12: 69 },
  { 2: 70, 4: 74, 6: 77, 10: 76, 12: 74 },
  { 0: 72, 8: 67, 12: 70, 14: 72 },
  { 4: 69, 6: 72, 8: 77, 14: 76 },
  { 0: 76, 4: 72, 8: 69, 12: 67 },
  { 2: 65, 4: 70, 6: 74, 8: 77, 12: 76, 14: 74 },
  { 0: 72, 4: 74, 8: 76, 12: 79 },
];
const bubbleBath: Theme = {
  name: 'Bubble Bath',
  bpm: 84,
  stepsPerBar: 16,
  bars: 8,
  swing: 0.12,
  play(kit, s, t, bus) {
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const ch = BATH_CHORDS[bar];
    if (i === 0) pad(kit, ch, t, bus, 0.03, 3.1);
    if (i === 0 || i === 10) bass(kit, ch[0] - 12, t, bus, 0.16, 0.6);
    // a lazy low marimba rocking through the chord
    const arp = [0, 3, 6, 8, 11, 14].indexOf(i);
    if (arp >= 0) kit.marimba(ch[[0, 1, 2, 3, 2, 1][arp]], t, 0.22, bus);
    const m = BATH_MEL[bar][i];
    if (m) kit.marimba(m, t, 0.42, bus);
    // bubbles drifting up off the beat
    if ((bar % 2 === 0 && (i === 5 || i === 13)) || (bar % 2 === 1 && i === 9)) bloop(kit, ch[(bar + i) % 4] + 24, t, bus, 0.045);
    if (bar === 7 && i >= 12) bloop(kit, 84 + (i - 12) * 3, t, bus, 0.035);
    if (i % 4 === 2) kit.noise(t, 0.03, 0.01, 'highpass', 7000, bus);
  },
};

/**
 * Jelly Lullaby (3/4, 70 BPM, E-flat major): a music box over a gentle oom-pa-pa, with a soft pad and the
 * odd bubble. A wobbly bedtime waltz.
 */
const LULL_CHORDS = [
  [51, 55, 58], // Eb
  [48, 51, 55], // Cm
  [44, 48, 51], // Ab
  [46, 50, 53, 56], // Bb7
  [55, 58, 63], // Eb/G
  [44, 48, 51], // Ab
  [53, 56, 60, 63], // Fm7
  [46, 50, 53, 56], // Bb7
];
const LULL_MEL: Record<number, number>[] = [
  { 0: 70, 4: 75, 8: 79 },
  { 0: 79, 6: 77, 8: 75 },
  { 0: 72, 4: 75, 8: 80 },
  { 0: 79, 6: 77, 8: 74 },
  { 0: 75, 4: 79, 8: 82 },
  { 0: 84, 6: 82, 8: 80 },
  { 0: 79, 4: 77, 8: 80, 10: 79 },
  { 0: 77, 4: 74, 8: 70 },
];
const jellyLullaby: Theme = {
  name: 'Jelly Lullaby',
  bpm: 70,
  stepsPerBar: 12,
  bars: 8,
  play(kit, s, t, bus) {
    const bar = Math.floor(s / 12);
    const i = s % 12;
    const ch = LULL_CHORDS[bar];
    if (i === 0) {
      pad(kit, ch, t, bus, 0.022, 2.4);
      bass(kit, ch[0] - 12, t, bus, 0.15, 0.7);
    }
    if (i === 4 || i === 8) for (const n of ch.slice(1)) kit.marimba(n + 12, t, 0.12, bus);
    const m = LULL_MEL[bar][i];
    if (m) {
      kit.bell(m, t, 0.42, bus, 1.4);
      kit.bell(m + 12, t + 0.18, 0.08, bus, 0.6); // a faint music-box echo
    }
    if (bar % 2 === 1 && i === 10) bloop(kit, ch[1] + 24, t, bus, 0.04);
  },
};

/**
 * Lava Lamp Lounge (88 BPM, swung, D dorian): mellow off-beat keys, a walking bass, brushes, and a lead that
 * slides into its notes. Low "blorps" rise and sink like wax in a lava lamp.
 */
const LAVA_CHORDS = [
  [53, 57, 60, 64], // Dm9 (F A C E)
  [53, 57, 59, 64], // G13 (F A B E)
  [53, 57, 60, 64],
  [53, 57, 59, 64],
  [50, 55, 59, 62], // Em7
  [55, 58, 61, 64], // A7(b9)
  [53, 57, 60, 64],
  [53, 55, 60, 62], // G7sus
];
const LAVA_WALK = [
  [38, 41, 45, 48],
  [43, 47, 50, 49],
  [38, 41, 45, 47],
  [43, 45, 47, 49],
  [40, 43, 47, 50],
  [45, 44, 43, 42],
  [38, 41, 45, 48],
  [43, 45, 47, 37],
];
const LAVA_MEL: Record<number, number>[] = [
  { 2: 69, 4: 72, 7: 74 },
  { 0: 76, 6: 74, 10: 71 },
  { 8: 69, 10: 72, 12: 74 },
  { 0: 77, 12: 76 },
  { 2: 67, 4: 71, 6: 74, 10: 76 },
  { 0: 73, 4: 70, 8: 69 },
  { 4: 76, 8: 72 },
  { 0: 74 },
];
const lavaLamp: Theme = {
  name: 'Lava Lamp Lounge',
  bpm: 88,
  stepsPerBar: 16,
  bars: 8,
  swing: 0.33,
  play(kit, s, t, bus) {
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const ch = LAVA_CHORDS[bar];
    if (i % 4 === 0) bass(kit, LAVA_WALK[bar][i / 4], t, bus, 0.17, 0.42);
    // mellow keys on the off-beats
    if (i === 3 || i === 10) for (const n of ch) kit.osc('triangle', mtof(n), t, 0.03, 0.55, bus, { attack: 0.01 });
    const m = LAVA_MEL[bar][i];
    if (m) {
      const f = mtof(m);
      kit.osc('sine', f * 0.94, t, 0.11, 0.7, bus, { attack: 0.03, freqEnd: f });
      kit.osc('triangle', f * 2, t + 0.03, 0.02, 0.3, bus);
    }
    if (i === 4 || i === 12) kit.noise(t, 0.14, 0.03, 'bandpass', 2600, bus);
    if (i % 4 === 0 || i === 14) kit.noise(t, 0.04, 0.012, 'highpass', 8000, bus);
    // lava-lamp blorps: a low blob rising, a little one sinking
    if ((bar === 3 || bar === 7) && i === 8) kit.osc('sine', 110, t, 0.09, 0.6, bus, { attack: 0.05, freqEnd: 190 });
    if (bar === 5 && i === 14) bloop(kit, 86, t, bus, 0.035);
  },
};

// ---------------------------------------------------------------------------------------------- Sugar Rush

/**
 * Candy Gallop (168 BPM, E major): a sparkly celesta gallop ("da-di-di") over an oom-pah, a gallop shaker and
 * glockenspiel sparkles, ending each 8 bars in a dash up the scale.
 */
const GALLOP_ROOTS = [40, 45, 47, 40, 37, 45, 42, 47];
const GALLOP_TRIADS = [
  [56, 59, 64],
  [57, 61, 64],
  [57, 59, 63],
  [56, 59, 64],
  [56, 61, 64],
  [57, 61, 64],
  [58, 61, 64],
  [57, 59, 63],
];
const GALLOP_MEL = [
  [83, 0, 80, 81, 83, 0, 0, 0, 88, 0, 87, 88, 83, 0, 0, 0],
  [85, 0, 83, 85, 88, 0, 0, 0, 85, 0, 81, 83, 85, 0, 0, 0],
  [87, 0, 86, 87, 90, 0, 87, 85, 83, 0, 81, 80, 78, 0, 0, 0],
  [80, 0, 83, 88, 92, 0, 0, 0, 91, 90, 89, 88, 0, 0, 0, 0],
  [85, 0, 80, 81, 85, 0, 0, 0, 88, 0, 85, 88, 92, 0, 0, 0],
  [93, 0, 92, 90, 88, 0, 85, 0, 88, 0, 85, 81, 85, 0, 0, 0],
  [82, 0, 85, 88, 90, 0, 0, 0, 89, 0, 90, 92, 94, 0, 0, 0],
  [90, 0, 87, 83, 81, 0, 78, 0, 75, 76, 78, 80, 81, 83, 85, 87],
];
const candyGallop: Theme = {
  name: 'Candy Gallop',
  bpm: 168,
  stepsPerBar: 16,
  bars: 8,
  play(kit, s, t, bus, k) {
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const m = GALLOP_MEL[bar][i];
    if (m) kit.bell(m + k, t, 0.5, bus, 0.28);
    if (i === 0 || i === 8) kit.osc('triangle', mtof(GALLOP_ROOTS[bar] + k), t, 0.32, 0.14, bus);
    if (i === 4 || i === 12) for (const n of GALLOP_TRIADS[bar]) kit.marimba(n + 12 + k, t, 0.16, bus);
    // gallop shaker: long-short-short on every beat
    if (i % 4 !== 1) kit.noise(t, 0.02, i % 4 === 0 ? 0.035 : 0.022, 'highpass', 7500, bus);
    if (i === 0 || i === 8) kit.osc('sine', 120, t, 0.28, 0.1, bus, { freqEnd: 45 });
    if (i === 4 || i === 12) kit.noise(t, 0.06, 0.05, 'bandpass', 2200, bus);
    // glockenspiel sparkle on the phrase ends
    if ((bar === 3 || bar === 7) && i >= 12 && m) kit.bell(m + 12 + k, t + 0.01, 0.18, bus, 0.2);
  },
};

/**
 * Fizzy Chase (176 BPM, E minor): non-stop sixteenth celesta runs, a bouncing pizzicato bass, syncopated
 * kicks and fizz sweeps: a frantic, mischievous tiptoe chase.
 */
const CHASE_ROOTS = [40, 40, 45, 47, 40, 40, 45, 47];
const CHASE_MEL = [
  [76, 79, 83, 79, 76, 79, 83, 88, 87, 88, 83, 79, 76, 75, 76, 79],
  [83, 82, 83, 86, 84, 83, 82, 83, 88, 87, 88, 91, 88, 83, 79, 76],
  [81, 84, 88, 84, 81, 84, 88, 93, 92, 93, 88, 84, 81, 80, 81, 84],
  [87, 86, 87, 90, 87, 83, 78, 75, 78, 83, 87, 90, 93, 90, 87, 83],
  [88, 0, 0, 88, 0, 0, 91, 0, 88, 0, 87, 0, 83, 0, 79, 0],
  [76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 0, 88, 0],
  [93, 0, 88, 0, 84, 0, 81, 0, 84, 88, 93, 96, 93, 88, 84, 81],
  [83, 84, 83, 82, 83, 87, 90, 93, 92, 91, 90, 89, 88, 87, 86, 87],
];
const fizzyChase: Theme = {
  name: 'Fizzy Chase',
  bpm: 176,
  stepsPerBar: 16,
  bars: 8,
  play(kit, s, t, bus, k) {
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const m = CHASE_MEL[bar][i];
    if (m) kit.bell(m + k, t, i % 4 === 0 ? 0.46 : 0.32, bus, 0.14);
    if (i % 2 === 0) {
      const n = CHASE_ROOTS[bar] + k + [0, 12, 7, 12][(i / 2) % 4];
      kit.osc('triangle', mtof(n), t, 0.28, 0.08, bus);
    }
    if (i === 0 || i === 6 || i === 8 || i === 14) kit.osc('sine', 125, t, i % 8 === 0 ? 0.3 : 0.18, 0.09, bus, { freqEnd: 45 });
    if (i === 4 || i === 12) kit.noise(t, 0.05, 0.05, 'bandpass', 2600, bus);
    kit.noise(t, 0.012, i % 2 ? 0.012 : 0.022, 'highpass', 8000, bus);
    if ((bar === 3 || bar === 7) && i === 12) kit.noise(t, 0.35, 0.03, 'highpass', 4000, bus, 12000);
  },
};

/**
 * Twirl Waltz (3/4, 190 BPM, E major): a whirling ballet waltz. The celesta leaps and trills over an
 * oom-pah-pah, with a twinkle on each downbeat, and every 8 bars a pirouette: a run spinning up and away.
 */
const WALTZ_ROOTS = [40, 44, 45, 47, 40, 37, 42, 47];
const WALTZ_TRIADS = [
  [56, 59, 64],
  [56, 59, 63],
  [57, 61, 64],
  [57, 59, 63],
  [56, 59, 64],
  [56, 61, 64],
  [58, 61, 64],
  [57, 59, 63],
];
const WALTZ_MEL = [
  [83, 0, 0, 0, 88, 0, 0, 0, 87, 88, 87, 88],
  [87, 0, 0, 0, 83, 0, 0, 0, 80, 0, 83, 0],
  [81, 0, 85, 0, 88, 0, 0, 0, 93, 0, 0, 0],
  [92, 0, 90, 0, 87, 0, 85, 0, 83, 0, 81, 0],
  [80, 0, 0, 0, 83, 0, 88, 0, 92, 0, 0, 0],
  [92, 91, 92, 0, 88, 0, 85, 0, 80, 0, 0, 0],
  [82, 0, 85, 0, 88, 0, 90, 0, 94, 0, 92, 90],
  [87, 88, 90, 92, 93, 95, 96, 98, 99, 0, 0, 0],
];
const twirlWaltz: Theme = {
  name: 'Twirl Waltz',
  bpm: 190,
  stepsPerBar: 12,
  bars: 8,
  play(kit, s, t, bus, k) {
    const bar = Math.floor(s / 12);
    const i = s % 12;
    const m = WALTZ_MEL[bar][i];
    if (m) kit.bell(m + k, t, 0.5, bus, 0.35);
    if (i === 0) {
      kit.osc('triangle', mtof(WALTZ_ROOTS[bar] + k), t, 0.34, 0.22, bus);
      kit.osc('sine', 110, t, 0.2, 0.1, bus, { freqEnd: 45 });
      kit.bell((m || WALTZ_TRIADS[bar][2] + 24) + 12 + k, t + 0.02, 0.1, bus, 0.5); // downbeat twinkle
    }
    if (i === 4 || i === 8) {
      for (const n of WALTZ_TRIADS[bar]) kit.marimba(n + 12 + k, t, 0.15, bus);
      kit.noise(t, 0.02, 0.025, 'highpass', 7500, bus);
    }
    // the pirouette: a whoosh spinning up under the run
    if (bar === 7 && i === 0) kit.noise(t, 0.8, 0.03, 'bandpass', 900, bus, 7000);
  },
};

export const MENU_THEMES: readonly Theme[] = [bubbleBath, jellyLullaby, lavaLamp];
export const RUSH_THEMES: readonly Theme[] = [candyGallop, fizzyChase, twirlWaltz];
