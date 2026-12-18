import { describe, expect, it } from 'vitest';
import { POP_HOLD_END, POP_IMPACT, POP_SQUASH_X, POP_SQUASH_Y, POP_SWELL_END, hitstopFor, popPose } from '../src/render/pop';
import { chainPulseMs } from '../src/haptics';

const SWELL = 0.28; // the tuning default
const PEAK = 1 + SWELL * 1.07;

describe('pop shape (3.9)', () => {
  it('starts with an impact: squashed onto its base and fully white', () => {
    const end = popPose(POP_IMPACT - 1e-6, SWELL);
    expect(end.sx).toBeCloseTo(1 + POP_SQUASH_X, 3);
    expect(end.sy).toBeCloseTo(1 - POP_SQUASH_Y, 3);
    expect(end.ay).toBe(1);
    expect(popPose(0, SWELL).flash).toBe(1);
    expect(end.flash).toBe(1);
  });

  it('swells past full size, then holds still at it', () => {
    let top = 0;
    for (let k = POP_IMPACT; k < POP_SWELL_END; k += 0.005) top = Math.max(top, popPose(k, SWELL).sx);
    expect(top).toBeGreaterThan(PEAK); // the overshoot
    const hold = popPose((POP_SWELL_END + POP_HOLD_END) / 2, SWELL);
    expect(hold.sx).toBeCloseTo(PEAK, 6);
    expect(hold.sy).toBeCloseTo(PEAK, 6);
    expect(hold.wob).toBe(0);
  });

  it('bursts bigger and whiter at the end', () => {
    const last = popPose(1, SWELL);
    expect(last.sx).toBeGreaterThan(PEAK);
    expect(last.flash).toBeGreaterThan(popPose(POP_HOLD_END, SWELL).flash);
  });

  it('never jumps between frames (no pops in the pop)', () => {
    // one game frame of a 13-frame clear is about 0.077 of it; check much finer than that
    let prev = popPose(0, SWELL);
    for (let k = 0.002; k <= 1; k += 0.002) {
      const p = popPose(k, SWELL);
      for (const key of ['sx', 'sy', 'ay', 'flash', 'wob'] as const) expect(Math.abs(p[key] - prev[key])).toBeLessThan(0.06);
      prev = p;
    }
  });

  it('follows the tuning panel: no swell, no growth', () => {
    expect(popPose((POP_SWELL_END + POP_HOLD_END) / 2, 0).sx).toBe(1);
  });
});

describe('chain hitstop and vibration (3.9)', () => {
  it('freezes the jar a frame per step from 2, at most 4 steps', () => {
    expect(hitstopFor(1)).toBe(0);
    expect(hitstopFor(2)).toBeCloseTo(0.066, 6);
    expect(hitstopFor(4)).toBeCloseTo(0.132, 6);
    expect(hitstopFor(9)).toBeCloseTo(0.132, 6);
  });

  it('vibrates once per step, longer each step, up to 50 ms', () => {
    expect(chainPulseMs(1)).toBe(18);
    expect(chainPulseMs(2)).toBe(26);
    expect(chainPulseMs(4)).toBe(42);
    expect(chainPulseMs(8)).toBe(50);
  });
});
