import { W, type ActiveDrop, type Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 12; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
/** Each touch picks ONE direction once the finger has clearly gone one way, and keeps it until lifted. */
const LOCK_MIN = 16; // px of travel before deciding
const LOCK_FORCE = 36; // px: past this, take whichever way is bigger
const SIDEWAYS_RATIO = 1.5; // sideways needs |dx| ≥ 1.5 × |dy| (a down swipe with a twitch stays down)
/** A column change needs the finger this far (in columns) past the halfway line: no flicker on the edge. */
const HYSTERESIS = 0.2;

type Axis = 'none' | 'x' | 'y';

interface Track {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  axis: Axis;
}

/** Where the jar's columns are on screen: left edge of column 0 and one column's width, in CSS px. */
export type ColumnGeometry = () => { left: number; width: number };

/**
 * Finger-follow touch controls. Every touch is locked to one direction, so moving sideways is always
 * deliberate:
 *  - slide sideways: the Drop goes to the column under your finger (centred on it)
 *  - slide down and hold: soft drop. The piece never changes column during a down swipe, however
 *    much the thumb drifts; to move sideways again, lift and slide sideways.
 *  - quick tap: rotate clockwise
 *  - hard drop: only the floating Drop button (`drop()`)
 */
export class Touch {
  private pending: Cmd[] = [];
  private t: Track | null = null;
  /** Left column the Drop is being steered to (null when not steering). */
  private target: number | null = null;
  soft = false;
  enabled = true;

  constructor(
    private el: HTMLElement,
    private columns: ColumnGeometry,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', () => this.reset());
  }

  /** Hard drop from the floating Drop button. */
  drop(): void {
    if (this.enabled) this.pending.push('hard');
  }

  /** Finger is steering the Drop sideways. Drives the grab reticle. */
  get grabbing(): boolean {
    return !!this.t && this.enabled && this.t.axis === 'x';
  }

  /**
   * Commands for this simulation frame. Pass the current Drop so sideways steering can move it to
   * the finger's column (moves blocked by the board are simply retried next frame).
   */
  tick(active: ActiveDrop | null = null): Cmd[] {
    const out = this.pending;
    this.pending = [];
    const t = this.t;
    if (!t || !this.enabled || !active || t.axis !== 'x') return out;
    const want = this.columnFor(t.x, active);
    const diff = want - active.x;
    for (let i = 0; i < Math.abs(diff); i++) out.push(diff > 0 ? 'right' : 'left');
    return out;
  }

  /** Left column that centres the Drop under the finger, with a little stickiness at the edges. */
  private columnFor(fingerX: number, d: ActiveDrop): number {
    const { left, width } = this.columns();
    const wide = d.rot === 0 || d.rot === 2 ? 2 : 1;
    const ideal = (fingerX - left) / width - wide / 2; // fractional left column
    const max = W - wide;
    let col = this.target;
    if (col === null || col > max || Math.abs(ideal - col) > 0.5 + HYSTERESIS) col = Math.round(ideal);
    col = Math.max(0, Math.min(max, col));
    this.target = col;
    return col;
  }

  private reset(): void {
    this.t = null;
    this.target = null;
    this.soft = false;
  }

  private down(e: PointerEvent): void {
    if (!this.enabled || this.t || (e.target as HTMLElement).closest('button')) return;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    this.target = null;
    this.t = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), x: e.clientX, axis: 'none' };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const dx = e.clientX - t.x0;
    const dy = e.clientY - t.y0;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);

    if (t.axis === 'none') {
      const dist = Math.hypot(dx, dy);
      if (dist >= LOCK_MIN) {
        if (ax >= ay * SIDEWAYS_RATIO) t.axis = 'x';
        else if (ay >= ax) t.axis = 'y';
        else if (dist >= LOCK_FORCE) t.axis = ax > ay ? 'x' : 'y';
      }
    }

    if (t.axis === 'x') t.x = e.clientX;
    // soft drop while a down swipe is held below where it started; sideways drift is ignored
    this.soft = t.axis === 'y' && dy > this.columns().width * 0.5;
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const moved = Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > TAP_MAX_MOVE;
    if (!moved && t.axis === 'none' && performance.now() - t.t0 < TAP_MAX_MS) this.pending.push('cw');
    this.reset();
  }
}
