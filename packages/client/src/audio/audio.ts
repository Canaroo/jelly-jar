/**
 * Fully procedural audio (Web Audio, zero asset files):
 *  - marimba-style voices for UI/rotation and the cascade arpeggio
 *  - noise-based whooshes, splats and hats
 *  - a 4-bar loop (lead + synth bass): each stage has its own instrument, chords, bass line, drum
 *    groove and tempo (108–126 BPM), plus a harmony line from level 11; it speeds up by steps as
 *    the jar heats up (+30 BPM), pulses in danger, and hushes to a heartbeat when one Jelly is left
 *  - or (since 1.18, a setting) "Fever": a steady 8-bar tune at about 160 BPM with a bass doubled in
 *    octaves, an even off-beat chord pulse and a tune that lands on the beat, so it never breaks the
 *    player's rhythm. Each stage gives it its own key, lead instrument, chord pulse and kick pattern.
 */

import { FPS, TOON_AFTER_FRAMES, TOON_FIRE_FRAMES } from '@jelly/core';
import { T } from '../tuning';

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

// cascade arpeggio from the GDD: C5 D5 E5 G5 A5 C6, then keep climbing the pentatonic
const CHAIN_NOTES = [72, 74, 76, 79, 81, 84, 86, 88];

interface Chord {
  root: number;
  tones: number[];
}
// the chords the stages draw on, in C (each stage plays in its own key on top)
const CH: Record<'I' | 'ii' | 'iii' | 'IV' | 'V' | 'vi' | 'bVII', Chord> = {
  I: { root: 36, tones: [60, 64, 67, 72] },
  ii: { root: 38, tones: [57, 62, 65, 69] },
  iii: { root: 40, tones: [59, 64, 67, 71] },
  IV: { root: 41, tones: [53, 57, 60, 65] },
  V: { root: 43, tones: [55, 59, 62, 67] },
  vi: { root: 33, tones: [57, 60, 64, 69] },
  bVII: { root: 34, tones: [58, 62, 65, 70] },
};
/** Four-bar chord progressions, one bar each. */
const PROGS: Chord[][] = [
  [CH.I, CH.vi, CH.IV, CH.V], // 0 the original, bright pop
  [CH.I, CH.V, CH.vi, CH.IV], // 1 sing-along
  [CH.I, CH.IV, CH.I, CH.V], // 2 pastoral, simple
  [CH.I, CH.bVII, CH.IV, CH.I], // 3 fizzy rock
  [CH.I, CH.IV, CH.V, CH.IV], // 4 calypso
  [CH.vi, CH.IV, CH.I, CH.V], // 5 bittersweet
  [CH.I, CH.vi, CH.ii, CH.V], // 6 sweet doo-wop
  [CH.ii, CH.V, CH.I, CH.vi], // 7 jazzy turnaround
  [CH.vi, CH.iii, CH.IV, CH.V], // 8 moody, minor-leaning
  [CH.IV, CH.V, CH.iii, CH.vi], // 9 dreamy, floating
];
// per-16th bass lines: semitone offsets from the chord root (null = rest)
const BASSES: (number | null)[][] = [
  [0, null, null, 12, null, null, 0, null, 7, null, 0, null, null, 12, 10, null], // 0 the original
  [0, null, 12, null, 0, null, 12, null, 0, null, 12, null, 0, null, 12, null], // 1 bouncy octaves
  [0, null, null, null, 7, null, null, null, 12, null, null, null, 7, null, null, null], // 2 walking quarters
  [0, null, 0, null, 0, null, 0, null, 0, null, 0, null, 7, null, 12, null], // 3 pumping eighths
  [0, null, null, 0, null, null, 7, null, 0, null, null, 0, null, null, 7, null], // 4 calypso
  [0, null, null, null, null, null, null, null, 7, null, null, null, null, null, 12, null], // 5 sparse, floaty
];
// per-16th lead: index into chord tones (null = rest). One tune, four rhythms; each stage picks one.
const MELS: (number | null)[][] = [
  [0, null, 2, 1, null, 3, 2, null, 1, null, 2, 3, null, 2, 1, null], // the original
  [0, null, 1, null, 2, null, 3, null, 2, null, 1, null, 0, null, 2, null], // bouncy
  [0, null, null, 2, null, null, 3, null, null, 1, null, 2, null, null, 3, null], // syncopated
  [0, null, null, null, 2, null, 1, null, 3, null, null, null, 2, null, null, 1], // lilting, sparse
];

type Voice = 'marimba' | 'bubble' | 'pluck' | 'fizz' | 'steel' | 'kalimba' | 'musicbox' | 'organ' | 'bell' | 'chime';
/** Drum feel: pop (kick 1 & 3, snap 2 & 4), four (kick every beat), half (half-time), soft (rim clicks, no snap), shuffle. */
type Beat = 'pop' | 'four' | 'half' | 'soft' | 'shuffle';
interface StageSound {
  voice: Voice;
  mel: number;
  /** Delay of the off 16ths, as a fraction of a 16th (0 = straight). */
  swing: number;
  /** Chord progression (PROGS) and bass line (BASSES). */
  prog: number;
  bass: number;
  beat: Beat;
  /** Resting tempo; heat still pushes it up by steps of 5. */
  bpm: number;
  /** A soft held chord under everything (the calmer, dreamier stages). */
  pad?: boolean;
}
/** Each stage (in THEMES order) has its own instrument, chords, bass line, groove and tempo, matched to its theme. */
const STAGE_SOUND: StageSound[] = [
  { voice: 'marimba', mel: 0, swing: 0, prog: 0, bass: 0, beat: 'pop', bpm: 120 }, // Cloud Shelf
  { voice: 'bubble', mel: 1, swing: 0.1, prog: 1, bass: 1, beat: 'pop', bpm: 116 }, // Bubble Lagoon
  { voice: 'pluck', mel: 3, swing: 0.15, prog: 2, bass: 2, beat: 'soft', bpm: 112 }, // Mint Meadow
  { voice: 'fizz', mel: 2, swing: 0, prog: 3, bass: 3, beat: 'four', bpm: 126 }, // Lime Fizz
  { voice: 'steel', mel: 2, swing: 0.12, prog: 4, bass: 4, beat: 'shuffle', bpm: 122 }, // Citrus Grove
  { voice: 'kalimba', mel: 1, swing: 0, prog: 5, bass: 0, beat: 'pop', bpm: 118 }, // Berry Patch
  { voice: 'musicbox', mel: 3, swing: 0.18, prog: 6, bass: 5, beat: 'soft', bpm: 114, pad: true }, // Cotton Candy
  { voice: 'organ', mel: 0, swing: 0.1, prog: 7, bass: 2, beat: 'shuffle', bpm: 120 }, // Grape Soda
  { voice: 'bell', mel: 3, swing: 0.2, prog: 8, bass: 5, beat: 'half', bpm: 108, pad: true }, // Blueberry Night
  { voice: 'chime', mel: 1, swing: 0, prog: 9, bass: 1, beat: 'four', bpm: 124, pad: true }, // Sprinkle Galaxy
];
/** Second time round the stages (levels 11–20): a touch faster, with a harmony line over the lead. */
const LAP_BPM = 4;

// ------------------------------------------------------------------ Fever
// an original tune in G (written for Jelly Jar), 8 bars, steady 8ths: every note starts on the beat or the "and"
const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n)!;
  return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
};
interface FeverNote {
  at: number;
  m: number;
  len: number;
}
const FEVER_TUNE: FeverNote[][] = [
  '0 D5 4, 4 B4 2, 6 D5 2, 8 E5 4, 12 D5 4',
  '0 B4 2, 2 A4 2, 4 G4 4, 8 A4 2, 10 B4 2, 12 D5 4',
  '0 E5 4, 4 G5 2, 6 E5 2, 8 D5 2, 10 C5 2, 12 E5 4',
  '0 D5 2, 2 C5 2, 4 A4 4, 8 G4 2, 10 A4 2, 12 C5 4',
  '0 D5 4, 4 B4 2, 6 D5 2, 8 G5 4, 12 F#5 2, 14 E5 2',
  '0 D5 4, 4 B4 2, 6 G#4 2, 8 B4 4, 12 D5 4',
  '0 C5 2, 2 E5 2, 4 A5 4, 8 F#5 2, 10 E5 2, 12 D5 2, 14 C5 2',
  '0 B4 4, 4 A4 2, 6 B4 2, 8 G4 8',
].map((bar) =>
  bar.split(',').map((x) => {
    const [at, n, len] = x.trim().split(/\s+/);
    return { at: +at, m: midi(n), len: +len };
  }),
);
/** Chord per half bar: bass root (MIDI) and its tones above. G6 G6 C9 C9 G6 E7 Am7·D7 G6. */
const fc = (root: number, iv: number[]): Chord => ({ root, tones: iv.map((i) => root + 12 + i) });
const G6 = fc(43, [4, 7, 9, 12]);
const C9 = fc(48, [4, 10, 14, 12]);
const E7 = fc(40, [4, 7, 10, 12]);
const Am7 = fc(45, [3, 7, 10, 12]);
const D7 = fc(38, [4, 7, 10, 12]);
const FEVER_CHORDS: [Chord, Chord][] = [
  [G6, G6], [G6, G6], [C9, C9], [C9, C9], [G6, G6], [E7, E7], [Am7, D7], [G6, G6],
];
/** The walking bass, in 8ths from the root; the last 8th of a bar steps up a semitone into the next chord. */
const FEVER_WALK = [0, 7, 12, 7, 9, 7, 4];
type FeverVoice = 'piano' | 'square' | 'vibes' | 'organ' | 'brass' | 'clav';
interface FeverSound {
  voice: FeverVoice;
  /** Chord pulse: 'pah' on every "and" (oom-pah), 'beat' on every beat. */
  comp: 'pah' | 'beat';
  /** Kick on beats 1 and 3 ('drive') or on every beat ('four'). */
  kick: 'drive' | 'four';
  bpm: number;
}
/** Fever per stage (THEMES order): same tune, its own instrument, pulse, kick and tempo. */
const FEVER_SOUND: FeverSound[] = [
  { voice: 'piano', comp: 'pah', kick: 'drive', bpm: 160 }, // Cloud Shelf
  { voice: 'square', comp: 'pah', kick: 'drive', bpm: 156 }, // Bubble Lagoon
  { voice: 'vibes', comp: 'beat', kick: 'drive', bpm: 152 }, // Mint Meadow
  { voice: 'clav', comp: 'pah', kick: 'four', bpm: 162 }, // Lime Fizz
  { voice: 'organ', comp: 'pah', kick: 'drive', bpm: 158 }, // Citrus Grove
  { voice: 'piano', comp: 'beat', kick: 'four', bpm: 160 }, // Berry Patch
  { voice: 'vibes', comp: 'pah', kick: 'drive', bpm: 154 }, // Cotton Candy
  { voice: 'organ', comp: 'beat', kick: 'drive', bpm: 156 }, // Grape Soda
  { voice: 'brass', comp: 'pah', kick: 'drive', bpm: 150 }, // Blueberry Night
  { voice: 'square', comp: 'beat', kick: 'four', bpm: 160 }, // Sprinkle Galaxy
];
export type MusicStyle = 'original' | 'fever';

/** Per-color voice for squelches (MIDI): Ruby low, Cobalt middle, Amber high. */
const VOICE = [64, 69, 74];

/**
 * The mix (3.10+). Before, one compressor on the master took music and effects together, so every clear squashed
 * the music by a random amount and a 4-chain came out about as loud as a single pop. Now each has its own:
 * music: a gentle compressor; effects: a fast limiter; the master: only a safety limiter just under full scale.
 * [threshold dB, ratio, attack s, release s, knee dB]
 */
const MUSIC_COMP = [-18, 2, 0.01, 0.25, 10] as const;
const SFX_LIMIT = [-6, 12, 0.001, 0.08, 0] as const;
const MASTER_LIMIT = [-1, 20, 0.001, 0.1, 0] as const;
/** Master gain (0.8 before 3.10, into the old compressor's makeup gain). */
const MASTER_GAIN = 0.8;
/** Keeps the music as loud as it was before 3.10 (measured: the new chain played it 3.6 dB louder). */
const MUSIC_TRIM_DB = -3.6;
/** How much the music steps back under a clear (gain), from chain 1 and from chain DUCK_DEEP_FROM. */
export const DUCK = 0.708; // -3 dB
export const DUCK_DEEP = 0.5; // -6 dB
export const DUCK_DEEP_FROM = 3;
/** Duck timing (s): down in DUCK_ATTACK, held until DUCK_HOLD, back up over DUCK_RELEASE. */
export const DUCK_ATTACK = 0.015;
export const DUCK_HOLD = 0.1;
export const DUCK_RELEASE = 0.22;
/** At most this many Jelly voices at once; more are dropped (a big pop used to stack a dozen). */
export const MAX_VOICES = 6;

/**
 * Per-sound level trims (dB), set from offline renders (peak dBFS through the 3.10 mix) so the everyday sounds sit in
 * order under the big ones and each chain step is louder than the last. Peaks before 3.10 → now:
 * move -35 → -32, hard drop -34.5 → -30, rotate -23 → -24, land -28 → -22, lock -21 → -19;
 * a clear (CLEAR_DB, by chain 1, 2, 3, 4+) was -11.6, -10.6, ~-10.5, -10.4 → -11, -9.5, -8, -6.5.
 */
const TRIM_DB = { move: 14.8, rotate: -3.7, land: 11.7, lock: 10.2, hardDrop: 11.2 };
type TrimName = keyof typeof TRIM_DB;
const CLEAR_DB = [-3.7, -4.6, -2.2, -0.9];

/** Major pentatonic steps: a pop's notes, and the chain arpeggio, climb this scale (so they're always in key). */
const PENTA = [0, 2, 4, 7, 9];
/** The `i`th note of the major pentatonic, in semitones above its root. */
export const pent = (i: number): number => 12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5];
/** Bottom note (MIDI, before the key) of chain 1's pops: an octave under the chain arpeggio. */
const POP_ROOT = 60;
/** The notes (MIDI, before the key) of a pop of `n` bubbles on chain `chain`: a run up the scale, one step higher each chain. */
export function popNotes(chain: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => POP_ROOT + pent(Math.max(0, chain - 1) + i));
}

/** Each colour's pop when a Jelly goes (Voices): Ruby a low "bwop", Cobalt a mid "bloop", Amber a high "pip!". */
const JELLY_POP: { f0: number; up: number; from: Vowel; to: Vowel; vel: number }[] = [
  { f0: 165, up: 1.3, from: 'oh', to: 'ah', vel: 0.11 },
  { f0: 220, up: 1.5, from: 'oo', to: 'oh', vel: 0.1 },
  { f0: 587, up: 1.25, from: 'ih', to: 'ee', vel: 0.08 },
];

/** Vowel formants F1-F3 (Hz, adult values; the Jelly voice shifts them up). */
type Vowel = 'oo' | 'oh' | 'ah' | 'ee' | 'ih';
const VOWELS: Record<Vowel, [number, number, number]> = {
  oo: [300, 870, 2240],
  oh: [500, 900, 2400],
  ah: [730, 1090, 2440],
  ee: [270, 2290, 3010],
  ih: [390, 1990, 2550],
};

/**
 * Toon Blob babble: each blob "talks" in fast chipmunk gibberish that follows its line, one blip per syllable.
 * f0 is its pitch (Hz), rate the seconds per syllable, bend how each blip's pitch moves (1 = flat), shape how the
 * line's pitch travels (grumble: falls, frantic: jitters, singsong: alternates up and down, smooth: one big arc).
 */
type Babble = { f0: number; rate: number; bend: number; formant: number; shape: 'grumble' | 'twang' | 'smooth' | 'smug' | 'frantic' | 'singsong' };
const BABBLE: Record<'boom' | 'zap' | 'slick' | 'squish' | 'tick' | 'copy', Babble> = {
  boom: { f0: 330, rate: 0.072, bend: 0.85, formant: 1.45, shape: 'grumble' }, // gruff, clipped, grumbling down
  zap: { f0: 560, rate: 0.062, bend: 1.3, formant: 1.7, shape: 'twang' }, // twangy, every blip bends up
  slick: { f0: 480, rate: 0.085, bend: 1.08, formant: 1.6, shape: 'smooth' }, // smooth showman, one big flourish
  squish: { f0: 260, rate: 0.09, bend: 0.92, formant: 1.35, shape: 'smug' }, // low, slow, unimpressed
  tick: { f0: 760, rate: 0.045, bend: 1.15, formant: 1.85, shape: 'frantic' }, // over-caffeinated
  copy: { f0: 600, rate: 0.07, bend: 1.05, formant: 1.75, shape: 'singsong' }, // mocking sing-song
};
/** The Jellies' own voices (last words, roll call): soft and round, Ruby low, Cobalt middle, Amber high. */
const JELLY_BABBLE: readonly Babble[] = [
  { f0: 330, rate: 0.085, bend: 0.94, formant: 1.4, shape: 'smooth' },
  { f0: 440, rate: 0.08, bend: 0.96, formant: 1.5, shape: 'smooth' },
  { f0: 560, rate: 0.075, bend: 1.02, formant: 1.6, shape: 'singsong' },
];

import { MAP_THEME, MENU_THEMES, RUSH_THEMES, type Kit, type Theme } from './themes';

/** Sugar Rush track tempo (BPM): hurried, but the eighth-note melody stays tiptoe-light. */
const RUSH_BPM = 152;
/** Sugar Rush bass roots per bar (E minor: Em, Em, Am, B7), before the stage key. */
const RUSH_ROOTS = [40, 40, 45, 47];
/** Sugar Rush celesta tune, sixteenths per bar (0 = rest), before the stage key. */
const RUSH_MEL: number[][] = [
  [83, 0, 82, 0, 83, 0, 79, 0, 80, 0, 79, 0, 78, 0, 76, 0],
  [76, 0, 79, 0, 83, 0, 88, 0, 87, 86, 85, 84, 83, 0, 0, 0],
  [81, 0, 84, 0, 88, 0, 84, 0, 81, 0, 80, 0, 81, 0, 76, 0],
  [78, 0, 81, 0, 84, 0, 83, 0, 82, 0, 81, 0, 78, 0, 75, 0],
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  /** Menu music, under the music bus (so the Music switch covers it); faded in and out on its own. */
  private menuBus!: GainNode;
  /** Which menu theme plays (MENU_THEMES), and which Sugar Rush tune (RUSH_THEMES; -1 the pre-1.37 one). */
  private menuTheme = 0;
  private rushTheme = 0;
  private wantMenu = false;
  private menuTimer: number | null = null;
  private menuStep = 0;
  private menuNext = 0;
  /** A theme previewed in place of the menu music (Music lab), with its transpose. */
  private menuOverride: { theme: Theme; k: number } | null = null;
  private menuOverrideTimer = 0;
  /** The engine's instruments, lent to the themes. */
  private readonly kit: Kit = {
    osc: (type, freq, t, peak, decay, dest, opts) => this.osc(type, freq, t, peak, decay, dest, opts),
    noise: (t, dur, peak, filter, f0, dest, f1) => this.noise(t, dur, peak, filter, f0, dest, f1),
    marimba: (m, t, vel, dest) => this.marimba(m, t, vel, dest),
    bell: (m, t, vel, dest, ring) => this.bell(m, t, vel, dest, ring),
  };
  /** Every voice (the Jellies' and the blobs' babble) goes through here, so Settings can switch voices off alone. */
  private voiceBus!: GainNode;
  /** Between the music bus and its compressor: the clear's duck works here, apart from the volume and other ducks. */
  private duck!: GainNode;
  private trim = {} as Record<TrimName, GainNode>;
  /** The last clear's chain step, for the pop that ends it. */
  private chainNow = 1;
  /** When each voice now playing ends (MAX_VOICES). */
  private voiceEnds: number[] = [];
  private noiseBuf!: AudioBuffer;
  private timer: number | null = null;

  sfxOn = true;
  voicesOn = true;
  musicOn = true;

  private step = 0;
  private nextTime = 0;
  private bpm = 120;
  private transpose = 0;
  private baseKey = 0;
  private wantHeat = 0;
  private wantDanger = false;
  private wantLast = false;
  private wantRush = false;
  /** Sixteenth-note position in the Sugar Rush track. */
  private rushStep = 0;
  private rush = false;
  private heat = 0;
  private danger = false;
  private suspense = false;
  private stageSound: StageSound = STAGE_SOUND[0];
  private feverSound: FeverSound = FEVER_SOUND[0];
  private style: MusicStyle = 'original';
  /** Style asked for; it switches in on the next loop start so the tune never jumps mid-phrase. */
  private wantStyle: MusicStyle = 'original';
  /** 1 on the first pass through the stages, 2+ after: adds the harmony line and a little tempo. */
  private lap = 1;
  private anchorTime = 0; // time of a downbeat at the current tempo, for beatPhase()

  /** The game suspended the sound on purpose (paused); `wake()` leaves it alone until resume()/unlock(). */
  private held = false;

  /** Must be called from a user gesture (iOS/Chrome autoplay rules). */
  unlock(): void {
    this.held = false;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      // 3.8+: say so explicitly (Safari 16.4+): game sound is "ambient". The iPhone's silent switch mutes it, and
      // music or a podcast from another app keeps playing underneath instead of being cut off. This is what the
      // browser's "auto" did already; spelling it out keeps it that way if a later Safari changes its default.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) {
        try {
          session.type = 'ambient';
        } catch {
          /* not settable here */
        }
      }
      const ctx = new Ctx({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const comp = (c: readonly [number, number, number, number, number]): DynamicsCompressorNode => {
        const n = ctx.createDynamicsCompressor();
        [n.threshold.value, n.ratio.value, n.attack.value, n.release.value, n.knee.value] = c;
        return n;
      };
      this.master = ctx.createGain();
      this.master.gain.value = MASTER_GAIN;
      this.master.connect(comp(MASTER_LIMIT)).connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? T.sfxVolume : 0;
      this.sfxBus.connect(comp(SFX_LIMIT)).connect(this.master);
      for (const k of Object.keys(TRIM_DB) as TrimName[]) {
        const g = ctx.createGain();
        g.gain.value = 10 ** (TRIM_DB[k] / 20);
        g.connect(this.sfxBus);
        this.trim[k] = g;
      }
      this.voiceBus = ctx.createGain();
      this.voiceBus.gain.value = this.voicesOn ? 1 : 0;
      this.voiceBus.connect(this.sfxBus);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? T.musicVolume : 0;
      this.duck = ctx.createGain();
      const musicTrim = ctx.createGain();
      musicTrim.gain.value = 10 ** (MUSIC_TRIM_DB / 20);
      this.musicBus.connect(this.duck).connect(comp(MUSIC_COMP)).connect(musicTrim).connect(this.master);
      this.menuBus = ctx.createGain();
      this.menuBus.gain.value = 0;
      this.menuBus.connect(this.musicBus);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // 3.8+: the system stopped the sound (iPhone: a call, Siri, another app's audio): try to get it back.
      // iOS only lets it restart from a tap, which wake() covers; elsewhere this is enough.
      ctx.onstatechange = () => {
        if (!document.hidden) this.wake();
      };
    }
    void this.ctx.resume();
    if (this.wantMenu && this.menuTimer === null && this.timer === null) this.playMenu();
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    this.applyVolumes();
  }

  setSfxOn(on: boolean): void {
    this.sfxOn = on;
    this.applyVolumes();
  }

  setVoicesOn(on: boolean): void {
    this.voicesOn = on;
    this.applyVolumes();
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime); // drop a pending un-duck (rushReady)
    this.musicBus.gain.setTargetAtTime(this.musicOn ? T.musicVolume : 0, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? T.sfxVolume : 0, this.ctx.currentTime, 0.02);
    this.voiceBus.gain.setTargetAtTime(this.voicesOn ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  suspend(): void {
    this.held = true;
    void this.ctx?.suspend();
  }

  resume(): void {
    this.held = false;
    void this.ctx?.resume();
  }

  /**
   * 3.8+: called on every tap (and when the game comes back into view). If the system stopped the sound without
   * the game asking (iPhone: a call, Siri, the lock screen: the context is left "interrupted"), start it again.
   * Before, only the pause screen's Resume did, so versus, which has no pause, could stay silent for good.
   */
  wake(): void {
    const ctx = this.ctx;
    if (!ctx || this.held || ctx.state === 'running' || (ctx.state as string) === 'closed') return;
    ctx.resume().catch(() => {});
  }

  // ------------------------------------------------------------------ voices

  private get now(): number {
    return this.ctx!.currentTime;
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private osc(
    type: OscillatorType,
    freq: number,
    t: number,
    peak: number,
    decay: number,
    dest: AudioNode,
    opts: { attack?: number; freqEnd?: number; detune?: number } = {},
  ): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.freqEnd) o.frequency.exponentialRampToValueAtTime(opts.freqEnd, t + decay);
    if (opts.detune) o.detune.value = opts.detune;
    this.env(g, t, peak, opts.attack ?? 0.004, decay);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + (opts.attack ?? 0.004) + decay + 0.02);
  }

  private noise(t: number, dur: number, peak: number, filter: BiquadFilterType, f0: number, dest: AudioNode, f1?: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bq = ctx.createBiquadFilter();
    bq.type = filter;
    bq.frequency.setValueAtTime(f0, t);
    if (f1) bq.frequency.exponentialRampToValueAtTime(f1, t + dur);
    bq.Q.value = 1.2;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.005, dur);
    src.connect(bq).connect(g).connect(dest);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.03);
  }

  /** Wooden bar: fundamental + inharmonic 4th partial that dies fast. */
  private marimba(midi: number, t: number, vel: number, dest: AudioNode, detune = 0): void {
    const f = mtof(midi);
    this.osc('sine', f, t, 0.5 * vel, 0.45, dest, { detune });
    this.osc('sine', f * 3.93, t, 0.18 * vel, 0.05, dest, { detune });
    this.osc('triangle', f * 2, t, 0.06 * vel, 0.12, dest, { detune });
  }

  /**
   * A tiny cartoon voice: a buzzy glottal source (sawtooth with a little vibrato) through three
   * band-pass formants that glide from one vowel to another. Formants sit ~35% above an adult's,
   * so it sounds like a small, squishy creature rather than a person.
   */
  private voice(t: number, dur: number, f0: number, f0End: number, from: Vowel, to: Vowel, vel: number, dest: AudioNode = this.voiceBus, formant = 1.35): void {
    const ctx = this.ctx!;
    // 3.10+: a crowd of voices turns to mush (and costs a filter bank each): past MAX_VOICES, drop the newest
    this.voiceEnds = this.voiceEnds.filter((e) => e > t);
    if (this.voiceEnds.length >= MAX_VOICES) return;
    this.voiceEnds.push(t + dur);
    const src = ctx.createOscillator();
    src.type = 'sawtooth';
    src.frequency.setValueAtTime(f0, t);
    src.frequency.exponentialRampToValueAtTime(f0End, t + dur);
    const vib = ctx.createOscillator();
    const vg = ctx.createGain();
    vib.frequency.value = 6 + Math.random() * 2;
    vg.gain.value = f0 * 0.025;
    vib.connect(vg).connect(src.frequency);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vel, t + Math.min(0.04, dur * 0.25));
    out.gain.setValueAtTime(vel, t + dur * 0.6);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const a = VOWELS[from];
    const b = VOWELS[to];
    a.forEach((fa, i) => {
      const bq = ctx.createBiquadFilter();
      bq.type = 'bandpass';
      bq.Q.value = 7 + i * 3;
      bq.frequency.setValueAtTime(fa * formant, t);
      bq.frequency.linearRampToValueAtTime(b[i] * formant, t + dur * 0.8);
      const g = ctx.createGain();
      g.gain.value = [1, 0.6, 0.25][i] * 3;
      src.connect(bq).connect(g).connect(out);
    });
    out.connect(dest);
    src.start(t);
    vib.start(t);
    src.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  /** When the last Jelly voice played: they're a seasoning, never a constant chatter. */
  private lastVoice = -1;
  private voiceFree(gap: number): boolean {
    if (this.now - this.lastVoice < gap) return false;
    this.lastVoice = this.now;
    return true;
  }

  /** The stack hit danger height: a startled little "eek!" (and a nervous second one). */
  jellyEek(): void {
    if (!this.ok() || !this.voiceFree(0.5)) return;
    const t = this.now;
    this.voice(t, 0.17, 720, 980, 'ee', 'ee', 0.09);
    this.noise(t + 0.15, 0.03, 0.03, 'highpass', 3500, this.voiceBus); // the "k"
    this.voice(t + 0.24, 0.12, 820, 1050, 'ee', 'ih', 0.05);
  }

  /** A chain: the Jellies watching go "ooh!", a few voices, more of them on longer chains. */
  jellyOoh(chain: number): void {
    if (!this.ok() || !this.voiceFree(0.45)) return;
    const t = this.now + 0.08;
    const n = Math.min(4, chain);
    for (let i = 0; i < n; i++) {
      const p = 330 + i * 70 + Math.random() * 30 + chain * 12;
      this.voice(t + i * 0.03, 0.42, p, p * 1.18, 'oo', 'oh', 0.06 / Math.sqrt(n));
    }
  }

  /** Jar cleared: a happy, relieved "aaah~" chorus. */
  jellyAah(): void {
    if (!this.ok()) return;
    this.lastVoice = this.now;
    const t = this.now + 0.35;
    [440, 554, 659].forEach((p, i) => this.voice(t + i * 0.05, 0.8, p, p * 1.12, 'ah', 'ah', 0.05));
  }

  /**
   * A world top-3 finish: a fanfare that climbs higher the better the place (a full royal run and a
   * sparkle of bells for the crown), then the Jellies cheer "yaaay!" and give a little round of "woo!"s.
   */
  prize(place: 1 | 2 | 3): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    if (ctx.state !== 'running') {
      ctx.resume().then(() => this.prize(place), () => {});
      return;
    }
    const t = this.now + 0.35;
    const run = place === 1 ? [67, 72, 76, 79, 84, 88, 91, 96] : place === 2 ? [67, 72, 76, 79, 84, 88] : [67, 72, 76, 79, 84];
    run.forEach((m, i) => this.marimba(m, t + i * 0.075, 0.85, this.sfxBus));
    const end = t + run.length * 0.075;
    // the big chord at the top
    for (const m of [72, 76, 79, 84]) this.marimba(m + (place === 1 ? 12 : 0), end + 0.05, 0.7, this.sfxBus);
    if (place === 1) [96, 100, 103, 108].forEach((m, i) => this.bell(m, end + 0.3 + i * 0.09, 0.9, this.sfxBus, 1.4));
    // the Jellies cheer: a rising "yaaay!" chorus, then a few scattered "woo!"s
    this.lastVoice = end + 1.6;
    [440, 523, 659, 784].forEach((p, i) => this.voice(end + 0.1 + i * 0.04, 0.75, p, p * 1.3, 'ah', 'ee', 0.08));
    for (let i = 0; i < (place === 1 ? 5 : 3); i++) {
      const p = 600 + Math.random() * 260;
      this.voice(end + 0.75 + i * 0.16 + Math.random() * 0.05, 0.22, p, p * 1.5, 'oo', 'oo', 0.07);
    }
  }

  /**
   * A firework bursting (Journey Champion, 3.24+): a soft low boom, a hiss, and a crackle of tiny pops after it.
   * Kept quiet: a dozen of these go off in a few seconds over the fanfare.
   */
  firework(big = false): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', big ? 150 : 190, t, big ? 0.22 : 0.14, 0.4, this.sfxBus, { freqEnd: 45 });
    this.noise(t, big ? 0.7 : 0.45, big ? 0.09 : 0.06, 'lowpass', 3200, this.sfxBus, 260);
    const n = big ? 9 : 5;
    for (let i = 0; i < n; i++) this.noise(t + 0.18 + Math.random() * 0.55, 0.025, 0.035, 'highpass', 5200 + Math.random() * 3000, this.sfxBus);
  }

  /** One frightened "eep!" (the Toon Blob build-up uses waves of them). */
  private eep(t: number, pitch: number, vel: number): void {
    this.voice(t, 0.09, pitch, pitch * 1.35, 'ih', 'ee', vel);
  }

  /**
   * A Toon Blob says `text`, in its own chipmunk gibberish (animal-talk style: no words, just the music of
   * speech). One quick voiced blip per syllable, its vowel taken from the letters, with a tiny consonant tick
   * in front; spaces and punctuation are little pauses; a "?" lifts the end, a "!" punches it. Fits inside
   * `maxSeconds` (it speeds up for long lines). Returns how long it talks.
   */
  toonTalk(kind: keyof typeof BABBLE, text: string, maxSeconds: number): number {
    return this.talk(BABBLE[kind], text, maxSeconds);
  }

  /** A Jelly talks (its color's voice). */
  jellyTalk(color: number, text: string, maxSeconds: number): number {
    return this.talk(JELLY_BABBLE[color] ?? JELLY_BABBLE[0], text, maxSeconds);
  }

  private talk(b: Babble, text: string, maxSeconds: number): number {
    if (!this.ok()) return 0;
    const clean = text.replace(/\*/g, '').toLowerCase();
    // syllables: runs of letters split into chunks of ~2.4 letters; punctuation and spaces become pauses
    const units: ({ v: Vowel } | { pause: number })[] = [];
    for (const word of clean.split(/(\s+|[.,!?…—-]+)/)) {
      if (!word) continue;
      if (/^\s+$/.test(word)) units.push({ pause: 0.35 });
      else if (/^[.,!?…—-]+$/.test(word)) units.push({ pause: /[.…]/.test(word) ? 0.9 : 0.5 });
      else {
        const n = Math.max(1, Math.round(word.replace(/[^a-z]/g, '').length / 2.4));
        for (let i = 0; i < n; i++) {
          const part = word.slice(Math.floor((i * word.length) / n), Math.floor(((i + 1) * word.length) / n));
          const ch = /[aeiouy]/.exec(part)?.[0] ?? 'a';
          units.push({ v: ({ a: 'ah', e: 'ee', i: 'ih', o: 'oh', u: 'oo', y: 'ee' } as Record<string, Vowel>)[ch] });
        }
      }
    }
    const syl = units.filter((u) => 'v' in u).length;
    if (!syl) return 0;
    const slots = units.reduce((a, u) => a + ('v' in u ? 1 : u.pause), 0);
    const step = Math.min(b.rate, maxSeconds / slots);
    const ask = /\?\s*$/.test(clean);
    const shout = /!\s*$/.test(clean);
    let t = this.now + 0.04;
    let k = 0;
    for (const u of units) {
      if (!('v' in u)) {
        t += step * u.pause;
        continue;
      }
      const pos = syl > 1 ? k / (syl - 1) : 0;
      let f = b.f0;
      switch (b.shape) {
        case 'grumble':
          f *= 1.08 - pos * 0.22 + (Math.random() - 0.5) * 0.08;
          break;
        case 'twang':
          f *= 1 + (k % 3 === 0 ? 0.12 : 0) + (Math.random() - 0.5) * 0.1;
          break;
        case 'smooth':
          f *= 0.92 + Math.sin(pos * Math.PI) * 0.22;
          break;
        case 'smug':
          f *= 1.05 - pos * 0.12 + (Math.random() - 0.5) * 0.05;
          break;
        case 'frantic':
          f *= 1 + (Math.random() - 0.5) * 0.3 + pos * 0.1;
          break;
        case 'singsong':
          f *= k % 2 ? 1.26 : 1; // up a third, down again
          break;
      }
      const last = k === syl - 1;
      if (last && ask) f *= 1.25;
      const dur = step * (last ? 1.6 : 0.85);
      const end = last && ask ? f * 1.3 : last && shout ? f * 0.8 : f * b.bend;
      const vel = (last && shout ? 0.11 : 0.085) * (0.85 + Math.random() * 0.3);
      // a tiny consonant tick in front of most syllables
      if (k % 3 !== 2) this.noise(t, 0.012, 0.025, 'bandpass', 2500 + Math.random() * 2500, this.voiceBus);
      this.voice(t, dur, f, end, u.v, u.v, vel, this.voiceBus, b.formant);
      t += step;
      k++;
    }
    return t - this.now;
  }

  private ok(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  // ------------------------------------------------------------------ sfx

  /** Soft squelch per column moved; each color has its own voice (Ruby low, Cobalt mid, Amber high). */
  move(color = 0): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = mtof(VOICE[color] ?? 69) * (1 + (Math.random() - 0.5) * 0.06);
    this.osc('sine', f, t, 0.09, 0.06, this.trim.move, { freqEnd: f * 0.7 });
    this.osc('triangle', 1650, t, 0.025, 0.02, this.trim.move);
    this.noise(t, 0.035, 0.035, 'lowpass', 700, this.trim.move);
  }

  /** Rubbery squeak: a Drop squished against a wall, or a poked title. */
  squeak(dir = 1): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = 820 + (dir > 0 ? 60 : 0) + Math.random() * 80;
    this.osc('sine', f, t, 0.1, 0.09, this.sfxBus, { freqEnd: f * 1.7 });
    this.osc('sine', f * 1.7, t + 0.07, 0.05, 0.06, this.sfxBus, { freqEnd: f * 1.2 });
  }

  /** Wet "blorp" as a Drop touches down. */
  land(color = 0): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = mtof((VOICE[color] ?? 69) - 12);
    this.osc('sine', f, t, 0.22, 0.12, this.trim.land, { freqEnd: f * 0.45 });
    this.noise(t, 0.07, 0.06, 'lowpass', 500, this.trim.land);
  }

  /** Nervous two-note sting: one Jelly left. */
  lastOne(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.marimba(57 + this.transpose, t, 0.7, this.sfxBus);
    this.marimba(56 + this.transpose, t + 0.22, 0.7, this.sfxBus);
    this.osc('triangle', mtof(45 + this.transpose), t + 0.22, 0.12, 0.4, this.sfxBus);
  }

  rotate(quick: boolean): void {
    if (!this.ok()) return;
    const t = this.now;
    this.marimba(quick ? 91 : 88, t, 0.5, this.trim.rotate);
    this.osc('sine', 420, t, 0.07, 0.08, this.trim.rotate, { freqEnd: 760 }); // bloop as it turns
    if (quick) this.marimba(96, t + 0.05, 0.35, this.trim.rotate);
  }

  lock(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 180, t, 0.5, 0.09, this.trim.lock, { freqEnd: 70 });
    this.noise(t, 0.05, 0.12, 'lowpass', 900, this.trim.lock);
    this.osc('sine', 2400, t + 0.07, 0.03, 0.05, this.trim.lock); // tiny "set" glint
  }

  hardDrop(rows: number): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.06 + rows * 0.006, 0.18, 'bandpass', 3000, this.trim.hardDrop, 500);
  }

  /** Arpeggio note per cascade step, slight random detune so repeats never sound identical. */
  clear(chain: number, jellies: number): void {
    if (!this.ok()) return;
    const t = this.now;
    this.chainNow = chain;
    this.duckMusic(chain);
    // 3.10+: each chain step a little louder than the last (they all came out about the same through the old compressor)
    const out = this.ctx!.createGain();
    out.gain.value = 10 ** (CLEAR_DB[Math.min(chain, CLEAR_DB.length) - 1] / 20);
    out.connect(this.sfxBus);
    const sfx = out;
    const n = CHAIN_NOTES[Math.min(chain - 1, CHAIN_NOTES.length - 1)] + this.transpose;
    const det = (Math.random() - 0.5) * 16;
    this.marimba(n, t, 0.9, sfx, det);
    this.marimba(n + 7, t + 0.045, 0.5, sfx, det);
    if (chain >= 2) {
      this.marimba(n + 12, t + 0.09, 0.45, sfx, det);
      // whee! a slide-whistle swoop that climbs higher each chain step, then sparkly glints
      const top = Math.min(chain, 5);
      this.osc('triangle', mtof(n), t + 0.02, 0.16, 0.28 + top * 0.04, sfx, { attack: 0.03, freqEnd: mtof(n + 12 + top * 3) });
      for (let i = 0; i < top + 1; i++) this.osc('sine', mtof(n + 24 + ((i * 5) % 12)), t + 0.12 + i * 0.05, 0.07, 0.18, sfx);
      if (chain >= 3) this.noise(t, 0.35, 0.07, 'bandpass', 900, sfx, 5000); // crowd-ish whoosh
    }
    void jellies; // 3.10+: each Jelly gets its own colour's voice when it pops (pop()), not one squeal for all
  }

  /**
   * Wet bubbly pops, one per few cells, then a pop of each popped Jelly's own voice. Since 3.10 the bubbles run up the
   * major pentatonic in the stage's key (they were random pitches that clashed with the music), starting one step
   * higher each chain step, so a cascade climbs. `jellies`: the colours of the Jellies that popped.
   */
  pop(cells: number, jellies: readonly number[] = []): void {
    if (!this.ok()) return;
    const t = this.now;
    const notes = popNotes(this.chainNow, Math.min(6, Math.ceil(cells / 2)));
    notes.forEach((m, i) => {
      const tt = t + i * 0.022;
      const f = mtof(m + this.transpose) * 2 ** (((Math.random() - 0.5) * 16) / 1200); // ±8 cents
      this.osc('sine', f, tt, 0.22, 0.06, this.sfxBus, { freqEnd: f * 2 });
    });
    this.noise(t, 0.09, 0.1, 'highpass', 2500, this.sfxBus);
    // the Jellies themselves: at most one voice per colour, a hair apart
    [...new Set(jellies)].slice(0, 3).forEach((c, i) => {
      const v = JELLY_POP[c] ?? JELLY_POP[0];
      this.voice(t + 0.02 + i * 0.04, 0.09, v.f0, v.f0 * v.up, v.from, v.to, v.vel);
    });
    this.chainNow = 1; // a pop with no clear before it (the home screen's) starts at the bottom
  }

  /**
   * A Drop just landed on a Jelly's head (its "oof" face): a short, put-out "hmph". Voices are a seasoning, so at most
   * one every 0.6 s.
   */
  hmph(color = 0): void {
    if (!this.ok() || !this.voiceFree(0.6)) return;
    const f = 260 * (color === 2 ? 1.4 : color === 1 ? 1.15 : 1);
    this.voice(this.now, 0.07, f, f * 0.77, 'oh', 'oo', 0.07);
  }

  /** The music steps back under a clear, -3 dB (-6 dB from chain 3), and comes straight back (DUCK_*). */
  private duckMusic(chain: number): void {
    const g = this.duck.gain;
    const t = this.now;
    const depth = chain >= DUCK_DEEP_FROM ? DUCK_DEEP : DUCK;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.min(1, g.value), t);
    g.linearRampToValueAtTime(depth, t + DUCK_ATTACK);
    g.setValueAtTime(depth, t + DUCK_HOLD);
    g.linearRampToValueAtTime(1, t + DUCK_HOLD + DUCK_RELEASE);
  }

  /** Pneumatic two-tone chime: incoming garbage. */
  garbageWarn(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.12, 0.12, 'bandpass', 1800, this.sfxBus, 4000);
    this.osc('square', mtof(83), t + 0.04, 0.06, 0.12, this.sfxBus);
    this.osc('square', mtof(78), t + 0.16, 0.06, 0.16, this.sfxBus);
  }

  /**
   * Incoming garbage just armed (3.11+): it falls once this Drop locks. A soft wooden creak and two rising notes, in
   * key, quiet: a heads-up, not an alarm (the chime when it arrived was that).
   */
  garbageArm(): void {
    if (!this.ok()) return;
    const t = this.now;
    const k = this.baseKey;
    // about -26 dB peak, under the arrival chime (-23) and the landing (-20)
    this.noise(t, 0.09, 0.02, 'bandpass', 450, this.sfxBus, 900);
    this.osc('triangle', mtof(57 + k), t, 0.038, 0.12, this.sfxBus, { freqEnd: mtof(57 + k) * 1.03 });
    this.osc('triangle', mtof(62 + k), t + 0.11, 0.045, 0.15, this.sfxBus, { freqEnd: mtof(62 + k) * 1.03 });
  }

  /** Squish-O's slam lands: everything that dropped hits bottom with a deep, heavy thud and a wobble. */
  squishLand(rows: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const big = Math.min(1, 0.5 + rows * 0.06);
    this.osc('sine', 95, t, 0.6 * big, 0.3, this.sfxBus, { freqEnd: 36 });
    this.osc('triangle', 60, t, 0.25 * big, 0.22, this.sfxBus, { freqEnd: 30 });
    this.noise(t, 0.2, 0.18 * big, 'lowpass', 500, this.sfxBus);
    this.noise(t + 0.02, 0.1, 0.05, 'bandpass', 1400, this.sfxBus);
  }

  private lastSettle = -1;
  private settleStep = 0;

  /**
   * Pieces falling into place after a pop (3.30+): a soft rubbery "plap-ip", a dull thump with a little bounce back
   * up, pitched by the colour (like the Drop's own landing) and a touch lower the further they fell. Landings close
   * together climb a step each, so a cascade patters down like a run of drops; rate-limited so a whole jar
   * settling is a patter, never a roar. Quieter than the Drop's own landing: the pops and cheers stay on top.
   */
  settle(color: number, rows: number, count: number): void {
    if (!this.ok() || this.now - this.lastSettle < 0.05) return;
    this.settleStep = this.now - this.lastSettle < 0.4 ? Math.min(this.settleStep + 1, 5) : 0;
    this.lastSettle = this.now;
    const t = this.now;
    const vel = Math.min(1, 0.55 + Math.min(rows, 6) * 0.06 + Math.min(count, 6) * 0.04);
    const f = mtof((VOICE[color] ?? 69) - 5 - Math.min(rows, 6) + this.settleStep * 2) * (1 + (Math.random() - 0.5) * 0.04);
    // the plap: a short, falling body with a soft thud of air
    this.osc('sine', f, t, 0.1 * vel, 0.09, this.trim.land, { freqEnd: f * 0.55 });
    this.noise(t, 0.04, 0.045 * vel, 'lowpass', 650, this.trim.land);
    // the -ip: it bounces back up a little
    this.osc('sine', f * 0.9, t + 0.075, 0.05 * vel, 0.07, this.trim.land, { freqEnd: f * 1.5, attack: 0.008 });
  }

  garbageLand(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 120, t, 0.45, 0.16, this.sfxBus, { freqEnd: 45 });
    this.noise(t, 0.14, 0.15, 'lowpass', 600, this.sfxBus);
  }

  speedUp(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.35, 0.1, 'bandpass', 400, this.sfxBus, 5000);
    [72, 76, 79].forEach((m, i) => this.marimba(m + 12, t + i * 0.06, 0.35, this.sfxBus));
  }

  /**
   * The last Jelly's final bow (1.41): the music steps back, a nervous gulp, then a soft drumroll under its last words
   * that tightens into the pop, which lands with a cymbal after `seconds`.
   */
  finale(seconds: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const bang = t + seconds;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setTargetAtTime((this.musicOn ? T.musicVolume : 0) * 0.15, t, 0.08);
    this.osc('sine', 520, t + 0.12, 0.1, 0.16, this.sfxBus, { freqEnd: 230 }); // *gulp*
    for (let s = t + 0.3, gap = 0.12, i = 0; s < bang - 0.03; s += gap, gap = Math.max(0.03, gap * 0.95), i++) {
      const u = (s - t) / seconds;
      this.noise(s, 0.05, 0.012 + 0.05 * u * u, 'bandpass', 1200 + 1800 * u, this.sfxBus);
      if (i % 4 === 0) this.osc('sine', 85 + 50 * u, s, 0.04 + 0.08 * u, 0.08, this.sfxBus, { freqEnd: 60 });
    }
    this.osc('sine', 280, t + 0.9, 0.04, seconds - 0.9, this.sfxBus, { attack: 0.5, freqEnd: 840 }); // rising swell
    this.noise(bang, 1.4, 0.12, 'highpass', 5000, this.sfxBus, 9000); // cymbal
    this.osc('sine', 110, bang, 0.35, 0.35, this.sfxBus, { freqEnd: 45 });
  }

  win(): void {
    if (!this.ok()) return;
    const t = this.now;
    [72, 76, 79, 84, 88, 91].forEach((m, i) => this.marimba(m, t + i * 0.08, 0.8, this.sfxBus));
    this.marimba(96, t + 0.55, 0.9, this.sfxBus);
  }

  /**
   * "Wah wah wah waaah", jelly style: you didn't make it. Three short muted-brass "wahs" sliding down a
   * semitone each, then a long droopy one with a wobbly vibrato that sags in pitch, and a sad little
   * jelly "bloop" at the end. Plays even if the game was paused (it wakes the audio first).
   */
  lose(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxOn) return;
    if (ctx.state !== 'running') {
      ctx.resume().then(() => this.lose(), () => {});
      return;
    }
    const t = ctx.currentTime + 0.03;
    const base = 62 + this.transpose; // D, C#, C, B
    const notes: [number, number, number][] = [
      [base, 0, 0.34],
      [base - 1, 0.4, 0.34],
      [base - 2, 0.8, 0.34],
      [base - 3, 1.2, 1.25],
    ];
    notes.forEach(([m, at, dur], i) => this.wah(mtof(m), t + at, dur, i === notes.length - 1));
    // a sad little jelly sigh: a droopy bloop and a tiny plop
    this.osc('sine', 520, t + 2.5, 0.12, 0.28, this.sfxBus, { freqEnd: 180 });
    this.osc('sine', 260, t + 2.78, 0.1, 0.12, this.sfxBus, { freqEnd: 520 });
  }

  /** One muted-brass "wah": buzzy tone through a filter that opens and closes like a plunger mute. */
  private wah(freq: number, t: number, dur: number, last: boolean): void {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.Q.value = 6;
    filt.frequency.setValueAtTime(260, t);
    filt.frequency.exponentialRampToValueAtTime(1500, t + 0.09);
    filt.frequency.exponentialRampToValueAtTime(last ? 700 : 420, t + dur * 0.8);
    if (last) filt.frequency.exponentialRampToValueAtTime(240, t + dur);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.2, t + 0.04);
    out.gain.setValueAtTime(0.2, t + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    filt.connect(out).connect(this.sfxBus);
    // wobbly vibrato on the long last note, getting deeper as it sags
    let lfo: OscillatorNode | null = null;
    let depth: GainNode | null = null;
    if (last) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5;
      depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(45, t + dur * 0.8);
      lfo.connect(depth);
      lfo.start(t);
      lfo.stop(t + dur + 0.1);
    }
    for (const [type, mult, level] of [['sawtooth', 1, 0.6], ['square', 0.5, 0.25]] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq * mult * 1.02, t); // scoop up into the note
      o.frequency.exponentialRampToValueAtTime(freq * mult, t + 0.06);
      o.frequency.setValueAtTime(freq * mult, t + dur * 0.6);
      o.frequency.exponentialRampToValueAtTime(freq * mult * (last ? 0.9 : 0.985), t + dur); // droop
      g.gain.value = level;
      if (depth) depth.connect(o.detune);
      o.connect(g).connect(filt);
      o.start(t);
      o.stop(t + dur + 0.12);
    }
  }

  private lastPlip = 0;

  /** Level intro: each Jelly appears with a rising bubble blip (rate-limited). */
  plip(i: number, total: number): void {
    if (!this.ok() || this.now - this.lastPlip < 0.035) return;
    this.lastPlip = this.now;
    const m = 67 + Math.round((i / Math.max(1, total)) * 17);
    this.osc('sine', mtof(m), this.now, 0.12, 0.07, this.sfxBus, { freqEnd: mtof(m + 7) });
  }

  /** A result-card tally tick: a tiny, quiet click that climbs with the count (k 0..1). */
  tally(k: number): void {
    if (!this.ok()) return;
    const m = 72 + Math.round(k * 14);
    this.osc('triangle', mtof(m), this.now, 0.04, 0.035, this.sfxBus);
  }

  go(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.marimba(84, t, 0.7, this.sfxBus);
    this.marimba(91, t + 0.07, 0.8, this.sfxBus);
    this.osc('triangle', mtof(96), t + 0.14, 0.12, 0.25, this.sfxBus);
  }

  /** A bored Jelly's bubble-gum bubble pops: a soft smack. */
  gumPop(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.05, 0.16, 'bandpass', 2400, this.sfxBus, 900);
    this.osc('sine', 520, t, 0.07, 0.12, this.sfxBus, { freqEnd: 180 });
  }

  /** A bored Jelly yawns: a slow sliding hum, up then down. */
  yawn(color: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = mtof(64 + color * 3);
    this.osc('triangle', f, t, 0.35, 0.06, this.sfxBus, { freqEnd: f * 1.5 });
    this.osc('triangle', f * 1.5, t + 0.35, 0.6, 0.06, this.sfxBus, { freqEnd: f * 0.75 });
  }

  /** The Jellies cackle when you hit danger: quick wobbly trill. */
  giggle(): void {
    if (!this.ok()) return;
    const t = this.now;
    for (let i = 0; i < 6; i++) {
      const f = mtof(79 + (i % 2) * 3 + Math.floor(i / 2));
      this.osc('square', f, t + i * 0.055, 0.035, 0.05, this.sfxBus, { freqEnd: f * 1.15 });
    }
  }

  /** A color is wiped out: slide-whistle down + poof. */
  faint(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 1100, t, 0.18, 0.5, this.sfxBus, { freqEnd: 180 });
    this.noise(t + 0.45, 0.18, 0.14, 'bandpass', 1200, this.sfxBus, 300);
  }

  /** Jar wobble: rubbery boing. */
  boing(amount: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const o = this.ctx!.createOscillator();
    const g = this.ctx!.createGain();
    const lfo = this.ctx!.createOscillator();
    const lg = this.ctx!.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(320, t + 0.25);
    lfo.frequency.value = 18;
    lg.gain.value = 30;
    lfo.connect(lg).connect(o.frequency);
    this.env(g, t, Math.min(0.35, amount * 5), 0.005, 0.28);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.32);
    lfo.stop(t + 0.32);
  }

  ui(): void {
    if (!this.ok()) return;
    this.marimba(84, this.now, 0.4, this.sfxBus);
  }

  /** A mugshot: the shutter's ka-chik and the flash bulb's whine. */
  snap(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.03, 0.12, 'highpass', 3000, this.sfxBus);
    this.noise(t + 0.06, 0.04, 0.1, 'bandpass', 1800, this.sfxBus);
    this.osc('sine', 2400, t + 0.02, 0.02, 0.4, this.sfxBus, { freqEnd: 5200 });
  }

  // ------------------------------------------------------------------ music

  /** Music key for the stage, in semitones; danger still adds +1 on top. */
  setKey(k: number): void {
    this.baseKey = k;
  }

  /** The stage's flavor (index into STAGE_SOUND): instrument, chords, bass, groove and tempo. `lap` 2+ adds a harmony line. */
  setStage(index: number, lap = 1): void {
    const k = ((index % STAGE_SOUND.length) + STAGE_SOUND.length) % STAGE_SOUND.length;
    this.stageSound = STAGE_SOUND[k];
    this.feverSound = FEVER_SOUND[k % FEVER_SOUND.length];
    this.lap = Math.max(1, lap);
  }

  /** Original (default) or Fever. Takes effect at the next bar line (or at once if the music is stopped). */
  setStyle(style: MusicStyle): void {
    this.wantStyle = style;
    if (this.timer === null) this.style = style;
  }

  private get rushBpm(): number {
    return this.rushTheme >= 0 ? RUSH_THEMES[this.rushTheme].bpm : RUSH_BPM;
  }

  private get fever(): boolean {
    return this.style === 'fever';
  }

  /** The stage's resting tempo. */
  private get baseBpm(): number {
    return (this.fever ? this.feverSound.bpm : this.stageSound.bpm) + (this.lap > 1 ? LAP_BPM : 0);
  }

  /** Fever plays in G; the stage key moves it, kept within -5..+6 so the tune stays in its low, chunky register. */
  private get feverKey(): number {
    return ((((this.baseKey + 5) % 12) + 12) % 12) - 5;
  }

  /** Rising four-note "new stage" flourish, on the stage's own instrument and in its key. */
  stageIn(): void {
    if (!this.ok()) return;
    const t = this.now;
    [72, 76, 79, 84].forEach((n, i) => this.lead(n + this.baseKey, t + i * 0.075, 0.6 - i * 0.05, this.sfxBus));
    this.osc('sine', 300, t, 0.5, 0.08, this.sfxBus, { freqEnd: 900 });
  }

  /**
   * How tense the round is. heat 0→1 speeds the music up by steps (the stage's tempo + up to 30 BPM) and brings in
   * shakers and extra hats; danger adds a low throbbing pulse and lifts the key a semitone;
   * lastOne switches to the suspense groove (heartbeat, tick-tock, creeping riff).
   */
  setTension(heat: number, danger: boolean, lastOne: boolean): void {
    this.wantHeat = Math.max(0, Math.min(1, heat));
    this.wantDanger = danger;
    this.wantLast = lastOne;
  }

  /** Sugar Rush: on the next beat the stage music hands over to the Rush track (see playRushStep), and back after. */
  setRush(on: boolean): void {
    this.wantRush = on;
  }

  /** Music-box / glockenspiel tine: pure fundamental with a long ring, plus bright inharmonic partials that fade fast. */
  private bell(midi: number, t: number, vel: number, dest: AudioNode, ring = 1.1): void {
    const f = mtof(midi);
    this.osc('sine', f, t, 0.22 * vel, ring, dest, { attack: 0.003 });
    this.osc('sine', f, t, 0.08 * vel, ring * 0.9, dest, { attack: 0.003, detune: 7 }); // gentle shimmer
    this.osc('sine', f * 2.76, t, 0.07 * vel, 0.22, dest, { attack: 0.002 });
    this.osc('sine', f * 5.4, t, 0.03 * vel, 0.08, dest, { attack: 0.002 });
  }

  /**
   * The Rush meter just filled: a little music-box chime in the stage's key. A quick sparkle
   * tumbles up the major pentatonic, then two bright "ding-dings" ring out over a soft sugar
   * shimmer. The music dips for a moment so the chime is heard.
   */
  rushReady(): void {
    if (!this.ok()) return;
    const t = this.now;
    const k = this.baseKey;
    // duck the music under the chime, then let it back in
    const mv = this.musicOn ? T.musicVolume : 0;
    const mg = this.musicBus.gain;
    mg.cancelScheduledValues(t);
    mg.setTargetAtTime(mv * 0.35, t, 0.03);
    mg.setTargetAtTime(mv, t + 0.9, 0.25);
    // sparkle run up the pentatonic (C D E G A C E)
    [84, 86, 88, 91, 93, 96, 100].forEach((m, i) => this.bell(m + k, t + i * 0.055, 0.55 + i * 0.05, this.sfxBus, 0.35));
    // ding ... ding! (the fifth, then the octave)
    this.bell(91 + k, t + 0.46, 1, this.sfxBus, 1.0);
    this.bell(96 + k, t + 0.66, 1.1, this.sfxBus, 1.4);
    this.bell(100 + k, t + 0.67, 0.45, this.sfxBus, 1.2); // a third on top: sweet, not shrill
    // sugar fizz: a faint high shimmer of noise under the dings
    this.noise(t + 0.44, 0.7, 0.025, 'highpass', 7000, this.sfxBus, 11000);
  }

  /** Sugar Rush starts: a fizzy upward whoosh into a bright major chord. */
  rushStart(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.35, 0.12, 'bandpass', 500, this.sfxBus, 7000);
    this.osc('triangle', 300, t, 0.14, 0.35, this.sfxBus, { attack: 0.02, freqEnd: 1600 });
    const k = this.baseKey + 2;
    [72, 76, 79, 84].forEach((m) => this.lead(m + k, t + 0.3, 0.5, this.sfxBus));
    this.osc('sine', mtof(96 + k), t + 0.34, 0.08, 0.6, this.sfxBus);
  }

  /** The last seconds of a Sugar Rush: a soft wood-block tick, sharper and higher for the last 3. */
  rushTick(urgent: boolean): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = urgent ? 1760 : 1320;
    this.osc('square', f, t, 0.035, urgent ? 0.09 : 0.06, this.sfxBus, { freqEnd: f * 0.7 });
    this.noise(t, 0.02, urgent ? 0.08 : 0.05, 'highpass', 3000, this.sfxBus);
  }

  /** Sugar Rush over: a short sugary slide back down. */
  rushEnd(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('triangle', 1200, t, 0.1, 0.4, this.sfxBus, { freqEnd: 300 });
    this.marimba(76 + this.baseKey, t + 0.12, 0.45, this.sfxBus);
    this.marimba(72 + this.baseKey, t + 0.24, 0.45, this.sfxBus);
  }

  /** Sugar Crash: the Rush's pops counted out as quick rising dings, then a bright payout chord (more pops, more dings). */
  sugarCrash(pops: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const k = this.baseKey;
    const n = Math.min(10, 3 + Math.floor(pops / 4));
    for (let i = 0; i < n; i++) this.bell(84 + k + ((i * 2) % 12), t + i * 0.05, 0.18, this.sfxBus, 0.18);
    const end = t + n * 0.05 + 0.05;
    [72, 76, 79, 84, 88].forEach((m) => this.lead(m + k, end, 0.6, this.sfxBus));
    this.noise(end, 0.5, 0.04, 'highpass', 6000, this.sfxBus, 12000);
  }

  /** Sugar Shake earned: a little two-note sparkle. */
  shakeEarned(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.bell(91 + this.baseKey, t, 0.3, this.sfxBus, 0.3);
    this.bell(96 + this.baseKey, t + 0.1, 0.4, this.sfxBus, 0.3);
  }

  /** Sugar Shake: the jar rattles (wobbling noise), then a relieved upward slide. */
  sugarShake(): void {
    if (!this.ok()) return;
    const t = this.now;
    for (let i = 0; i < 6; i++) this.noise(t + i * 0.07, 0.06, 0.12, 'bandpass', 800 + (i % 2) * 600, this.sfxBus, 5000);
    this.osc('triangle', 300, t + 0.42, 0.14, 0.45, this.sfxBus, { attack: 0.02, freqEnd: 1400 });
    [76, 79, 84].forEach((m, i) => this.marimba(m + this.baseKey, t + 0.5 + i * 0.08, 0.5, this.sfxBus));
  }

  /** Who-sent-it shooting star: a quick sparkly "wheee" that zips upward. */
  shootingStar(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 900, t, 0.06, 0.3, this.sfxBus, { attack: 0.02, freqEnd: 2400 });
    this.noise(t, 0.35, 0.03, 'bandpass', 3000, this.sfxBus, 9000);
    [0, 1, 2].forEach((i) => this.bell(96 + this.baseKey + i * 4, t + 0.12 + i * 0.06, 0.25, this.sfxBus, 0.25));
  }

  /** "While you were away…": a cheeky, dramatic dun-dun-DUN (2.7+). */
  dunDun(): void {
    if (!this.ok()) return;
    const t = this.now + 0.02;
    const k = this.baseKey;
    [
      [67, 0, 0.16],
      [66, 0.2, 0.16],
      [62, 0.42, 0.7],
    ].forEach(([m, at, dur], i) => {
      this.osc('sawtooth', mtof(m + k - 60 + 48), t + at, dur, i === 2 ? 0.07 : 0.055, this.sfxBus, { attack: 0.01 });
      this.osc('triangle', mtof(m + k - 60 + 36), t + at, dur, 0.09, this.sfxBus, { attack: 0.01 });
    });
    // and a silly wobbly boing to keep it playful
    this.osc('sine', 300, t + 1.15, 0.25, 0.12, this.sfxBus, { freqEnd: 900 });
  }

  /** A skull flag yanked out of the map: a pop. */
  yank(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 260, t, 0.09, 0.22, this.sfxBus, { freqEnd: 1100 });
    this.noise(t + 0.06, 0.08, 0.06, 'bandpass', 2200, this.sfxBus, 900);
  }

  /** A Toon Blob was earned: a cheeky "ta-daa" of two horn blasts and a bell. */
  toonEarned(): void {
    if (!this.ok()) return;
    const t = this.now;
    const k = this.baseKey;
    this.lead(79 + k, t, 0.6, this.sfxBus);
    this.lead(84 + k, t + 0.12, 0.8, this.sfxBus);
    this.bell(96 + k, t + 0.14, 0.7, this.sfxBus, 0.8);
  }

  /** The blob's parachute pops open and it drifts in: a cartoon slide-whistle going down. */
  toonIn(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.12, 0.05, 'bandpass', 900, this.sfxBus, 2500); // fwump: canopy opens
    this.osc('sine', 1800, t + 0.1, 0.08, 0.9, this.sfxBus, { attack: 0.03, freqEnd: 500 });
    this.osc('sine', 1800 * 1.01, t + 0.1, 0.03, 0.9, this.sfxBus, { attack: 0.03, freqEnd: 505 });
  }

  /**
   * A Toon Blob goes off. Boom-Boom: fizz, then a big cartoon boom. Zap-Zany: crackle and a twangy zap. Ka-Poof: magic
   * arpeggio. Squish-O: an accordion wheeze that climbs, then a ten-ton thud and a boing. Dizzy-Tick: an alarm bell that
   * won't stop, a slow-motion slur, then a rubber-band snap back. Copy-Cat: splat, splat, splat, then a rising ripple of pops.
   */
  toonFire(kind: 'boom' | 'zap' | 'slick' | 'squish' | 'tick' | 'copy', secs = TOON_FIRE_FRAMES / FPS): void {
    if (!this.ok()) return;
    const t = this.now;
    const k = this.baseKey;
    const mv = this.musicOn ? T.musicVolume : 0;
    const mg = this.musicBus.gain;
    // the bang lands when the board pops; the music steps back for the whole show and the held moment after
    const bang = t + secs; // shorter for a repeat (3.27+): no eep waves then, just the shriek and the bang
    const d = bang - (t + 0.62); // the power sounds below were timed for a 0.62 s fuse
    mg.cancelScheduledValues(t);
    mg.setTargetAtTime(mv * 0.3, t, 0.05);
    mg.setTargetAtTime(mv, bang + TOON_AFTER_FRAMES / FPS, 0.35);
    // The Jellies react out loud. The blob says its catchphrase first (toonTalk, about the first 0.8 s), so the
    // frightened "eep!"s come in after it, then they all shriek on the bang, then react to what it did.
    this.lastVoice = bang + 1.4;
    for (let w = 0; w < 2 && bang - t > 1.6; w++)
      for (let i = 0; i < 3; i++) this.eep(t + 1.2 + w * 0.32 + i * 0.07, 560 + w * 90 + i * 70 + Math.random() * 40, 0.1 + w * 0.02);
    for (let i = 0; i < 5; i++) {
      const p = 950 + i * 90 + Math.random() * 60;
      this.voice(bang - 0.12 + i * 0.025, 0.34, p, p * 1.25, 'ih', 'ah', 0.11); // "AAAH!"
    }
    // a drumroll that tightens and climbs into the bang (kept under the voices)
    for (let s = t + 0.75, gap = 0.11, i = 0; s < bang - 0.03; s += gap, gap = Math.max(0.035, gap * 0.93), i++) {
      const u = (s - t) / (bang - t);
      this.noise(s, 0.05, 0.02 + 0.04 * u, 'bandpass', 1400 + 1800 * u, this.sfxBus);
      if (i % 4 === 0) this.osc('sine', 90 + 60 * u, s, 0.05 + 0.08 * u, 0.08, this.sfxBus, { freqEnd: 60 });
    }
    this.osc('sine', 300, t + 0.75, 0.05, bang - t - 0.75, this.sfxBus, { attack: 0.5, freqEnd: 900 }); // rising swell
    // ...and once the bang has died down, they react to what it did
    const after = bang + (kind === 'boom' || kind === 'squish' ? 0.55 : 0.4);
    if (kind === 'tick') [330, 392, 440].forEach((f, i) => this.voice(bang + 1.0 + i * 0.08, 1.1, f, f * 0.7, 'ah', 'oo', 0.11)); // a big sleepy yawn
    else if (kind === 'squish') [600, 520, 680].forEach((f, i) => this.voice(after + i * 0.17, 0.28, f, f * 0.7, 'ah', 'oo', 0.13)); // "ow!" "ow!" "ow!"
    else if (kind === 'copy') [430, 500, 470].forEach((f, i) => this.voice(after + i * 0.12, 0.26, f, f * 1.35, 'ah', 'ih', 0.12)); // "huh?"
    else [392, 494, 587, 698].forEach((f, i) => this.voice(after + i * 0.05, 1.2, f, f * 0.9, 'oo', 'oh', 0.11)); // an awed "ooooh"
    if (kind === 'boom') {
      this.noise(t + d, 0.6, 0.05, 'highpass', 3000, this.sfxBus, 6000); // fuse fizz
      const b = t + 0.62 + d;
      this.osc('sine', 120, b, 0.6, 0.7, this.sfxBus, { freqEnd: 35 });
      this.osc('triangle', 220, b, 0.25, 0.35, this.sfxBus, { freqEnd: 60 });
      this.noise(b, 0.8, 0.35, 'lowpass', 1800, this.sfxBus, 200);
    } else if (kind === 'zap') {
      for (let i = 0; i < 6; i++) this.noise(t + d + i * 0.07, 0.05, 0.06, 'bandpass', 4000 + i * 600, this.sfxBus);
      const z = t + 0.62 + d;
      this.osc('sawtooth', 1600, z, 0.14, 0.45, this.sfxBus, { freqEnd: 90 });
      this.osc('square', 800, z, 0.07, 0.3, this.sfxBus, { freqEnd: 120 });
      this.noise(z, 0.4, 0.1, 'bandpass', 2500, this.sfxBus, 600);
    } else if (kind === 'squish') {
      // the bellows pull open (a wheezy chord climbing), then it drops like an anvil
      for (const f of [220, 277, 330]) this.osc('sawtooth', f * 0.5, t + 0.3, 0.025, bang - t - 0.35, this.sfxBus, { attack: 0.4, freqEnd: f });
      this.noise(t + 0.3, bang - t - 0.35, 0.04, 'bandpass', 600, this.sfxBus, 1800);
      this.osc('sine', 1400, bang - 0.22, 0.05, 0.2, this.sfxBus, { freqEnd: 300 }); // the whistle of the fall
      this.osc('sine', 75, bang, 0.8, 0.6, this.sfxBus, { freqEnd: 28 });
      this.noise(bang, 0.5, 0.4, 'lowpass', 900, this.sfxBus, 120);
      this.osc('triangle', 180, bang + 0.12, 0.18, 0.45, this.sfxBus, { freqEnd: 420 }); // boing
    } else if (kind === 'tick') {
      // the alarm: two bells hammered back and forth, faster and faster
      for (let s = t + 0.3, i = 0; s < bang - 0.02; s += Math.max(0.035, 0.09 - (s - t) * 0.04), i++) this.bell((i % 2 ? 98 : 101) + k, s, 0.22, this.sfxBus, 0.25);
      this.bell(98 + k, bang, 0.9, this.sfxBus, 1.6);
      this.bell(101 + k, bang + 0.02, 0.8, this.sfxBus, 1.6);
      this.osc('sine', 660, bang + 0.05, 0.08, 0.8, this.sfxBus, { freqEnd: 180 }); // time slows: everything slurs down
      this.osc('sine', 200, bang + 0.95, 0.07, 0.12, this.sfxBus, { freqEnd: 1300 }); // ...and snaps back: thwip
    } else if (kind === 'copy') {
      // paint splats, one per neighbour, then the whole cluster pops in a rising ripple
      for (let i = 0; i < 5; i++) this.noise(t + 0.4 + i * 0.13, 0.09, 0.12, 'bandpass', 700 + i * 120, this.sfxBus, 250);
      [67, 71, 74, 79, 83, 86].forEach((m, i) => this.marimba(m + k, bang + i * 0.045, 0.6, this.sfxBus));
      this.noise(bang, 0.25, 0.12, 'bandpass', 1200, this.sfxBus, 400);
    } else {
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => this.bell(m + k, t + d + i * 0.07, 0.6 + i * 0.04, this.sfxBus, 0.6));
      this.noise(t + d + 0.45, 0.5, 0.03, 'highpass', 6000, this.sfxBus, 11000);
      this.bell(100 + k, t + 0.62 + d, 1, this.sfxBus, 1.3);
    }
  }

  /** Back-compat: "intense" is just high heat. */
  setIntense(on: boolean): void {
    this.setTension(on ? 0.8 : 0, false, false);
  }

  /** Soft "phew" when danger passes: a breathy sigh that drifts down. */
  phew(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.55, 0.07, 'bandpass', 1400, this.sfxBus, 350);
    this.osc('sine', 640, t + 0.05, 0.07, 0.45, this.sfxBus, { attack: 0.06, freqEnd: 330 });
  }

  startMusic(): void {
    this.menuMode(false); // game music takes over from the menu's
    if (!this.ctx || this.timer !== null) return;
    this.unduck();
    this.step = 0;
    this.style = this.wantStyle;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.anchorTime = this.nextTime;
    this.bpm = this.baseBpm;
    this.heat = 0;
    this.danger = false;
    this.suspense = false;
    this.rush = false;
    // a new level starts calm: forget how tense the last one ended (it ended nearly at full heat)
    this.wantHeat = 0;
    this.wantDanger = false;
    this.wantLast = false;
    this.wantRush = false;
    this.transpose = this.fever ? this.feverKey : this.baseKey;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stopMusic(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }

  // ------------------------------------------------------------------ menu music (1.37)

  /**
   * The menus are showing (on) or not. On: the menu theme fades in, as soon as there is sound (browsers wait
   * for the first touch, see unlock). Off: it fades out.
   */
  menuMode(on: boolean): void {
    this.wantMenu = on;
    if (on) {
      if (this.ctx && this.menuTimer === null && this.timer === null) this.playMenu();
    } else this.haltMenu();
  }

  /** Journey map (2.0+): the menu music player plays the map's own tune (Marker March) instead of the menu's. */
  private onMap = false;
  mapMode(on: boolean): void {
    if (on === this.onMap) return;
    this.onMap = on;
    this.menuStep = 0; // the other tune starts from its top
  }

  setMenuTheme(i: number): void {
    const n = Math.max(0, Math.min(MENU_THEMES.length - 1, i | 0));
    if (n === this.menuTheme) return;
    this.menuTheme = n;
    this.menuStep = 0; // a new tune starts from its top
  }

  /** -1: the original Sugar Rush tune; 0–2: RUSH_THEMES. */
  setRushTheme(i: number): void {
    this.rushTheme = i >= 0 && i < RUSH_THEMES.length ? i | 0 : -1;
  }

  /** Music lab: hear a menu theme or a Sugar Rush tune for a few seconds in place of the menu music. */
  previewTheme(kind: 'menu' | 'rush', i: number, seconds = 12): void {
    if (!this.ctx) return;
    window.clearTimeout(this.menuOverrideTimer);
    const theme = kind === 'menu' ? MENU_THEMES[i] : RUSH_THEMES[i];
    if (!theme) return;
    this.menuOverride = { theme, k: kind === 'rush' ? this.baseKey - 4 : 0 };
    this.menuStep = 0;
    this.stopMusic();
    if (this.menuTimer === null) this.playMenu();
    this.menuOverrideTimer = window.setTimeout(() => {
      this.menuOverride = null;
      this.menuStep = 0;
      if (!this.wantMenu) this.haltMenu();
    }, seconds * 1000);
  }

  /**
   * Back to full music volume. The final bow ducks the music to 15% and never brings it back itself (the level is
   * over), so a new level or the menu has to; before 1.50 nothing did, and every level after the first win played
   * quietly.
   */
  private unduck(): void {
    const ctx = this.ctx!;
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? T.musicVolume : 0, ctx.currentTime, 0.05);
  }

  private playMenu(): void {
    const ctx = this.ctx!;
    this.unduck();
    this.menuNext = ctx.currentTime + 0.1;
    const g = this.menuBus.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(Math.max(0.0001, g.value), ctx.currentTime);
    g.linearRampToValueAtTime(T.menuVolume, ctx.currentTime + 1.6); // a slow, gentle fade-in
    this.menuTimer = window.setInterval(() => this.scheduleMenu(), 25);
  }

  private haltMenu(): void {
    if (this.menuTimer === null || this.menuOverride) return;
    window.clearInterval(this.menuTimer);
    this.menuTimer = null;
    const ctx = this.ctx!;
    const g = this.menuBus.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
  }

  private scheduleMenu(): void {
    const ctx = this.ctx!;
    while (this.menuNext < ctx.currentTime + 0.12) {
      const o = this.menuOverride;
      const th = o?.theme ?? (this.onMap ? MAP_THEME : MENU_THEMES[this.menuTheme]);
      const s = this.menuStep % (th.stepsPerBar * th.bars);
      const sixteenth = 60 / th.bpm / 4;
      th.play(this.kit, s, this.menuNext + (s % 2 ? (th.swing ?? 0) * sixteenth : 0), this.menuBus, o?.k ?? 0);
      this.menuNext += sixteenth;
      this.menuStep++;
    }
  }

  /** 0→1 through the current beat; jellies bob on it. Returns 0 if music isn't running. */
  beatPhase(): number {
    if (!this.ctx || this.timer === null) return 0;
    const beat = 60 / this.bpm;
    const x = (this.ctx.currentTime - this.anchorTime) / beat;
    return ((x % 1) + 1) % 1;
  }

  private schedule(): void {
    const ctx = this.ctx!;
    while (this.nextTime < ctx.currentTime + 0.12) {
      let s = this.step % (this.fever ? 128 : 64);
      // a style change starts its tune from the top on the next bar line
      if (this.step % 16 === 0 && this.style !== this.wantStyle) {
        this.style = this.wantStyle;
        this.step = 0;
        s = 0;
      }
      const key = this.fever ? this.feverKey : this.baseKey;
      if (s % 4 === 0) {
        // the suspense groove and danger pulse can come in on any beat
        this.suspense = this.wantLast;
        this.danger = this.wantDanger;
        if (this.rush !== this.wantRush) {
          this.rush = this.wantRush;
          this.transpose = key + (this.wantDanger ? 1 : 0) + (this.rush ? 2 : 0);
          // the Rush track has its own tempo and starts from its top; leaving it, the stage tune picks up again
          this.rushStep = 0;
          this.bpm = this.rush ? this.rushBpm : this.baseBpm + (this.fever ? 15 : 30);
          this.anchorTime = this.nextTime;
        }
      }
      if (s % 16 === 0) {
        // tempo, layers and key change only on bar lines, so the groove never stumbles
        this.heat = this.wantDanger || this.rush ? 1 : this.wantHeat;
        // Fever is already quick: heat adds at most +15 BPM so it stays steady and playable
        const lift = this.fever ? Math.round(this.heat * 3) * 5 : Math.round(this.heat * 6) * 5;
        const bpm = this.suspense && !this.rush ? this.baseBpm + 8 : this.baseBpm + lift;
        const tr = key + (this.wantDanger ? 1 : 0) + (this.rush ? 2 : 0);
        this.bpm = this.rush ? this.rushBpm : bpm;
        this.transpose = tr;
        this.anchorTime = this.nextTime;
      }
      if (this.rush && this.rushTheme >= 0) {
        const th = RUSH_THEMES[this.rushTheme];
        const rs = this.rushStep++ % (th.stepsPerBar * th.bars);
        th.play(this.kit, rs, this.nextTime, this.musicBus, (this.fever ? this.feverKey : this.baseKey) - 4);
      } else if (this.rush) this.playRushStep(this.rushStep++ % 64, this.nextTime);
      else this.playStep(s, this.nextTime);
      this.nextTime += 60 / this.bpm / 4;
      this.step++;
    }
  }

  /** The stage's lead instrument. */
  private lead(midi: number, t: number, vel: number, dest: AudioNode): void {
    const f = mtof(midi);
    switch (this.stageSound.voice) {
      case 'bubble': // a blip that pops up into the note
        this.osc('sine', f * 0.72, t, 0.3 * vel, 0.05, dest, { freqEnd: f });
        this.osc('sine', f, t + 0.03, 0.38 * vel, 0.24, dest);
        break;
      case 'pluck':
        this.osc('triangle', f, t, 0.42 * vel, 0.22, dest);
        this.osc('sine', f * 2, t, 0.1 * vel, 0.05, dest);
        break;
      case 'fizz': // short buzzy pop with a fizzy tick
        this.osc('square', f, t, 0.08 * vel, 0.08, dest);
        this.osc('sine', f, t, 0.3 * vel, 0.2, dest);
        this.noise(t, 0.02, 0.05 * vel, 'highpass', 8000, dest);
        break;
      case 'steel': // steel-pan-ish: bright near-harmonic partials
        this.osc('sine', f, t, 0.36 * vel, 0.5, dest, { attack: 0.006 });
        this.osc('sine', f * 2, t, 0.17 * vel, 0.32, dest, { detune: 8 });
        this.osc('sine', f * 3.01, t, 0.07 * vel, 0.18, dest);
        break;
      case 'kalimba':
        this.osc('sine', f, t, 0.46 * vel, 0.4, dest);
        this.osc('sine', f * 5.4, t, 0.1 * vel, 0.04, dest);
        break;
      case 'musicbox': // an octave up, tinkly and long
        this.osc('sine', f * 2, t, 0.3 * vel, 0.8, dest);
        this.osc('sine', f * 8, t, 0.05 * vel, 0.07, dest);
        break;
      case 'organ': // two slightly detuned reeds, like a fizzy soda organ
        this.osc('triangle', f, t, 0.22 * vel, 0.28, dest, { attack: 0.02, detune: -8 });
        this.osc('triangle', f, t, 0.22 * vel, 0.28, dest, { attack: 0.02, detune: 8 });
        this.osc('sine', f * 2, t, 0.06 * vel, 0.2, dest);
        break;
      case 'bell':
        this.osc('sine', f, t, 0.3 * vel, 0.9, dest);
        this.osc('sine', f * 2.76, t, 0.1 * vel, 0.4, dest);
        this.osc('sine', f * 5.4, t, 0.04 * vel, 0.15, dest);
        break;
      case 'chime': // shimmery, an octave up, with a soft echo
        this.osc('sine', f * 2, t, 0.24 * vel, 0.6, dest);
        this.osc('sine', f * 6, t, 0.05 * vel, 0.2, dest);
        this.osc('sine', f * 2, t + (60 / this.bpm) * 0.75, 0.08 * vel, 0.5, dest);
        break;
      default:
        this.marimba(midi, t, vel, dest);
    }
  }

  /** Fever's lead: the stage's instrument, held for the note's length. */
  private feverLead(m: number, t: number, dur: number, vel: number, dest: AudioNode): void {
    const f = mtof(m);
    const ctx = this.ctx!;
    switch (this.feverSound.voice) {
      case 'square':
        this.osc('square', f, t, 0.07 * vel, dur, dest);
        this.osc('triangle', f, t, 0.1 * vel, dur, dest);
        break;
      case 'vibes':
        this.osc('sine', f, t, 0.3 * vel, dur * 1.4, dest);
        this.osc('sine', f * 4, t, 0.05 * vel, 0.08, dest);
        this.osc('sine', f / 2, t, 0.06 * vel, dur, dest);
        break;
      case 'organ':
        this.osc('triangle', f, t, 0.17 * vel, dur, dest, { attack: 0.015, detune: -7 });
        this.osc('triangle', f, t, 0.17 * vel, dur, dest, { attack: 0.015, detune: 7 });
        this.osc('square', f / 2, t, 0.03 * vel, dur, dest, { attack: 0.015 });
        break;
      case 'brass': {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(700, t);
        lp.frequency.exponentialRampToValueAtTime(2400, t + 0.06);
        lp.Q.value = 1.5;
        lp.connect(dest);
        this.osc('sawtooth', f, t, 0.11 * vel, dur, lp, { attack: 0.02 });
        this.osc('sawtooth', f, t, 0.07 * vel, dur, lp, { attack: 0.02, detune: 9 });
        break;
      }
      case 'clav': {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f * 3;
        bp.Q.value = 1.2;
        bp.connect(dest);
        this.osc('square', f, t, 0.3 * vel, Math.min(dur, 0.22), bp);
        this.osc('triangle', f, t, 0.1 * vel, dur, dest);
        break;
      }
      default: // piano: a bright square edge over a round triangle, with a soft octave below
        this.osc('square', f, t, 0.05 * vel, dur * 0.8, dest);
        this.osc('triangle', f, t, 0.13 * vel, dur, dest);
        this.osc('triangle', f / 2, t, 0.06 * vel, dur * 0.8, dest);
    }
  }

  /** One 16th of Fever. Everything lands on 8ths: steady enough to play along to without thinking. */
  private playFeverStep(s: number, t: number): void {
    const bus = this.musicBus;
    const fs = this.feverSound;
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const tr = this.transpose;
    const sixteenth = 60 / this.bpm / 4;
    const chord = FEVER_CHORDS[bar][i < 8 ? 0 : 1];
    const heat = this.heat;
    // bass: steady 8ths, doubled in octaves
    if (i % 2 === 0) {
      const k = i / 2;
      const split = FEVER_CHORDS[bar][0] !== FEVER_CHORDS[bar][1];
      const next = FEVER_CHORDS[(bar + 1) % 8][0].root;
      const m = k === 7 && !split ? next - 1 : chord.root + FEVER_WALK[k % 8 === 7 ? 6 : k];
      const f = mtof(m + tr);
      this.osc('triangle', f / 2, t, 0.42, sixteenth * 1.7, bus);
      this.osc('triangle', f, t, 0.3, sixteenth * 1.7, bus);
      this.osc('square', f, t, 0.03, sixteenth * 1.4, bus);
    }
    // chord pulse
    if ((fs.comp === 'pah' && i % 4 === 2) || (fs.comp === 'beat' && i % 4 === 0)) {
      for (const n of chord.tones.slice(0, 3)) this.osc('square', mtof(n + tr), t, 0.022, sixteenth * 0.9, bus);
      this.osc('triangle', mtof(chord.tones[3] + 12 + tr), t, 0.05, sixteenth * 0.9, bus);
    }
    // the tune
    for (const n of FEVER_TUNE[bar]) {
      if (n.at !== i) continue;
      const dur = n.len * sixteenth * 0.92;
      this.feverLead(n.m + tr, t, dur, 1, bus);
      // later laps: a soft octave above the tune
      if (this.lap > 1) this.feverLead(n.m + 12 + tr, t, dur, 0.3, bus);
    }
    // heating up: a light 8th-note sparkle an octave up
    if (heat >= 0.6 && i % 2 === 0) this.osc('sine', mtof(chord.tones[(i >> 1) % 4] + 24 + tr), t, 0.035, 0.08, bus);
    // danger: a low throbbing pulse on every eighth
    if (this.danger && i % 2 === 0) this.osc('sine', mtof(chord.root + 12 + tr), t, 0.18, 0.16, bus, { attack: 0.03 });
    // drums: kick, snap on 2 and 4, 8th hats; a shaker joins as it heats up
    if (fs.kick === 'four' ? i % 4 === 0 : i % 8 === 0) this.osc('sine', 140, t, i % 8 === 0 ? 0.6 : 0.45, 0.14, bus, { freqEnd: 44 });
    if (i === 4 || i === 12) this.noise(t, 0.1, 0.17, 'bandpass', 1900, bus);
    if (i % 2 === 0) this.noise(t, 0.03, i % 4 === 0 ? 0.07 : 0.05, 'highpass', 8000, bus);
    if (heat >= 0.35 && i % 2 === 1) this.noise(t, 0.03, 0.035, 'bandpass', 6000, bus);
    // Sugar Rush: a twinkly candy arpeggio two octaves up on every 8th
    if (this.rush && i % 2 === 0) this.osc('sine', mtof(chord.tones[(i >> 1) % 4] + 24 + tr), t, 0.05, 0.12, bus);
  }

  /**
   * Sugar Rush's own track: a hurried, tiptoeing celesta tune in a mischievous minor key over
   * plucked pizzicato bass and a ticking music-box beat. Our own tune, written in the spirit of a
   * sugar-plum dance: chromatic creeps, sudden little runs, then a leading tone back home. 4 bars, looped.
   */
  private playRushStep(s: number, t: number): void {
    const bus = this.musicBus;
    const k = (this.fever ? this.feverKey : this.baseKey) - 4; // E minor around the stage's key
    const bar = Math.floor(s / 16) % 4;
    const i = s % 16;
    const lap = Math.floor(this.rushStep / 64) % 2; // every other pass, a high echo joins in
    const m = RUSH_MEL[bar][i];
    if (m) {
      this.bell(m + k, t, 0.55, bus, 0.3);
      if (lap) this.bell(m + 12 + k, t + 0.012, 0.18, bus, 0.18);
    }
    // pizzicato bass on the eighths: root, fifth, octave, fifth
    if (i % 2 === 0) {
      const root = RUSH_ROOTS[bar] + k;
      const n = root + [0, 7, 12, 7][(i / 2) % 4];
      this.osc('triangle', mtof(n), t, 0.3, 0.12, bus);
      this.osc('sine', mtof(n) * 2, t, 0.06, 0.05, bus);
    }
    // a soft kick on 1 and 3, a ticking hat on every eighth, a sugar sparkle at the end of bar 4
    if (i === 0 || i === 8) this.osc('sine', 120, t, 0.32, 0.1, bus, { freqEnd: 45 });
    if (i % 2 === 0) this.noise(t, 0.015, i % 4 === 2 ? 0.04 : 0.025, 'highpass', 7500, bus);
    if (bar === 3 && i === 14) this.noise(t, 0.4, 0.03, 'highpass', 6000, bus, 11000);
  }

  private playStep(s: number, t0: number): void {
    const bus = this.musicBus;
    const st = this.stageSound;
    if (this.fever && !(this.suspense && !this.rush)) {
      this.playFeverStep(s, t0);
      return;
    }
    const chord = this.fever ? FEVER_CHORDS[Math.floor(s / 16) % 8][0] : PROGS[st.prog][Math.floor(s / 16) % 4];
    const i = s % 16;
    const tr = this.transpose;
    const sixteenth = 60 / this.bpm / 4;
    const t = t0 + (i % 2 === 1 ? this.stageSound.swing * sixteenth : 0);

    if (this.suspense && !this.rush) {
      // one Jelly left: hush down to a heartbeat, a tick-tock and a creeping two-note riff
      if (i === 0 || i === 8) this.osc('sine', 110, t, 0.55, 0.16, bus, { freqEnd: 40 }); // lub
      if (i === 3 || i === 11) this.osc('sine', 95, t, 0.32, 0.12, bus, { freqEnd: 38 }); // dub
      if (i === 0) this.osc('triangle', mtof(chord.root + tr), t, 0.2, 0.9, bus);
      if (i % 4 === 0) {
        this.osc('square', i % 8 === 0 ? 2100 : 1600, t, 0.025, 0.012, bus); // tick… tock
        this.noise(t, 0.012, 0.03, 'highpass', 6000, bus);
      }
      if (i === 6) this.lead(chord.tones[0] + tr, t, 0.32, bus);
      if (i === 14) this.lead(chord.tones[0] + 1 + tr, t, 0.32, bus);
      return;
    }

    const heat = this.heat;
    // calm stages: a soft held chord under each bar
    if (st.pad && i === 0)
      for (const n of chord.tones.slice(0, 3)) this.osc('triangle', mtof(n - 12 + tr), t, 0.045, (60 / this.bpm) * 3.8, bus, { attack: 0.25 });
    const b = BASSES[st.bass][i];
    if (b !== null) {
      const f = mtof(chord.root + b + tr);
      this.osc('triangle', f, t, 0.55, 0.22, bus);
      this.osc('square', f, t, 0.05, 0.12, bus);
    }
    const m = MELS[st.mel][i];
    if (m !== null) {
      this.lead(chord.tones[m] + tr, t, i % 4 === 0 ? 0.55 : 0.35, bus);
      // later laps: a quieter harmony a chord tone above
      if (this.lap > 1) this.lead(chord.tones[(m + 1) % 4] + (m === 3 ? 12 : 0) + tr, t, i % 4 === 0 ? 0.22 : 0.14, bus);
    }
    // heating up: an offbeat sparkle an octave up
    if (heat >= 0.6 && i % 2 === 1) this.lead(chord.tones[(i >> 1) % 4] + 12 + tr, t, 0.16, bus);
    // danger: a low throbbing pulse on every eighth
    if (this.danger && i % 2 === 0) this.osc('sine', mtof(chord.root + tr), t, 0.2, 0.16, bus, { attack: 0.03, freqEnd: mtof(chord.root + tr) * 0.94 });

    this.drums(st.beat, i, t, heat, bus);
    if (i % 4 === 2 || (heat >= 0.6 && i % 2 === 1)) this.noise(t, 0.025, 0.08, 'highpass', 7000, bus); // hat
    if (heat >= 0.35) this.noise(t, 0.03, i % 2 === 0 ? 0.035 : 0.05, 'bandpass', 6000, bus); // shaker
    // Sugar Rush: a twinkly candy arpeggio two octaves up on every 16th
    if (this.rush) this.osc('sine', mtof(chord.tones[i % 4] + 24 + tr), t, 0.05, 0.12, bus);
  }

  /** Kick and snare for the stage's groove (hats and shakers are shared, in playStep). */
  private drums(beat: Beat, i: number, t: number, heat: number, bus: AudioNode): void {
    const kick = (v: number) => this.osc('sine', 130, t, v, 0.12, bus, { freqEnd: 42 });
    const snap = (v: number) => this.noise(t, 0.08, v, 'bandpass', 1800, bus);
    const rim = () => this.osc('square', 1900, t, 0.03, 0.02, bus);
    switch (beat) {
      case 'four':
        if (i % 4 === 0) kick(i % 8 === 0 ? 0.6 : 0.45);
        if (i === 4 || i === 12) snap(0.13);
        break;
      case 'half':
        if (i === 0 || (heat >= 0.6 && i === 10)) kick(0.55);
        if (i === 8) snap(0.18);
        break;
      case 'soft':
        if (i === 0 || i === 8 || (heat >= 0.8 && i === 14)) kick(0.45);
        if (i === 4 || i === 12) rim();
        break;
      case 'shuffle':
        if (i === 0 || i === 10 || (heat >= 0.8 && i === 6)) kick(0.55);
        if (i === 4 || i === 12) snap(0.15);
        if (i === 7 || i === 15) this.noise(t, 0.03, 0.06, 'bandpass', 3000, bus); // ghost
        break;
      default: // pop
        if (i === 0 || i === 8) kick(0.6);
        if (heat >= 0.8 && (i === 6 || i === 14)) this.osc('sine', 120, t, 0.35, 0.1, bus, { freqEnd: 42 }); // extra kick when it's hot
        if (i === 4 || i === 12) snap(0.16);
    }
  }
}

export const audio = new AudioEngine();
