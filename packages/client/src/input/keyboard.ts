import type { Cmd } from '@jelly/core';

const DAS_FRAMES = 9; // 150 ms before auto-repeat
const ARR_FRAMES = 2; // ~33 ms between repeats

const MAP: Record<string, Cmd | 'soft'> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'cw',
  KeyX: 'cw',
  KeyW: 'cw',
  KeyZ: 'ccw',
  KeyQ: 'ccw',
  Space: 'hard',
  KeyR: 'rush',
  ArrowDown: 'soft',
  KeyS: 'soft',
};

/** While a Dizzy-Tick Drop is frozen (free grip), these move it up and down instead (X and Z still turn it). */
const VERT: Record<string, 'up' | 'down'> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };

/** Keyboard with DAS/ARR for lateral movement, ticked once per simulation frame. */
export class Keyboard {
  private pending: Cmd[] = [];
  private held = new Set<string>();
  private dir: 'left' | 'right' | null = null;
  private das = 0;
  /** Up/down keys held (codes, newest last), for free-grip repeat. */
  private vHeld: string[] = [];
  private vdas = 0;
  enabled = true;
  /** Set each frame: the current Drop is frozen in time (Dizzy-Tick), so ↑/↓ move it. */
  frozen = false;

  constructor(private onMeta: (code: string) => void) {
    addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT') return; // tuning sliders own their arrow keys
      if (e.code === 'KeyP' || e.code === 'Escape' || e.code === 'KeyG' || e.code === 'Enter') {
        this.onMeta(e.code);
        return;
      }
      const m = MAP[e.code];
      if (!m) return;
      e.preventDefault();
      if (e.repeat || !this.enabled) return;
      const v = VERT[e.code];
      if (v) {
        this.vHeld = [...this.vHeld.filter((c) => c !== e.code), e.code];
        this.vdas = 0;
        if (this.frozen) {
          this.pending.push(v);
          this.held.add(m); // still a soft drop if the freeze ends while it's held
          return;
        }
      }
      this.held.add(m);
      if (m === 'left' || m === 'right') {
        this.dir = m;
        this.das = 0;
        this.pending.push(m);
      } else if (m !== 'soft') {
        this.pending.push(m);
      }
    });
    addEventListener('keyup', (e) => {
      const m = MAP[e.code];
      if (!m) return;
      this.vHeld = this.vHeld.filter((c) => c !== e.code);
      this.held.delete(m);
      if (m === this.dir) this.dir = this.held.has('left') ? 'left' : this.held.has('right') ? 'right' : null;
    });
    addEventListener('blur', () => {
      this.held.clear();
      this.vHeld = [];
      this.dir = null;
    });
  }

  get soft(): boolean {
    return !this.frozen && this.held.has('soft');
  }

  /** Commands for this frame, including auto-repeat. */
  tick(): Cmd[] {
    const out = this.pending;
    this.pending = [];
    if (this.dir) {
      this.das++;
      if (this.das >= DAS_FRAMES && (this.das - DAS_FRAMES) % ARR_FRAMES === 0) out.push(this.dir);
    }
    const v = this.vHeld.length ? VERT[this.vHeld[this.vHeld.length - 1]] : null;
    if (this.frozen && v) {
      this.vdas++;
      if (this.vdas >= DAS_FRAMES && (this.vdas - DAS_FRAMES) % ARR_FRAMES === 0) out.push(v);
    } else this.vdas = 0;
    return out;
  }
}
