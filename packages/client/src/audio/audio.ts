/**
 * Fully procedural audio (Web Audio, zero asset files):
 *  - marimba-style voices for UI/rotation and the cascade arpeggio
 *  - noise-based whooshes, splats and hats
 *  - a 4-bar marimba + synth-bass loop at 125 BPM that shifts to 145 BPM, +1 semitone, when intense
 */

import { T } from '../tuning';

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);

// cascade arpeggio from the GDD: C5 D5 E5 G5 A5 C6, then keep climbing the pentatonic
const CHAIN_NOTES = [72, 74, 76, 79, 81, 84, 86, 88];

// I – vi – IV – V in C
const CHORDS = [
  { root: 36, tones: [60, 64, 67, 72] },
  { root: 33, tones: [57, 60, 64, 69] },
  { root: 41, tones: [53, 57, 60, 65] },
  { root: 43, tones: [55, 59, 62, 67] },
];
// per-16th bass: semitone offsets from root (null = rest)
const BASS = [0, null, null, 12, null, null, 0, null, 7, null, 0, null, null, 12, 10, null];
// per-16th marimba: index into chord tones (null = rest)
const MEL = [0, null, 2, 1, null, 3, 2, null, 1, null, 2, 3, null, 2, 1, null];

/** Per-color voice for squelches (MIDI): Ruby low, Cobalt middle, Amber high. */
const VOICE = [64, 69, 74];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private timer: number | null = null;

  sfxOn = true;
  musicOn = true;

  private step = 0;
  private nextTime = 0;
  private bpm = 125;
  private transpose = 0;
  private baseKey = 0;
  private wantIntense = false;
  private anchorTime = 0; // time of a downbeat at the current tempo, for beatPhase()

  /** Must be called from a user gesture (iOS/Chrome autoplay rules). */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx({ latencyHint: 'interactive' });
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? T.sfxVolume : 0;
      this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? T.musicVolume : 0;
      this.musicBus.connect(this.master);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }

  setMusicOn(on: boolean): void {
    this.musicOn = on;
    this.applyVolumes();
  }

  setSfxOn(on: boolean): void {
    this.sfxOn = on;
    this.applyVolumes();
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? T.musicVolume : 0, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.sfxOn ? T.sfxVolume : 0, this.ctx.currentTime, 0.02);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  resume(): void {
    void this.ctx?.resume();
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

  private ok(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  // ------------------------------------------------------------------ sfx

  /** Soft squelch per column moved; each color has its own voice (Ruby low, Cobalt mid, Amber high). */
  move(color = 0): void {
    if (!this.ok()) return;
    const t = this.now;
    const f = mtof(VOICE[color] ?? 69) * (1 + (Math.random() - 0.5) * 0.06);
    this.osc('sine', f, t, 0.09, 0.06, this.sfxBus, { freqEnd: f * 0.7 });
    this.osc('triangle', 1650, t, 0.025, 0.02, this.sfxBus);
    this.noise(t, 0.035, 0.035, 'lowpass', 700, this.sfxBus);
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
    this.osc('sine', f, t, 0.22, 0.12, this.sfxBus, { freqEnd: f * 0.45 });
    this.noise(t, 0.07, 0.06, 'lowpass', 500, this.sfxBus);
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
    this.marimba(quick ? 91 : 88, t, 0.5, this.sfxBus);
    this.osc('sine', 420, t, 0.07, 0.08, this.sfxBus, { freqEnd: 760 }); // bloop as it turns
    if (quick) this.marimba(96, t + 0.05, 0.35, this.sfxBus);
  }

  lock(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.osc('sine', 180, t, 0.5, 0.09, this.sfxBus, { freqEnd: 70 });
    this.noise(t, 0.05, 0.12, 'lowpass', 900, this.sfxBus);
    this.osc('sine', 2400, t + 0.07, 0.03, 0.05, this.sfxBus); // tiny "set" glint
  }

  hardDrop(rows: number): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.06 + rows * 0.006, 0.18, 'bandpass', 3000, this.sfxBus, 500);
  }

  /** Arpeggio note per cascade step, slight random detune so repeats never sound identical. */
  clear(chain: number, jellies: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const n = CHAIN_NOTES[Math.min(chain - 1, CHAIN_NOTES.length - 1)] + this.transpose;
    const det = (Math.random() - 0.5) * 16;
    this.marimba(n, t, 0.9, this.sfxBus, det);
    this.marimba(n + 7, t + 0.045, 0.5, this.sfxBus, det);
    if (chain >= 2) {
      this.marimba(n + 12, t + 0.09, 0.45, this.sfxBus, det);
      // whee! a slide-whistle swoop that climbs higher each chain step, then sparkly glints
      const top = Math.min(chain, 5);
      this.osc('triangle', mtof(n), t + 0.02, 0.16, 0.28 + top * 0.04, this.sfxBus, { attack: 0.03, freqEnd: mtof(n + 12 + top * 3) });
      for (let i = 0; i < top + 1; i++) this.osc('sine', mtof(n + 24 + ((i * 5) % 12)), t + 0.12 + i * 0.05, 0.07, 0.18, this.sfxBus);
      if (chain >= 3) this.noise(t, 0.35, 0.07, 'bandpass', 900, this.sfxBus, 5000); // crowd-ish whoosh
    }
    if (jellies > 0) this.osc('sine', 520, t, 0.12, 0.12, this.sfxBus, { freqEnd: 1300 }); // jelly squeal
  }

  /** Wet bubbly pops, one per few cells. */
  pop(cells: number): void {
    if (!this.ok()) return;
    const t = this.now;
    const n = Math.min(6, Math.ceil(cells / 2));
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.022 + Math.random() * 0.01;
      const f = 300 + Math.random() * 500;
      this.osc('sine', f, tt, 0.22, 0.06, this.sfxBus, { freqEnd: f * 2.6 });
    }
    this.noise(t, 0.09, 0.1, 'highpass', 2500, this.sfxBus);
  }

  /** Pneumatic two-tone chime: incoming garbage. */
  garbageWarn(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.noise(t, 0.12, 0.12, 'bandpass', 1800, this.sfxBus, 4000);
    this.osc('square', mtof(83), t + 0.04, 0.06, 0.12, this.sfxBus);
    this.osc('square', mtof(78), t + 0.16, 0.06, 0.16, this.sfxBus);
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

  go(): void {
    if (!this.ok()) return;
    const t = this.now;
    this.marimba(84, t, 0.7, this.sfxBus);
    this.marimba(91, t + 0.07, 0.8, this.sfxBus);
    this.osc('triangle', mtof(96), t + 0.14, 0.12, 0.25, this.sfxBus);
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

  // ------------------------------------------------------------------ music

  /** Music key for the stage, in semitones; danger still adds +1 on top. */
  setKey(k: number): void {
    this.baseKey = k;
  }

  /** Rising four-note "new stage" flourish in the stage's key. */
  stageIn(): void {
    if (!this.ok()) return;
    const t = this.now;
    [72, 76, 79, 84].forEach((n, i) => this.marimba(n + this.baseKey, t + i * 0.075, 0.55 - i * 0.05, this.sfxBus));
    this.osc('sine', 300, t, 0.5, 0.08, this.sfxBus, { freqEnd: 900 });
  }

  setIntense(on: boolean): void {
    this.wantIntense = on;
  }

  startMusic(): void {
    if (!this.ctx || this.timer !== null) return;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.anchorTime = this.nextTime;
    this.bpm = 125;
    this.transpose = this.baseKey;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  stopMusic(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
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
      const s = this.step % 64;
      if (s % 16 === 0) {
        // apply tempo/key change only on bar lines
        const bpm = this.wantIntense ? 145 : 125;
        const tr = this.baseKey + (this.wantIntense ? 1 : 0);
        if (bpm !== this.bpm || tr !== this.transpose) {
          this.bpm = bpm;
          this.transpose = tr;
        }
        this.anchorTime = this.nextTime;
      }
      this.playStep(s, this.nextTime);
      this.nextTime += 60 / this.bpm / 4;
      this.step++;
    }
  }

  private playStep(s: number, t: number): void {
    const bus = this.musicBus;
    const chord = CHORDS[Math.floor(s / 16)];
    const i = s % 16;
    const tr = this.transpose;
    const intense = this.bpm > 130;

    const b = BASS[i];
    if (b !== null) {
      const f = mtof(chord.root + b + tr);
      this.osc('triangle', f, t, 0.55, 0.22, bus);
      this.osc('square', f, t, 0.05, 0.12, bus);
    }
    const m = MEL[i];
    if (m !== null) this.marimba(chord.tones[m] + tr, t, i % 4 === 0 ? 0.55 : 0.35, bus);
    if (intense && i % 2 === 1) this.marimba(chord.tones[(i >> 1) % 4] + 12 + tr, t, 0.18, bus);

    if (i === 0 || i === 8) this.osc('sine', 130, t, 0.6, 0.12, bus, { freqEnd: 42 }); // kick
    if (i === 4 || i === 12) this.noise(t, 0.08, 0.16, 'bandpass', 1800, bus); // snap
    if (i % 4 === 2 || (intense && i % 2 === 1)) this.noise(t, 0.025, 0.08, 'highpass', 7000, bus); // hat
  }
}

export const audio = new AudioEngine();
