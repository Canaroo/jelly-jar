import { W, type ActiveDrop, type Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 12; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
/** The Drop moves a column once the finger is this far (in columns) past halfway: no flicker at edges. */
const HYSTERESIS = 0.2;

interface Track {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  /** Grip: the finger x and Drop column that are "attached" (null until the first frame with a Drop). */
  anchorX: number | null;
  anchorCol: number;
  /** Column the grip last settled on (for the hysteresis). */
  col: number | null;
  moved: boolean;
  lastY: number;
}

/** Where the jar's columns are on screen: left edge of column 0 and one column's width, in CSS px. */
export type ColumnGeometry = () => { left: number; width: number };

/**
 * Grab-and-drag touch controls ("finger-follow").
 *
 * Touching anywhere grips the falling Drop where it is: nothing jumps. From then on the Drop moves
 * exactly as far as your finger, one column per column-width of finger travel, left or right, as fast
 * as you like. Up/down finger motion is ignored entirely, so it can never speed the piece up or
 * nudge it sideways by accident.
 *  - quick tap (no slide): rotate clockwise
 *  - fast drop: only the ⤓ button (`drop()`), never a gesture
 * At a wall the grip slides along with the finger, so coming back moves the piece straight away.
 * A new Drop that spawns while the finger is still down is gripped where it appears.
 */
export class Touch {
  private pending: Cmd[] = [];
  private t: Track | null = null;
  /** Always false: soft drop is button-only now (kept so callers can OR it in). */
  readonly soft = false;
  enabled = true;
  /** Called when the grip takes hold of a Drop (for a haptic tick). */
  onGrip?: () => void;

  constructor(
    private el: HTMLElement,
    private columns: ColumnGeometry,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', () => (this.t = null));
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
  tick(active: ActiveDrop | null = null): Cmd[] {
    const out = this.pending;
    this.pending = [];
    const t = this.t;
    if (!t || !this.enabled) return out;
    if (!active) {
      t.anchorX = null; // between Drops: grip the next one where it spawns
      return out;
    }
    // a new Drop appeared (it spawns higher than the last one was): grip it where it is
    if (t.anchorX === null || active.y > t.lastY) {
      t.anchorX = t.x;
      t.anchorCol = active.x;
      t.col = active.x;
      this.onGrip?.();
    }
    t.lastY = active.y;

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
      anchorX: null,
      anchorCol: 0,
      col: null,
      moved: false,
      lastY: Infinity,
    };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    t.x = e.clientX; // only sideways motion matters
    if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > TAP_MAX_MOVE) t.moved = true;
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    if (!t.moved && performance.now() - t.t0 < TAP_MAX_MS) this.pending.push('cw');
    this.t = null;
  }
}
