import { SPAWN_Y, W, type ActiveDrop, type Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 12; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
/** "Hold to drop faster" (a setting): a finger held this still for this long speeds the Drop down. */
const HOLD_MS = 380;
/** The Drop moves a column once the finger is this far (in columns) past halfway: no flicker at edges. */
const HYSTERESIS = 0.2;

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
}

/** Where the jar's columns are on screen: left edge of column 0 and one column's width, in CSS px. */
export type ColumnGeometry = () => { left: number; width: number };

/**
 * Grab-and-drag touch controls ("finger-follow").
 *
 * Touching anywhere grips the falling Drop where it is: nothing jumps. From then on the Drop moves
 * exactly as far as your finger, one column per column-width of finger travel, left or right, as fast
 * as you like. Up/down finger motion is ignored, so it can never speed the piece up or nudge it
 * sideways by accident, except while a Dizzy-Tick Drop is frozen in time: then the grip is free and the
 * Drop follows the finger up and down as well (through empty space only).
 *  - quick tap (no slide): rotate clockwise
 *  - fast drop: the ⤓ button (`drop()`); with the "hold to drop faster" setting on, also a finger
 *    held still on the screen (soft drop until it lifts or moves)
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
    if (col !== active.x) t.moved = true;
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
    };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    t.x = e.clientX;
    t.y = e.clientY; // only used while a Drop is frozen (free grip)
    if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > TAP_MAX_MOVE) {
      t.moved = true;
      t.holding = false; // sliding to aim stops the speed-up
    }
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    if (!t.moved && performance.now() - t.t0 < TAP_MAX_MS) this.pending.push('cw');
    this.t = null;
  }
}
