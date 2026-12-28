/** Grid: x 0..7 left→right, y 0..17 bottom→top. Rows 16–17 are the hidden buffer above the jar neck. */
export const W = 8;
export const VISIBLE_H = 16;
export const H = 18;

export const SPAWN_X = 3;
export const SPAWN_Y = 15;

/** Simulation runs at a fixed 60 Hz; every timer below is in frames. */
export const FPS = 60;
export const LOCK_DELAY_FRAMES = 48; // 0.8 s of grace after a Drop touches down on Level 1 (300 ms before 1.5, 500 ms in 1.5)
/** The landing grace tightens with level, to this by Level 20: 0.77 s since 3.6 (0.6 s in 1.45–3.5, 0.5 s in 1.40–1.44, no tightening before). */
export const LOCK_DELAY_MIN_FRAMES = 46;
/** The level (0-based) where the level-scaled timings bottom out: Level 20. */
export const LATE_LEVEL = 19;
/** After a hard drop the Drop slams down but waits this long before locking (still movable/turnable); 1.6+. */
export const HARD_DROP_GRACE_FRAMES = 20;
export const MAX_LOCK_RESETS = 8; // moving/rotating while resting restarts that grace, up to 8 times
/** A new Drop hovers at the top this long before it starts to fall: thinking time that doesn't shrink as the stack grows. */
export const SPAWN_HOVER_FRAMES = { low: 40, med: 36, hi: 24 } as const; // ≈ 0.67 s / 0.6 s / 0.4 s
/** Later levels shave the hover, evenly down to this share of it by Level 20 (60% since 1.45; 50% in 1.40–1.44, 75% before). */
export const HOVER_MIN_SHARE = 0.6;
export const OVERTIME_HOVER_FRAMES = 12; // versus overtime: 0.2 s, so close matches still end
export const CLEAR_FRAMES = 13; // ~220 ms pop
/** The last Jelly's final bow (solo, 1.41+): the pop that clears the jar takes this long instead (1.6 s). */
export const FINALE_FRAMES = 96;
export const FALL_FRAMES = 3; // 50 ms per cell = 20 cells/sec cascade fall
export const QUICK_TURN_FRAMES = 15; // 250 ms double-tap window for the 180° swap
export const INPUT_BUFFER_FRAMES = 8; // ~133 ms: inputs pressed during clears/spawn carry into the next Drop

export const MIN_RUN = 4;

/** Duet (4.3+): a gift only lands where the column has this row free, so one can never fill the jar's mouth. */
export const GIFT_MAX_Y = 12;

// Sugar Rush (solo): chains and pops fill a meter; spending it makes 3 in a row pop for a few seconds.
export const RUSH_RUN = 3;
export const RUSH_FRAMES = 30 * 60; // 30 s
/** Gravity during a Rush, as a fraction of normal: a little slow-motion. */
export const RUSH_GRAVITY = 0.6;
/**
 * In a Rush, a Drop resting where it would pop something sets after this short beat instead of the full landing
 * grace (3.25+): 3 in a row should pop the moment it's lined up, not 0.8 s later. Sliding or turning it still
 * restarts the beat (within MAX_LOCK_RESETS), so passing over a match on the way somewhere else doesn't set it.
 */
export const RUSH_POP_LOCK_FRAMES = 8; // ~133 ms
export const RUSH_SCORE_MULT = 2;
/** Meter gained per line cleared, per Jelly popped, and per chain step past the first (1.45: about 35% slower than 0.05 / 0.05 / 0.1). */
export const RUSH_PER_LINE = 0.035;
export const RUSH_PER_JELLY = 0.035;
export const RUSH_PER_CHAIN = 0.065;
/** After a Rush ends the meter recharges: it can't fill again until this many Drops have landed (1.45+). */
export const RUSH_COOLDOWN_DROPS = 20;
/**
 * Scoring (2.0+, a tenth of the old scale so long runs stay readable; the boards started a new season with it).
 * A Jelly popped scores JELLY_POINTS, doubling for each further Jelly in the same cascade up to ×2^(JELLY_DOUBLINGS)
 * (10, 20, 40, 80, then 160 each), times the speed's multiplier, doubled in a Sugar Rush.
 * Before 2.0: 100 a Jelly, doubling up to ×32, and 200 a cell for a Toon Blob blast.
 */
export const JELLY_POINTS = 10;
export const JELLY_DOUBLINGS = 4;
/** Each cell a Toon Blob's blast takes out (not the blob itself), times the speed, doubled in a Rush. */
export const TOON_CELL_POINTS = 20;
/**
 * Sugar Crash (2.0+): when a Rush ends (or the level is cleared during one), everything it popped is paid out at
 * once: CRASH_PER_POP2 × pops², rounded (pops capped at CRASH_MAX_POPS), × the speed's score multiplier.
 * 30 pops: 180, 60 (a typical good Rush): 720, 100: 2,000. About a level's worth for a great Rush, never more.
 */
export const CRASH_PER_POP2 = 0.2;
export const CRASH_MAX_POPS = 100;
/** The Sugar Crash for `pops` pieces popped in one Rush, before the speed's multiplier (3.3+: one formula for the
 * game, the points card and the live tag under the lollipop). */
export function sugarCrashBase(pops: number): number {
  return Math.round(CRASH_PER_POP2 * Math.min(pops, CRASH_MAX_POPS) ** 2);
}
/** Sugar Shake (Endless, 2.0+): a Crash of at least this many pops earns the run's one rescue. */
export const SHAKE_MIN_POPS = 30;
/** The Shake melts every loose half from this row up (Jellies stay). */
export const SHAKE_FROM_Y = 9;
/**
 * Last-Jelly mercy (2.0+): with this many Jellies or fewer left, if none of the last MERCY_WINDOW Drops (the one
 * just dealt and the one showing next included) had a remaining Jelly's color, the Drop coming into view brings one.
 */
export const MERCY_JELLIES = 2;
export const MERCY_WINDOW = 4;
/**
 * Efficiency bonus (2.0+, solo): clearing a level in fewer Drops than its par pays PAR_POINTS for each Drop under,
 * at most PAR_CAP, plus CLEAN_POINTS if at most CLEAN_MAX loose halves are left in the jar; both × the speed.
 * Endless par is PAR_BASE + PAR_PER_JELLY a Jelly; Journey's comes from the bot (journeyTuning).
 */
export const PAR_POINTS = 20;
export const PAR_CAP = 2000;
export const PAR_BASE = 10;
export const PAR_PER_JELLY = 3.5;
export const CLEAN_POINTS = 500;
export const CLEAN_MAX = 4;
export const DANGER_ROW = 13;

export const PIECES_PER_SPEEDUP = 10; // 8 in 1.40–1.44
export const SPEEDUP_FACTOR = 1.14; // 1.12 before 1.15
/** 3.6+: the speed-ups within a level stop at this many times its starting speed (they ran on to the speed's cap before). */
export const SPEEDUP_MAX = 1.6;
export const SOFT_DROP_MULT = 10;
export const MAX_GRAVITY = 60; // rows/sec ceiling for soft drop
/**
 * Hold to guide (3.16+): a held finger sends the Drop to the row just above it at least this fast (rows/s, or the
 * soft-drop speed if that's faster), then the Drop waits there once (GUIDE_WAIT_FRAMES) so it can be slid and turned.
 */
export const GUIDE_GRAVITY = 40;
/** The guided Drop's one wait on Level 1: 0.6 s, shrinking like the spawn hover to HOVER_MIN_SHARE of it by Level 20. */
export const GUIDE_WAIT_FRAMES = 36;
/** Versus overtime: 0.2 s, so close matches still end. */
export const OVERTIME_GUIDE_WAIT_FRAMES = 12;

export const SPEEDS = {
  // 1.45: halfway back from the 1.40 speed crunch (1.8 / 3.2 / 5 in 1.40–1.44, 1.5 / 2.5 / 4 before)
  low: { base: 1.65, max: 12, scoreMult: 1 },
  med: { base: 2.85, max: 20, scoreMult: 2 },
  hi: { base: 4.5, max: 30, scoreMult: 3 },
} as const;

/** Base gravity grows every level: ×(1 + step·level), capped. Level 20 ≈ ×2.14 (1.45+; 0.07 / ×2.4 in 1.40–1.44, 0.045 / ×2 before, 0.035 before 1.15). */
export const LEVEL_SPEED_STEP = 0.06;
export const LEVEL_SPEED_MAX = 2.2;

export const MAX_GARBAGE_PER_DROP = 4;
export const MAX_LEVEL = 20;

// Rainbow Ribbon (3.33+), the secret world after the Journey
export const CHAMELEON_FRAMES = 36; // ~0.6 s: the board holds while the Jellies shift flavor
export const RELAY_FRAMES = 54; // ~0.9 s: the next jar of a Relay drops in before play goes on
