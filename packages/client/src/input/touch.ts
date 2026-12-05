import { W, type ActiveDrop, type Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 12; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
const HOLD_MS = TAP_MAX_MS; // a still finger held longer than a tap starts steering too
const FLICK_MIN_VY = 1.1; // px/ms
const FLICK_MAX_ANGLE = 22; // degrees from straight down
const FLICK_MIN_ROWS = 1.2; // the flick itself must travel this many cells down
/** A column change needs the finger this far (in columns) past the halfway line: no flicker on the edge. */
const HYSTERESIS = 0.2;

interface Track {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  x: number;
  y: number;
  steering: boolean;
  samples: { x: number; y: number; t: number }[];
}

/** Where the jar's columns are on screen: left edge of column 0 and one column's width, in CSS px. */
export type ColumnGeometry = () => { left: number; width: number };

/**
 * Finger-follow touch controls:
 *  - touch and slide anywhere: the Drop goes to the column under your finger (centred on it)
 *  - quick tap: rotate clockwise
 *  - drag down and hold: soft drop
 *  - fast, straight downward flick: hard drop. Lifting the finger never drops the piece, and a
 *    flick never moves it sideways (steering pauses while the finger moves mostly downward).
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

  /** Finger is steering the Drop. Drives the grab reticle. */
  get grabbing(): boolean {
    return !!this.t && this.enabled && this.isSteering(this.t, performance.now());
  }

  /**
   * Commands for this simulation frame. Pass the current Drop so steering can move it to the
   * finger's column (moves blocked by the board are simply retried next frame).
   */
  tick(active: ActiveDrop | null = null): Cmd[] {
    const out = this.pending;
    this.pending = [];
    const t = this.t;
    if (!t || !this.enabled || !active) return out;
    if (!this.isSteering(t, performance.now())) return out;
    t.steering = true;
    const want = this.columnFor(t.x, active);
    const diff = want - active.x;
    for (let i = 0; i < Math.abs(diff); i++) out.push(diff > 0 ? 'right' : 'left');
    return out;
  }

  private isSteering(t: Track, now: number): boolean {
    return t.steering || Math.hypot(t.x - t.x0, t.y - t.y0) > TAP_MAX_MOVE || now - t.t0 > HOLD_MS;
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
    const now = performance.now();
    this.target = null;
    this.t = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: now,
      x: e.clientX,
      y: e.clientY,
      steering: false,
      samples: [{ x: e.clientX, y: e.clientY, t: now }],
    };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const now = performance.now();
    t.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (t.samples.length > 2 && now - t.samples[0].t > 100) t.samples.shift();

    // steer with x, except while the finger is heading mostly downward (a flick or soft drop):
    // that way the end of a drop gesture can't nudge the piece into the next column
    const first = t.samples[0];
    const dx = e.clientX - first.x;
    const dy = e.clientY - first.y;
    const downward = dy > 6 && dy > Math.abs(dx) * 2;
    if (!downward) t.x = e.clientX;
    t.y = e.clientY;

    const cell = this.columns().width;
    const totalDx = e.clientX - t.x0;
    const totalDy = e.clientY - t.y0;
    // soft drop while the finger is held well below where it started, mostly vertical
    this.soft = totalDy > cell * 1.2 && totalDy > Math.abs(totalDx);
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const now = performance.now();
    const moved = Math.hypot(e.clientX - t.x0, e.clientY - t.y0) > TAP_MAX_MOVE;

    if (!moved && !t.steering && now - t.t0 < TAP_MAX_MS) {
      this.pending.push('cw');
    } else {
      // hard drop only for a quick, straight, downward flick (measured over its last ~100 ms)
      const first = t.samples[0];
      const dt = Math.max(1, now - first.t);
      const fy = e.clientY - first.y;
      const vy = fy / dt;
      const vx = (e.clientX - first.x) / dt;
      const angle = (Math.atan2(Math.abs(vx), vy) * 180) / Math.PI;
      if (vy > FLICK_MIN_VY && angle < FLICK_MAX_ANGLE && fy > this.columns().width * FLICK_MIN_ROWS) {
        this.pending.push('hard');
      }
    }
    this.reset();
  }
}
