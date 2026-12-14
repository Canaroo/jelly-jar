import { SPAWN_Y, W, type ActiveDrop, type Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 12; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
/** "Hold to drop faster" (a setting): a finger held this still for this long speeds the Drop down. */
const HOLD_MS = 380;
/** The Drop moves a column once the finger is this far (in columns) past halfway: no flicker at edges. */
const HYSTERESIS = 0.2;
/*
 * Flick down to drop (2.6+). Judged only as the finger lifts, from its last FLICK_WINDOW_MS, and it must pass
 * every test, so a fast sideways swipe that sags a little at its end can't slam the Drop:
 *  - strict: the stroke never moved the Drop sideways, and the finger never strayed more than
 *    FLICK_SLIDE_COLS columns sideways (aiming is one stroke, dropping is another)
 *  - steep: within FLICK_ANGLE of straight down, both at the end and over the whole stroke
 *  - quick and long enough: FLICK_MIN_SPEED px/ms at the end, and FLICK_MIN_COLS columns down overall
 *  - the same Drop it gripped, not one that spawned meanwhile, and not a frozen (free-grip) Drop
 */
const FLICK_WINDOW_MS = 110;
const FLICK_MIN_SPEED = 0.6;
const FLICK_MIN_COLS = 1.3;
const FLICK_SLIDE_COLS = 0.6;
/** tan(25°): sideways travel allowed per pixel down. */
const FLICK_ANGLE = 0.47;

interface Track {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
  /** Free grip (a frozen Dizzy-Tick Drop): the finger y and Drop row that are attached (null until frozen). */
  anchorY: number | null;
  anchorRow: number;
  row: number | null;
  /** Which Drop the grip holds (the game's count of locked Drops when it was gripped). */
  drop: number;
  /** Grip: the finger x and Drop column that are "attached" (null until the first frame with a Drop). */
  anchorX: number | null;
  anchorCol: number;
  /** Column the grip last settled on (for the hysteresis). */
  col: number | null;
  moved: boolean;
  /** Hold-to-drop is speeding the Drop down right now. */
  holding: boolean;
  /** This touch carried over onto a new Drop: it can't speed that one up (lift and hold again). */
  noHold: boolean;
  /** When the grip took hold of the current Drop (the hold is timed from then). */
  holdFrom: number;
  /** This stroke aimed: it moved the Drop sideways, or the finger wandered sideways. No flick from it. */
  slid: boolean;
  /** Recent finger points (for the flick's speed and angle at lift-off). */
  trail: { x: number; y: number; t: number }[];
}

/** When the finger really was there: the event's own time, so a busy frame can't make a flick look slower or faster. */
const stamp = (e: PointerEvent) => (e.timeStamp > 0 ? e.timeStamp : performance.now());

/** Where the jar's columns are on screen: left edge of column 0 and one column's width, in CSS px. */
export type ColumnGeometry = () => { left: number; width: number };

/**
 * Grab-and-drag touch controls ("finger-follow").
 *
 * Touching anywhere grips the falling Drop where it is: nothing jumps. From then on the Drop moves
 * exactly as far as your finger, one column per column-width of finger travel, left or right, as fast
 * as you like. Up/down finger motion is otherwise ignored, so it can never speed the piece up or nudge it
 * sideways by accident, except while a Dizzy-Tick Drop is frozen in time: then the grip is free and the
 * Drop follows the finger up and down as well (through empty space only).
 *  - quick tap (no slide): rotate clockwise
 *  - fast drop: the ⤓ button (`drop()`); a quick flick straight down, as its own stroke (see FLICK_*);
 *    with the "hold to drop faster" setting on, also a finger held still on the screen (soft drop until
 *    it lifts or moves)
 * At a wall the grip slides along with the finger, so coming back moves the piece straight away.
 * A new Drop that spawns while the finger is still down is gripped where it appears.
 */
export class Touch {
  private pending: Cmd[] = [];
  private t: Track | null = null;
  /** The "hold to drop faster" setting (off by default). */
  holdDrop: () => boolean = () => false;
  enabled = true;
  /** Called when the grip takes hold of a Drop (for a haptic tick). */
  onGrip?: () => void;
  /** Called when a held finger starts speeding the Drop down. */
  onHold?: () => void;
  /** The "flick down to drop" setting (on by default). */
  flickDrop: () => boolean = () => true;
  /** Called when a flick drops the Drop. */
  onFlick?: () => void;
  /** The Drop the last frame saw (and whether it was frozen): a flick only drops that one. */
  private lastDrop = -1;
  private lastActive = false;
  private lastFrozen = false;

  /** Soft drop this frame: only from a still, held finger with the setting on. */
  get soft(): boolean {
    return !!this.t && this.enabled && this.t.holding;
  }

  constructor(
    private el: HTMLElement,
    private columns: ColumnGeometry,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', () => (this.t = null));
  }

  /** Let go of the finger in progress (a tap that skipped a cinematic shouldn't also rotate the first Drop). */
  release(): void {
    this.t = null;
    this.pending = [];
  }

  /** Fast drop from the floating ⤓ button. */
  drop(): void {
    if (this.enabled) this.pending.push('hard');
  }

  /** A finger is holding the Drop. Drives the grab reticle (shown from the moment of touch). */
  get grabbing(): boolean {
    return !!this.t && this.enabled;
  }

  /**
   * Commands for this simulation frame. Pass the current Drop so the grip can move it with the finger
   * (moves blocked by the board are simply retried next frame).
   */
  tick(active: ActiveDrop | null = null, frozen = false, dropNo = 0): Cmd[] {
    const out = this.pending;
    this.pending = [];
    const t = this.t;
    this.lastDrop = dropNo;
    this.lastActive = !!active;
    this.lastFrozen = frozen;
    if (!t || !this.enabled) return out;
    if (!active) {
      // a finger still down from the last Drop doesn't rush the next one
      if (t.anchorX !== null) {
        t.noHold = true;
        t.holding = false;
      }
      t.anchorX = null; // between Drops: grip the next one where it spawns
      t.anchorY = null;
      return out;
    }
    // a new Drop appeared: grip it where it is
    if (t.anchorX === null || dropNo !== t.drop) {
      // a finger still down from the last Drop doesn't rush the new one
      if (t.anchorX !== null) {
        t.noHold = true;
        t.holding = false;
      }
      t.anchorX = t.x;
      t.holdFrom = performance.now();
      t.anchorCol = active.x;
      t.col = active.x;
      t.drop = dropNo;
      t.anchorY = null;
      this.onGrip?.();
    }
    // hold to drop faster: a finger that hasn't slid or wobbled since it touched down
    if (!t.holding && !t.moved && !t.noHold && this.holdDrop() && performance.now() - t.holdFrom >= HOLD_MS) {
      t.holding = true;
      this.onHold?.();
    }

    const { width } = this.columns();
    const wide = active.rot === 0 || active.rot === 2 ? 2 : 1;
    const max = W - wide;
    let ideal = t.anchorCol + (t.x - t.anchorX) / width;
    // at a wall, drag the grip along so reversing moves the piece at once (no dead zone)
    if (ideal < 0 || ideal > max) {
      const clamped = Math.max(0, Math.min(max, ideal));
      t.anchorX += (ideal - clamped) * width;
      ideal = clamped;
    }
    let col = t.col ?? active.x;
    if (Math.abs(ideal - col) > 0.5 + HYSTERESIS) col = Math.round(ideal);
    col = Math.max(0, Math.min(max, col));
    t.col = col;
    if (col !== active.x) t.moved = t.slid = true;
    const diff = col - active.x;
    for (let i = 0; i < Math.abs(diff); i++) out.push(diff > 0 ? 'right' : 'left');

    // free grip: rows follow the finger too (a row is as tall as a column is wide; up the screen is up)
    if (!frozen) {
      t.anchorY = null;
      return out;
    }
    if (t.anchorY === null) {
      t.anchorY = t.y;
      t.anchorRow = active.y;
      t.row = active.y;
    }
    let idealRow = t.anchorRow - (t.y - t.anchorY) / width;
    if (idealRow < 0 || idealRow > SPAWN_Y) {
      const clamped = Math.max(0, Math.min(SPAWN_Y, idealRow));
      t.anchorY -= (idealRow - clamped) * width;
      idealRow = clamped;
    }
    let row = t.row ?? active.y;
    if (Math.abs(idealRow - row) > 0.5 + HYSTERESIS) row = Math.round(idealRow);
    row = Math.max(0, Math.min(SPAWN_Y, row));
    t.row = row;
    if (row !== active.y) t.moved = true;
    const dy = row - active.y;
    for (let i = 0; i < Math.abs(dy); i++) out.push(dy > 0 ? 'up' : 'down');
    return out;
  }

  private down(e: PointerEvent): void {
    if (!this.enabled || this.t || (e.target as HTMLElement).closest('button')) return;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    this.t = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: performance.now(),
      x: e.clientX,
      y: e.clientY,
      anchorY: null,
      anchorRow: 0,
      row: null,
      drop: -1,
      anchorX: null,
      anchorCol: 0,
      col: null,
      moved: false,
      holding: false,
      noHold: false,
      holdFrom: 0,
      slid: false,
      trail: [{ x: e.clientX, y: e.clientY, t: stamp(e) }],
    };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    t.x = e.clientX;
    t.y = e.clientY; // only used while a Drop is frozen (free grip)
    const now = stamp(e);
    t.trail.push({ x: e.clientX, y: e.clientY, t: now });
    while (t.trail.length > 2 && now - t.trail[1].t > FLICK_WINDOW_MS) t.trail.shift();
    if (Math.abs(e.clientX - t.x0) > FLICK_SLIDE_COLS * this.columns().width) t.slid = true;
    if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > TAP_MAX_MOVE) {
      t.moved = true;
      t.holding = false; // sliding to aim stops the speed-up
    }
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    if (!t.moved && performance.now() - t.t0 < TAP_MAX_MS) this.pending.push('cw');
    else if (this.isFlick(t, e)) {
      this.pending.push('hard');
      this.onFlick?.();
    }
    this.t = null;
  }

  /** Did this stroke end in a flick down? (See FLICK_* above for every test it must pass.) */
  private isFlick(t: Track, e: PointerEvent): boolean {
    if (!this.flickDrop() || t.slid || !this.lastActive || this.lastFrozen || t.drop !== this.lastDrop || t.anchorX === null) return false;
    const now = stamp(e);
    const end = { x: e.clientX, y: e.clientY, t: now };
    // where the finger was one window before it lifted (between the two points around then; the lift itself
    // repeats the last move's point, and a finger that rested before flicking sends nothing while it rests)
    const at = now - FLICK_WINDOW_MS;
    let start = t.trail[0];
    for (let i = 1; i < t.trail.length; i++) {
      const a = t.trail[i - 1];
      const b = t.trail[i];
      if (b.t < at) continue;
      const k = a.t >= at || b.t === a.t ? 0 : (at - a.t) / (b.t - a.t);
      start = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, t: Math.max(a.t, at) };
      break;
    }
    const dy = end.y - start.y;
    const dx = Math.abs(end.x - start.x);
    const dt = Math.max(16, end.t - start.t);
    const totalY = end.y - t.y0;
    const totalX = Math.abs(end.x - t.x0);
    const col = this.columns().width;
    return dy > 0 && dy / dt >= FLICK_MIN_SPEED && dx <= dy * FLICK_ANGLE && totalY >= FLICK_MIN_COLS * col && totalX <= totalY * FLICK_ANGLE;
  }
}
