import { easeOutBack } from './jelly';

/**
 * The shape of a plain pop (3.9+), over the clear's ~217 ms (the game's timing is unchanged; this is drawing only).
 *
 * 1. Impact (first 15%, about 2 frames): the cell squashes down onto its base and flashes full white.
 * 2. Swell (to 69%): it springs up past full size with a little overshoot, trembling more and more, as the flash fades.
 * 3. Hold (to 77%, one frame): it sits still at full size, the beat before the pop.
 * 4. Burst (to the end): it puffs out further and whitens, and the pop's droplets take over.
 *
 * Before 3.9 the cell swelled and whitened in a straight line, which read as fading rather than popping.
 */
export const POP_IMPACT = 0.15;
export const POP_SWELL_END = 0.69;
export const POP_HOLD_END = 0.77;
/** How far the impact frame squashes the cell: wider by this, shorter by POP_SQUASH_Y. */
export const POP_SQUASH_X = 0.08;
export const POP_SQUASH_Y = 0.1;
/** The flash the swell fades to, and the extra size and flash of the burst. */
const SWELL_FLASH = 0.4;
const BURST_GROW = 0.1;
const BURST_FLASH = 0.8;

export interface PopPose {
  sx: number;
  sy: number;
  /** Anchor height (0..1 of the cell) the scale works from: the base on impact, easing to the middle. */
  ay: number;
  /** White flash, 0..1 (before the tuning panel's flash strength). */
  flash: number;
  /** How hard it trembles, 0..1. */
  wob: number;
}

/**
 * @param k how far through the clear, 0..1 (Game.clearProgress)
 * @param swell the tuning panel's "Match swell" (the full size is a touch above 1 + swell, as before)
 */
export function popPose(k: number, swell: number): PopPose {
  const peak = 1 + swell * 1.07;
  const p = Math.max(0, Math.min(1, k));
  if (p < POP_IMPACT) {
    const u = p / POP_IMPACT;
    const e = 1 - (1 - u) * (1 - u);
    return { sx: 1 + POP_SQUASH_X * e, sy: 1 - POP_SQUASH_Y * e, ay: 1, flash: 1, wob: 0 };
  }
  if (p < POP_SWELL_END) {
    const u = (p - POP_IMPACT) / (POP_SWELL_END - POP_IMPACT);
    const s = 1 + (peak - 1) * easeOutBack(u);
    const left = (1 - u) * (1 - u); // the squash lets go as it springs up
    return {
      sx: s + POP_SQUASH_X * left,
      sy: s - POP_SQUASH_Y * left,
      ay: 1 - 0.5 * Math.min(1, u / 0.3),
      flash: 1 - (1 - SWELL_FLASH) * u,
      wob: u < 0.8 ? u : 4 * (1 - u), // grows, then settles just before the hold so it doesn't snap still
    };
  }
  if (p < POP_HOLD_END) return { sx: peak, sy: peak, ay: 0.5, flash: SWELL_FLASH, wob: 0 };
  const v = (p - POP_HOLD_END) / (1 - POP_HOLD_END);
  const s = peak + BURST_GROW * v;
  return { sx: s, sy: s, ay: 0.5, flash: SWELL_FLASH + (BURST_FLASH - SWELL_FLASH) * v, wob: 0 };
}

/** Chains freeze the jar's decoration (not the game) for this long per step on the impact frame, up to HITSTOP_MAX_STEPS. */
export const HITSTOP_S = 0.033;
export const HITSTOP_MAX_STEPS = 4;
export function hitstopFor(chain: number): number {
  return chain >= 2 ? HITSTOP_S * Math.min(chain, HITSTOP_MAX_STEPS) : 0;
}
