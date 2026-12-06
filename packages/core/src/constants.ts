/** Grid: x 0..7 left→right, y 0..17 bottom→top. Rows 16–17 are the hidden buffer above the jar neck. */
export const W = 8;
export const VISIBLE_H = 16;
export const H = 18;

export const SPAWN_X = 3;
export const SPAWN_Y = 15;

/** Simulation runs at a fixed 60 Hz; every timer below is in frames. */
export const FPS = 60;
export const LOCK_DELAY_FRAMES = 48; // 0.8 s of grace after a Drop touches down (300 ms before 1.5, 500 ms in 1.5)
/** After a hard drop the Drop slams down but waits this long before locking (still movable/turnable); 1.6+. */
export const HARD_DROP_GRACE_FRAMES = 20;
export const MAX_LOCK_RESETS = 8; // moving/rotating while resting restarts that grace, up to 8 times
/** A new Drop hovers at the top this long before it starts to fall: thinking time that doesn't shrink as the stack grows. */
export const SPAWN_HOVER_FRAMES = { low: 40, med: 36, hi: 24 } as const; // ≈ 0.67 s / 0.6 s / 0.4 s
/** Later levels shave the hover a little: 1 frame every 2 levels, never below this share of it (1.15+). */
export const HOVER_MIN_SHARE = 0.75;
export const OVERTIME_HOVER_FRAMES = 12; // versus overtime: 0.2 s, so close matches still end
export const CLEAR_FRAMES = 13; // ~220 ms pop
export const FALL_FRAMES = 3; // 50 ms per cell = 20 cells/sec cascade fall
export const QUICK_TURN_FRAMES = 15; // 250 ms double-tap window for the 180° swap
export const INPUT_BUFFER_FRAMES = 8; // ~133 ms: inputs pressed during clears/spawn carry into the next Drop

export const MIN_RUN = 4;

// Sugar Rush (solo): chains and pops fill a meter; spending it makes 3 in a row pop for a few seconds.
export const RUSH_RUN = 3;
export const RUSH_FRAMES = 30 * 60; // 30 s
/** Gravity during a Rush, as a fraction of normal: a little slow-motion. */
export const RUSH_GRAVITY = 0.6;
export const RUSH_SCORE_MULT = 2;
/** Meter gained per line cleared, per Jelly popped, and per chain step past the first. */
export const RUSH_PER_LINE = 0.05;
export const RUSH_PER_JELLY = 0.05;
export const RUSH_PER_CHAIN = 0.1;
export const DANGER_ROW = 13;

export const PIECES_PER_SPEEDUP = 10;
export const SPEEDUP_FACTOR = 1.14; // 1.12 before 1.15
export const SOFT_DROP_MULT = 10;
export const MAX_GRAVITY = 60; // rows/sec ceiling for soft drop

export const SPEEDS = {
  low: { base: 1.5, max: 12, scoreMult: 1 },
  med: { base: 2.5, max: 20, scoreMult: 2 },
  hi: { base: 4.0, max: 30, scoreMult: 3 },
} as const;

/** Base gravity grows a little every level: ×(1 + step·level), capped. Level 20 ≈ ×1.86 (0.035 / ×1.67 before 1.15). */
export const LEVEL_SPEED_STEP = 0.045;
export const LEVEL_SPEED_MAX = 2.0;

export const MAX_GARBAGE_PER_DROP = 4;
export const MAX_LEVEL = 20;
