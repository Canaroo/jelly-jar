import { Rng } from './rng';
import type { Color } from './types';

export interface DropColors {
  a: Color;
  b: Color;
}

export interface DropQueueSnapshot {
  rng: number;
  buf: DropColors[];
  history: DropColors[];
}

/**
 * Seeded Drop sequence. Each half's color is independent (so RB and BR both occur),
 * and the same Drop never appears more than 3 times in a row.
 * Optional `scripted` Drops are served first (tests, tutorials).
 */
export class DropQueue {
  private rng: Rng;
  private buf: DropColors[] = [];
  private history: DropColors[] = [];

  constructor(seed: number, scripted: DropColors[] = []) {
    this.rng = new Rng(seed);
    this.buf.push(...scripted);
  }

  private generate(): DropColors {
    for (;;) {
      const d = { a: this.rng.int(3) as Color, b: this.rng.int(3) as Color };
      // the last three dealt, counting ones already queued for a look ahead (same sequence as dealing one at a time)
      const last3 = [...this.history, ...this.buf].slice(-3);
      const repeats = last3.length === 3 && last3.every((h) => h.a === d.a && h.b === d.b);
      if (!repeats) return d;
    }
  }

  private fill(): void {
    if (this.buf.length === 0) this.buf.push(this.generate());
  }

  /** Everything needed to carry on the same sequence later (saved runs). */
  snapshot(): DropQueueSnapshot {
    return { rng: this.rng.state, buf: this.buf.map((d) => ({ ...d })), history: this.history.map((d) => ({ ...d })) };
  }

  restore(s: DropQueueSnapshot): void {
    this.rng.state = s.rng;
    this.buf = s.buf.map((d) => ({ ...d }));
    this.history = s.history.map((d) => ({ ...d }));
  }

  peek(): DropColors {
    this.fill();
    return this.buf[0];
  }

  /** The Drop `i` places after the next one (0 = the next), dealt ahead of time without changing the sequence. */
  peekAt(i: number): DropColors {
    while (this.buf.length <= i) this.buf.push(this.generate());
    return this.buf[i];
  }

  /** Change a Drop already dealt ahead (`i` as in peekAt): last-Jelly mercy. Only for one not shown yet. */
  replace(i: number, d: DropColors): void {
    this.peekAt(i);
    this.buf[i] = { ...d };
  }

  next(): DropColors {
    this.fill();
    const d = this.buf.shift()!;
    this.history.push(d);
    if (this.history.length > 3) this.history.shift();
    return d;
  }
}
