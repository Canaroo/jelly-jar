/**
 * Every "juice" number in one place, live-editable from the tuning panel (press ` or add ?tune).
 * Overrides persist in localStorage; "Copy JSON" in the panel gives you values to paste back here as new defaults.
 */
export const DEFAULTS = {
  // motion
  shake: 1, // multiplier on the GDD shake table (2px/80ms … 6px/180ms)
  squash: 0.22, // landing compression (fraction of cell height)
  swell: 0.28, // matched-cell swell before the pop
  flash: 1, // white flash strength on matched cells
  wobble: 1, // idle Jelly wobble
  beatBob: 1, // Jelly bob on the music downbeat
  panic: 1, // panic/worried wobble intensity
  eyeTrack: 1, // how strongly Jellies' eyes follow the falling Drop
  idleLife: 1, // idle hops and fidgets
  dropTween: 38, // Drop slide/rotate smoothing speed (0 = snap, higher = snappier)
  jarJiggle: 1, // jar body wobble on hard drops, chains, garbage
  introSpeed: 1, // level-start pop-in speed
  // particles
  droplets: 1, // droplet count multiplier
  dropletSpeed: 1,
  dropletLife: 1,
  stainAlpha: 0.28,
  stainLife: 1.5, // seconds
  tintAlpha: 0.1, // jar liquid tint after pops
  trailAlpha: 0.35, // hard-drop streak
  bubbles: 12,
  // text
  popupSize: 1,
  // audio
  musicVolume: 0.32,
  /** Menu music, relative to the music volume (it's meant to sit low and calm). */
  menuVolume: 0.8,
  sfxVolume: 1,
  // haptics
  hapticScale: 1, // multiplies every vibration duration
  moveHaptic: 1, // 0 = no tick on column steps
};

export type Tuning = typeof DEFAULTS;
export type TuneKey = keyof Tuning;

export interface Knob {
  key: TuneKey;
  label: string;
  min: number;
  max: number;
  step: number;
}

export const KNOBS: { group: string; knobs: Knob[] }[] = [
  {
    group: 'Motion',
    knobs: [
      { key: 'shake', label: 'Screen shake', min: 0, max: 3, step: 0.1 },
      { key: 'squash', label: 'Landing squash', min: 0, max: 0.5, step: 0.01 },
      { key: 'swell', label: 'Match swell', min: 0, max: 0.6, step: 0.01 },
      { key: 'flash', label: 'Match flash', min: 0, max: 1, step: 0.05 },
      { key: 'wobble', label: 'Idle wobble', min: 0, max: 3, step: 0.1 },
      { key: 'beatBob', label: 'Beat bob', min: 0, max: 3, step: 0.1 },
      { key: 'panic', label: 'Panic intensity', min: 0, max: 3, step: 0.1 },
      { key: 'eyeTrack', label: 'Eye tracking', min: 0, max: 1, step: 0.05 },
      { key: 'idleLife', label: 'Idle hops', min: 0, max: 3, step: 0.1 },
      { key: 'dropTween', label: 'Drop smoothing (0 = snap)', min: 0, max: 80, step: 1 },
      { key: 'jarJiggle', label: 'Jar jiggle', min: 0, max: 3, step: 0.1 },
      { key: 'introSpeed', label: 'Intro speed', min: 0.3, max: 3, step: 0.1 },
    ],
  },
  {
    group: 'Particles',
    knobs: [
      { key: 'droplets', label: 'Droplet count', min: 0, max: 3, step: 0.1 },
      { key: 'dropletSpeed', label: 'Droplet speed', min: 0.2, max: 2.5, step: 0.05 },
      { key: 'dropletLife', label: 'Droplet life', min: 0.2, max: 3, step: 0.05 },
      { key: 'stainAlpha', label: 'Splatter opacity', min: 0, max: 0.8, step: 0.02 },
      { key: 'stainLife', label: 'Splatter seconds', min: 0, max: 5, step: 0.1 },
      { key: 'tintAlpha', label: 'Jar tint', min: 0, max: 0.4, step: 0.01 },
      { key: 'trailAlpha', label: 'Hard-drop trail', min: 0, max: 1, step: 0.05 },
      { key: 'bubbles', label: 'Ambient bubbles', min: 0, max: 40, step: 1 },
      { key: 'popupSize', label: 'Popup text size', min: 0.4, max: 2, step: 0.05 },
    ],
  },
  {
    group: 'Audio & haptics',
    knobs: [
      { key: 'musicVolume', label: 'Music volume', min: 0, max: 1, step: 0.02 },
      { key: 'menuVolume', label: 'Menu music', min: 0, max: 1.5, step: 0.05 },
      { key: 'sfxVolume', label: 'SFX volume', min: 0, max: 1.5, step: 0.05 },
      { key: 'hapticScale', label: 'Haptic strength', min: 0, max: 3, step: 0.1 },
      { key: 'moveHaptic', label: 'Move tick (0/1)', min: 0, max: 1, step: 1 },
    ],
  },
];

const KEY = 'jellyjar.tuning';

function load(): Tuning {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const t = { ...DEFAULTS };
    for (const k of Object.keys(DEFAULTS) as TuneKey[]) if (typeof saved[k] === 'number') t[k] = saved[k];
    return t;
  } catch {
    return { ...DEFAULTS };
  }
}

/** Live tuning values. Read these every frame; never cache them. */
export const T: Tuning = load();

const listeners = new Set<() => void>();
export function onTune(fn: () => void): void {
  listeners.add(fn);
}

function persist(): void {
  try {
    const diff: Partial<Tuning> = {};
    for (const k of Object.keys(DEFAULTS) as TuneKey[]) if (T[k] !== DEFAULTS[k]) diff[k] = T[k];
    localStorage.setItem(KEY, JSON.stringify(diff));
  } catch {
    /* storage blocked */
  }
  listeners.forEach((fn) => fn());
}

export function setTune(k: TuneKey, v: number): void {
  T[k] = v;
  persist();
}

export function resetTune(): void {
  Object.assign(T, DEFAULTS);
  persist();
}

/** Only values that differ from the defaults. */
export function tuneDiff(): Partial<Tuning> {
  const d: Partial<Tuning> = {};
  for (const k of Object.keys(DEFAULTS) as TuneKey[]) if (T[k] !== DEFAULTS[k]) d[k] = T[k];
  return d;
}

export const reducedMotion = (() => {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)');
  } catch {
    return null;
  }
})();
