import type { Cmd } from '@jelly/core';

const TAP_MAX_MOVE = 14; // px of finger wobble still counted as a tap
const TAP_MAX_MS = 320;
const FLICK_MIN_VY = 1.1; // px/ms
const FLICK_MAX_ANGLE = 30; // degrees from straight down
const STEP_FRACTION = 0.8; // finger travel per column, as a fraction of cell size

interface Track {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  lastX: number;
  accX: number;
  moved: boolean;
  samples: { x: number; y: number; t: number }[];
}

/**
 * Whole-screen gestures:
 *  - drag sideways: relative movement, one column per ~0.8 cell of travel (scales with jar size)
 *  - tap anywhere: rotate one step clockwise (fires on release so drags never rotate)
 *  - drag down and hold: soft drop
 *  - fast downward flick: hard drop
 */
export class Touch {
  private pending: Cmd[] = [];
  private t: Track | null = null;
  soft = false;
  enabled = true;
  /** UI feedback hooks (thumb pad). */
  onStep?: (dir: -1 | 1) => void;
  onTap?: () => void;

  constructor(
    private el: HTMLElement,
    private cellSize: () => number,
  ) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e));
    el.addEventListener('pointercancel', () => this.reset());
  }

  /** Finger is holding the Drop: dragging, or pressed longer than a tap. Drives the grab reticle. */
  get grabbing(): boolean {
    const t = this.t;
    return !!t && this.enabled && (t.moved || performance.now() - t.t0 > 120);
  }

  /** Current finger x and where it started, while a finger is down. */
  get finger(): { x: number; x0: number } | null {
    return this.t && this.enabled ? { x: this.t.lastX, x0: this.t.x0 } : null;
  }

  tick(): Cmd[] {
    const out = this.pending;
    this.pending = [];
    return out;
  }

  private reset(): void {
    this.t = null;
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
    this.t = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      t0: now,
      lastX: e.clientX,
      accX: 0,
      moved: false,
      samples: [{ x: e.clientX, y: e.clientY, t: now }],
    };
  }

  private move(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const now = performance.now();
    t.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (t.samples.length > 2 && now - t.samples[0].t > 100) t.samples.shift();

    const cell = this.cellSize();
    const step = cell * STEP_FRACTION;
    t.accX += e.clientX - t.lastX;
    t.lastX = e.clientX;
    while (t.accX >= step) {
      this.pending.push('right');
      this.onStep?.(1);
      t.accX -= step;
      t.moved = true;
    }
    while (t.accX <= -step) {
      this.pending.push('left');
      this.onStep?.(-1);
      t.accX += step;
      t.moved = true;
    }

    const dx = e.clientX - t.x0;
    const dy = e.clientY - t.y0;
    if (Math.hypot(dx, dy) > TAP_MAX_MOVE) t.moved = true;
    // soft drop while the finger is held well below where it started, mostly vertical
    this.soft = dy > cell * 1.2 && Math.abs(dy) > Math.abs(dx);
  }

  private up(e: PointerEvent): void {
    const t = this.t;
    if (!t || e.pointerId !== t.id) return;
    const now = performance.now();

    if (!t.moved && now - t.t0 < TAP_MAX_MS) {
      this.pending.push('cw');
      this.onTap?.();
    } else {
      const first = t.samples[0];
      const dt = Math.max(1, now - first.t);
      const vy = (e.clientY - first.y) / dt;
      const vx = (e.clientX - first.x) / dt;
      const angle = (Math.atan2(Math.abs(vx), vy) * 180) / Math.PI;
      const total = e.clientY - t.y0;
      if (vy > FLICK_MIN_VY && angle < FLICK_MAX_ANGLE && total > this.cellSize() * 1.5) {
        this.pending.push('hard');
      }
    }
    this.reset();
  }
}
