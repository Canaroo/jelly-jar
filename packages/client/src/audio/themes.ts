/**
 * Menu music and Sugar Rush tunes (1.37). Our own melodies, played on the game's synth instruments.
 *
 * A theme is a loop of bars on a sixteenth-note grid (16 steps a bar in 4/4, 12 in 3/4). `play` is
 * called for every step with its start time; it schedules whatever sounds on that step.
 *
 *   Menu (calm, low, bubbly): Bubble Bath
 *   Sugar Rush (excited, in the spirit of a sugar-plum dance): Candy Gallop
 *   Journey map (1.51, jaunty and on its way somewhere): Marker March
 * Chosen in 1.37 from three of each (the others, Jelly Lullaby, Lava Lamp Lounge, Fizzy Chase and Twirl Waltz,
 * are in git history).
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

export const MENU_THEMES: readonly Theme[] = [bubbleBath];
export const RUSH_THEMES: readonly Theme[] = [candyGallop];

// ---------------------------------------------------------------------------------------------- Journey map

/**
 * Marker March (112 BPM, G major): the Journey map's own tune. A walking pizzicato bass, a bouncy marimba tune
 * that climbs like the road does, toy-drum taps and a little bell fanfare every 8 bars. Setting off somewhere.
 */
const MARCH_ROOTS = [43, 40, 36, 38, 43, 47, 36, 38];
const MARCH_CHORDS = [
  [55, 59, 62], // G
  [52, 55, 59], // Em
  [48, 52, 55], // C
  [50, 54, 57], // D
  [55, 59, 62], // G
  [47, 50, 54], // Bm
  [48, 52, 55], // C
  [50, 54, 57], // D
];
const MARCH_MEL: Record<number, number>[] = [
  { 0: 74, 2: 71, 4: 74, 6: 79, 8: 78, 12: 74 },
  { 0: 76, 2: 74, 4: 71, 8: 67, 10: 71, 12: 74 },
  { 0: 72, 2: 76, 4: 79, 6: 76, 8: 72, 12: 76 },
  { 0: 74, 4: 78, 6: 81, 8: 78, 12: 74, 14: 76 },
  { 0: 79, 2: 78, 4: 76, 6: 74, 8: 79, 12: 83 },
  { 0: 81, 2: 78, 4: 74, 8: 78, 10: 81, 12: 83 },
  { 0: 84, 2: 83, 4: 81, 6: 79, 8: 76, 10: 79, 12: 84 },
  { 0: 81, 4: 78, 6: 81, 8: 86 },
];
const markerMarch: Theme = {
  name: 'Marker March',
  bpm: 112,
  stepsPerBar: 16,
  bars: 8,
  swing: 0.18,
  play(kit, s, t, bus) {
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const ch = MARCH_CHORDS[bar];
    const root = MARCH_ROOTS[bar];
    // walking bass: root, fifth, octave, a step toward the next chord
    const walk = [root, root + 7, root + 12, MARCH_ROOTS[(bar + 1) % 8] + (i === 12 ? -1 : 0)];
    if (i % 4 === 0) kit.osc('triangle', mtof(walk[i / 4]), t, 0.3, 0.22, bus);
    // off-beat marimba chords: the "oom-pah" of a march
    if (i % 4 === 2) for (const n of ch) kit.marimba(n, t, 0.12, bus);
    const m = MARCH_MEL[bar][i];
    if (m) kit.marimba(m, t, 0.4, bus);
    // toy drum: a tap on 1 and 3, a little roll into every other bar
    if (i === 0 || i === 8) kit.noise(t, 0.05, 0.05, 'bandpass', 1800, bus);
    if (bar % 2 === 1 && i >= 13) kit.noise(t, 0.03, 0.03, 'bandpass', 2400, bus);
    if (i % 2 === 1) kit.noise(t, 0.015, 0.008, 'highpass', 8000, bus);
    // bell fanfare at the end of the tune
    if (bar === 7 && m) kit.bell(m + 12, t + 0.01, 0.16, bus, 0.3);
  },
};

export const MAP_THEME: Theme = markerMarch;
