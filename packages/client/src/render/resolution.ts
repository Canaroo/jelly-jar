/**
 * How sharp the canvas is drawn (3.31+).
 *
 * 3.8 capped it at 2× (on a 3× phone that's 4 pixels per point instead of 9: less heat and battery). 3.31 goes back
 * up to the screen's own density, 3× at most, so outlines and faces are crisp on the phones most players have, and
 * steps back to 2× on its own when that costs too much:
 *  - frames slip: in play, the typical frame takes clearly longer than the screen's refresh, two checks in a row;
 *  - the battery is low and not charging (where the browser says so: Android Chrome; iPhones don't).
 * A step down for slipping frames is remembered for a week, so a phone that can't keep up starts at 2× next time
 * instead of stuttering for the first few seconds of every launch. Phones at 2× or less are unaffected.
 */

/** The sharpest the game ever draws. */
export const MAX_RESOLUTION = 3;
/** What it falls back to (3.8–3.30's cap). */
export const SAFE_RESOLUTION = 2;

const KEY = 'jellyjar.lowres';
const REMEMBER_MS = 7 * 24 * 3600_000;

const dpr = () => window.devicePixelRatio || 1;

function rememberedLow(): boolean {
  try {
    const at = Number(localStorage.getItem(KEY));
    return at > 0 && Date.now() - at < REMEMBER_MS;
  } catch {
    return false;
  }
}

let cap = rememberedLow() ? SAFE_RESOLUTION : MAX_RESOLUTION;
let lowBattery = false;

/** The resolution to draw at now. */
export function renderRes(): number {
  return Math.min(dpr(), lowBattery ? SAFE_RESOLUTION : cap);
}

/** Called when renderRes() changes, so the canvas and anything baked can be redrawn. */
let onChange: (() => void) | null = null;

let shown = 0;
function changed(): void {
  const r = renderRes();
  if (r === shown) return;
  shown = r;
  onChange?.();
}

/** Starts watching (once the renderer is up): `apply` sets the new resolution and redraws. */
export function watchResolution(apply: () => void): void {
  shown = renderRes();
  onChange = apply;
  if (dpr() <= SAFE_RESOLUTION) return; // nothing to step down from
  probeRefresh();
  const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryLike> };
  nav
    .getBattery?.()
    .then((b) => {
      const check = () => {
        lowBattery = !b.charging && b.level <= 0.2;
        changed();
      };
      check();
      b.addEventListener('levelchange', check);
      b.addEventListener('chargingchange', check);
    })
    .catch(() => {});
}

interface BatteryLike {
  charging: boolean;
  level: number;
  addEventListener(type: string, fn: () => void): void;
}

/** Frame times of the screens phones have (144, 120, 90, 60 Hz), in ms. */
const RATES = [1000 / 144, 1000 / 120, 1000 / 90, 1000 / 60];
/**
 * The screen's frame time (ms): the fastest common rate the quickest frames keep up with. Raw animation frames are
 * timed at start-up (the game's own ticker is capped off the play screen), and every check can lower it. A phone
 * already slow at start-up still counts as at least 60 Hz, so a slow probe can't excuse slow play.
 */
let refresh = 0;
function snap(fast: number): number {
  return RATES.find((r) => fast <= r * 1.15) ?? RATES[RATES.length - 1];
}
function lowerRefresh(sorted: number[]): void {
  const r = snap(sorted[Math.floor(sorted.length * 0.1)]);
  refresh = refresh ? Math.min(refresh, r) : r;
}
function probeRefresh(): void {
  const times: number[] = [];
  let last = 0;
  const step = (t: number) => {
    if (last) times.push(t - last);
    last = t;
    if (times.length < 60) requestAnimationFrame(step);
    else lowerRefresh(times.sort((a, b) => a - b));
  };
  requestAnimationFrame(step);
}

/**
 * A check is 90 frames, or 1.5 s if that comes first (a slow phone shouldn't take half a minute to be noticed), and
 * its typical (median) frame has to be SLIP times the refresh to count.
 */
const WINDOW = 90;
const WINDOW_MS = 1500;
const MIN_FRAMES = 20;
let windowMs = 0;
const SLIP = 1.3;
const STRIKES = 2;
const deltas: number[] = [];
let strikes = 0;

/**
 * Feed every play-screen frame time (ms) while the game is running and visible. Two checks in a row whose median
 * frame is 30% over the screen's refresh step the drawing down to 2×.
 */
export function noteFrame(ms: number): void {
  if (cap <= SAFE_RESOLUTION || !refresh || dpr() <= SAFE_RESOLUTION) return;
  deltas.push(ms);
  windowMs += ms;
  if (deltas.length < WINDOW && (windowMs < WINDOW_MS || deltas.length < MIN_FRAMES)) return;
  windowMs = 0;
  deltas.sort((a, b) => a - b);
  lowerRefresh(deltas);
  const median = deltas[deltas.length >> 1];
  deltas.length = 0;
  // the ticker counts whole milliseconds (a 16.7 ms frame reads 16), hence the +1
  strikes = median > refresh * SLIP + 1 ? strikes + 1 : 0;
  if (strikes < STRIKES) return;
  cap = SAFE_RESOLUTION;
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* fine: it just measures again next launch */
  }
  changed();
}

/** A play-screen gap (a pause, a menu, the app in the background): start the next check fresh. */
export function resetFrames(): void {
  if (!deltas.length && !strikes) return;
  deltas.length = 0;
  windowMs = 0;
  strikes = 0;
}
