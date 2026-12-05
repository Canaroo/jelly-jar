/** Grid: x 0..7 left→right, y 0..17 bottom→top. Rows 16–17 are the hidden buffer above the jar neck. */
export const W = 8;
export const VISIBLE_H = 16;
export const H = 18;

export const SPAWN_X = 3;
export const SPAWN_Y = 15;

/** Simulation runs at a fixed 60 Hz; every timer below is in frames. */
export const FPS = 60;
export const LOCK_DELAY_FRAMES = 18; // 300 ms
export const MAX_LOCK_RESETS = 3;
export const CLEAR_FRAMES = 13; // ~220 ms pop
export const FALL_FRAMES = 3; // 50 ms per cell = 20 cells/sec cascade fall
export const QUICK_TURN_FRAMES = 15; // 250 ms double-tap window for the 180° swap
export const INPUT_BUFFER_FRAMES = 8; // ~133 ms: inputs pressed during clears/spawn carry into the next Drop

export const MIN_RUN = 4;
export const DANGER_ROW = 13;

export const PIECES_PER_SPEEDUP = 10;
export const SPEEDUP_FACTOR = 1.12;
export const SOFT_DROP_MULT = 10;
export const MAX_GRAVITY = 60; // rows/sec ceiling for soft drop

export const SPEEDS = {
  low: { base: 1.5, max: 12, scoreMult: 1 },
  med: { base: 2.5, max: 20, scoreMult: 2 },
  hi: { base: 4.0, max: 30, scoreMult: 3 },
} as const;

/** Base gravity grows a little every level: ×(1 + step·level), capped. Level 20 ≈ ×1.7. */
export const LEVEL_SPEED_STEP = 0.035;
export const LEVEL_SPEED_MAX = 2.0;

export const MAX_GARBAGE_PER_DROP = 4;
export const MAX_LEVEL = 20;
