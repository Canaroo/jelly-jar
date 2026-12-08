import type { Cmd } from '@jelly/core';

const DAS_FRAMES = 10; // hold ◀/▶ this long (~170 ms) before it repeats
const ARR_FRAMES = 3; // then one column every ~50 ms

type Action = 'left' | 'right' | 'cw' | 'ccw' | 'hard' | 'soft';

/** While a Dizzy-Tick Drop is frozen (free grip), ▲ and ▼ move it up and down (⟲ ⟳ still turn it). */
const isUp = (b: HTMLButtonElement) => b.closest('.dpad') !== null && b.dataset.cmd === 'cw';

/**
 * On-screen controller (the "Buttons" setting): a cross d-pad (▲ rotates like the ↑ key, ◀ ▶ move
 * and repeat while held, ▼ soft drops while held; while a Dizzy-Tick Drop is frozen ▲ ▼ move it up and down), ⟲ ⟳ rotate, Drop for a hard drop. Several thumbs at once work (hold ▶ while tapping ⟳).
 */
export class Buttons {
  private pending: Cmd[] = [];
  private held = new Map<number, Action>();
  private dir: 'left' | 'right' | null = null;
  private das = 0;
  /** ▲/▼ held for free grip (pointer id → direction). */
  private vHeld = new Map<number, 'up' | 'down'>();
  private vdas = 0;
  enabled = true;
  /** Set each frame: the current Drop is frozen in time (Dizzy-Tick). */
  frozen = false;

  constructor(root: HTMLElement) {
    root.querySelectorAll<HTMLButtonElement>('button[data-cmd]').forEach((b) => {
      const action = b.dataset.cmd as Action;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (!this.enabled) return;
        try {
          b.setPointerCapture(e.pointerId);
        } catch {
          /* pointer already gone */
        }
        this.held.set(e.pointerId, action);
        b.classList.add('down');
        const v = action === 'soft' ? 'down' : isUp(b) ? 'up' : null;
        if (v) {
          this.vHeld.set(e.pointerId, v);
          this.vdas = 0;
          if (this.frozen) {
            this.pending.push(v);
            return;
          }
        }
        if (action === 'left' || action === 'right') {
          this.dir = action;
          this.das = 0;
          this.pending.push(action);
        } else if (action !== 'soft') {
          this.pending.push(action);
        }
      });
      const release = (e: PointerEvent) => {
        this.vHeld.delete(e.pointerId);
        if (!this.held.delete(e.pointerId)) return;
        b.classList.remove('down');
        if (action === this.dir) {
          const other = [...this.held.values()].reverse().find((a) => a === 'left' || a === 'right');
          this.dir = (other as 'left' | 'right' | undefined) ?? null;
          this.das = 0;
        }
      };
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      b.addEventListener('lostpointercapture', release);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  get soft(): boolean {
    return this.enabled && !this.frozen && [...this.held.values()].includes('soft');
  }

  /** Commands for this simulation frame, including auto-repeat while ◀/▶ is held. */
  tick(): Cmd[] {
    const out = this.pending;
    this.pending = [];
    if (this.enabled && this.dir) {
      this.das++;
      if (this.das >= DAS_FRAMES && (this.das - DAS_FRAMES) % ARR_FRAMES === 0) out.push(this.dir);
    }
    const v = [...this.vHeld.values()].pop();
    if (this.enabled && this.frozen && v) {
      this.vdas++;
      if (this.vdas >= DAS_FRAMES && (this.vdas - DAS_FRAMES) % ARR_FRAMES === 0) out.push(v);
    } else this.vdas = 0;
    return out;
  }
}
