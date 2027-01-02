import { ROLL_ACCEL, ROLL_PUSH, W, rollDistance } from '@jelly/core';

/**
 * The Candy Kitchen's loose pieces as bodies with weight (drawing only). The rules say which cells a piece ends up in;
 * its body gets there by falling, tipping over edges, bouncing, overshooting and knocking into its neighbors. Nothing
 * here reaches the game, so the same moves still end the same way.
 * Units: cells and seconds, y up, positions are the piece's middle.
 */
export interface Body {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Lean, and its speed: weighted at the bottom, so it rocks back upright. */
  rot: number;
  vr: number;
  /** How flat it's squashed (0: not), and that speed. */
  sq: number;
  vs: number;
  tx: number;
  ty: number;
  w: number;
  h: number;
  /** Round candy leans and bounces more than a pill. */
  round: boolean;
  born: number;
  seen: number;
  /** A Jawbreaker on a roll: where it set off, which way, how many columns, and for how long so far. */
  roll?: { from: number; dir: -1 | 1; columns: number; t: number };
}
export interface Rest {
  key: unknown;
  x: number;
  y: number;
  w: number;
  h: number;
  round: boolean;
}
interface Ball {
  b: Body | null;
  x: number;
  y: number;
  r: number;
}

const STEP = 1 / 120;
const GRAVITY = 62;
const SPRING = 120;
const DAMP = 10;
/** The hardest sideways push, so a roll starts slowly and gathers speed. */
const MAX_PUSH = 58;
const BOUNCE = 0.3;

export class Bodies {
  private all = new Map<unknown, Body>();
  private frame = 0;
  private left = 0;
  /** A landing harder than a nudge: where, and how hard (0-1). */
  onHit?: (x: number, y: number, power: number, round: boolean) => void;

  clear(): void {
    this.all.clear();
  }

  get(key: unknown): Body | undefined {
    return this.all.get(key);
  }

  /** Knock everything near a point outward (a Drop landing, a merge, a Grand Pop). */
  kick(x: number, y: number, power: number, reach = 2.6): void {
    for (const b of this.all.values()) {
      const dx = b.x - x;
      const d = Math.hypot(dx, b.y - y);
      if (d < 0.05 || d > reach) continue;
      const k = power * (1 - d / reach);
      b.vx += (dx / d) * k;
      b.vr += Math.sign(dx || 1) * k * (b.round ? 1.6 : 0.5);
      if (b.y - y > 0.3 && b.y <= b.ty + 0.01) b.vy += k * 0.9;
    }
  }

  /** Set a Jawbreaker rolling: one smooth run, gathering speed the whole way, until what stops it. */
  roll(key: unknown, dir: -1 | 1, columns: number): void {
    const b = this.all.get(key);
    if (b && columns) b.roll = { from: b.x, dir, columns, t: 0 };
  }

  /** The jar is being shaken: everything is thrown sideways, and hops. */
  rattle(push: number): void {
    let n = 0;
    for (const b of this.all.values()) {
      n++;
      b.vx += push * (0.8 + 0.4 * (n % 2));
      b.vr += push * (b.round ? 0.9 : 0.3);
      if (b.y <= b.ty + 0.01 && Math.abs(push) > 0.6) b.vy += 1.6 + (n % 3) * 0.5;
    }
  }

  /** `walls`: Jellies, which hold still. `swell`: a candy growing now, pushing whatever it touches. */
  update(rests: Rest[], walls: readonly { x: number; y: number }[], swell: { x: number; y: number; r: number } | null, keep: readonly unknown[], now: number, dt: number): void {
    this.frame++;
    for (const r of rests) {
      const b = this.all.get(r.key);
      if (!b) {
        this.all.set(r.key, { x: r.x, y: r.y, vx: 0, vy: 0, rot: 0, vr: 0, sq: 0, vs: 0, tx: r.x, ty: r.y, w: r.w, h: r.h, round: r.round, born: now, seen: this.frame });
        continue;
      }
      if (b.w !== r.w || b.h !== r.h) {
        // a pill lost its other half: what's left carries on from where it was
        b.x += r.x - b.tx;
        b.y += r.y - b.ty;
        b.w = r.w;
        b.h = r.h;
      }
      b.tx = r.x;
      b.ty = r.y;
      b.seen = this.frame;
    }
    for (const [k, b] of this.all) if (b.seen !== this.frame && !keep.includes(k)) this.all.delete(k);
    const live = [...this.all.values()].filter((b) => b.seen === this.frame);
    this.left = Math.min(0.05, this.left + dt);
    while (this.left >= STEP) {
      this.left -= STEP;
      let busy = !!swell;
      for (const b of live) busy = this.move(b) || busy;
      if (busy) this.collide(live, walls, swell);
    }
    // drawn exactly where it is now, not where it was at the last whole step: at speed the difference shows as a stutter
    for (const b of live) if (b.roll) b.x = b.roll.from + b.roll.dir * Math.min(rollDistance(b.roll.t + this.left), b.roll.columns);
  }

  private move(b: Body): boolean {
    const r = b.roll;
    if (r) {
      r.t += STEP;
      const gone = rollDistance(r.t);
      b.vx = r.dir * (ROLL_PUSH + ROLL_ACCEL * r.t);
      b.x = r.from + r.dir * Math.min(gone, r.columns);
      if (gone >= r.columns) {
        // bonk: squashed against what stopped it, it bounces back a little and comes to rest
        b.roll = undefined;
        b.vs -= Math.min(3, Math.abs(b.vx) * 0.3);
        b.vx *= -0.2;
      }
      this.drop(b);
      this.wobble(b);
      return true;
    }
    const off = b.tx - b.x;
    if (Math.abs(off) < 0.002 && b.y === b.ty && Math.abs(b.vx) + Math.abs(b.vy) < 0.03 && Math.abs(b.rot) + Math.abs(b.sq) < 0.003 && Math.abs(b.vr) + Math.abs(b.vs) < 0.05) {
      b.x = b.tx;
      b.vx = b.vy = b.rot = b.vr = b.sq = b.vs = 0;
      return false;
    }
    b.vx += (Math.max(-MAX_PUSH, Math.min(MAX_PUSH, off * SPRING)) - b.vx * DAMP) * STEP;
    b.x += b.vx * STEP;
    if (b.x < b.w / 2 || b.x > W - b.w / 2) {
      b.x = Math.max(b.w / 2, Math.min(W - b.w / 2, b.x));
      b.vx *= -0.35;
    }
    // still up on the edge it's tipping over: it has to get past it before it drops
    this.drop(b, Math.max(0.12, Math.min(1, 1.5 - Math.abs(off) * 1.7)));
    this.wobble(b);
    return true;
  }

  /** Falling, landing and bouncing. */
  private drop(b: Body, free = 1): void {
    if (b.y > b.ty || b.vy > 0) {
      b.vy -= GRAVITY * free * STEP;
      b.y += b.vy * STEP;
    }
    if (b.y <= b.ty) {
      const speed = -b.vy;
      b.y = b.ty;
      if (speed > 2.5) {
        b.vy = speed * (b.round ? BOUNCE : BOUNCE * 0.5);
        b.vs += Math.min(9, speed * 0.55);
        b.vr += (b.vx || (b.tx * 7919) % 2 - 1) * (b.round ? 0.9 : 0.2);
        if (speed > 6) this.onHit?.(b.x, b.y - b.h / 2, Math.min(1, speed / 22), b.round);
      } else b.vy = 0;
    }
  }

  /** Rocking upright, and springing back into shape. */
  private wobble(b: Body): void {
    b.vr += (-95 * b.rot - 5.5 * b.vr + b.vx * (b.round ? 15 : 4)) * STEP;
    b.rot = Math.max(-1.2, Math.min(1.2, b.rot + b.vr * STEP));
    b.vs += (-420 * b.sq - 15 * b.vs) * STEP;
    b.sq = Math.max(-0.22, Math.min(0.32, b.sq + b.vs * STEP));
  }

  private collide(live: Body[], walls: readonly { x: number; y: number }[], swell: { x: number; y: number; r: number } | null): void {
    const balls: Ball[] = [];
    for (const b of live) {
      const r = Math.min(b.w, b.h) / 2;
      if (b.w === b.h) balls.push({ b, x: b.x, y: b.y, r });
      else for (const s of [-0.5, 0.5]) balls.push({ b, x: b.x + (b.w > b.h ? s : 0), y: b.y + (b.h > b.w ? s : 0), r });
    }
    const n = balls.length;
    if (swell) balls.push({ b: null, ...swell });
    const pushers = balls.length;
    for (const p of walls) balls.push({ b: null, x: p.x, y: p.y, r: 0.46 });
    for (let i = 0; i < n; i++) {
      const p = balls[i];
      for (let j = i + 1; j < balls.length; j++) {
        const q = balls[j];
        if (p.b === q.b) continue;
        const reach = p.r + q.r - 0.03;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
        const d = Math.hypot(dx, dy);
        if (d >= reach || d < 0.01) continue;
        // a Jelly only stops what has nearly arrived (on its way over the top, a piece may brush past)
        if (j >= pushers && Math.abs(p.b!.tx - p.b!.x) > 0.45) continue;
        const nx = dx / d;
        const ny = dy / d;
        const deep = reach - d;
        // a rolling Jawbreaker shoves things aside and isn't slowed by them
        const mp = p.b && !p.b.roll ? 1 / (p.b.w * p.b.h) : 0;
        const mq = q.b && !q.b.roll ? 1 / (q.b.w * q.b.h) : 0;
        const sum = mp + mq;
        if (!sum) continue;
        const closing = (p.b?.vx ?? 0) * nx + (p.b?.vy ?? 0) * ny - (q.b?.vx ?? 0) * nx - (q.b?.vy ?? 0) * ny;
        const hit = Math.max(0, closing) * 1.25 + deep * 9;
        for (const [o, m, sign] of [[p.b, mp, -1], [q.b, mq, 1]] as const) {
          if (!o) continue;
          const share = m / sum;
          o.x += sign * nx * deep * 0.3 * share;
          o.vx += sign * nx * hit * share;
          o.vr += sign * nx * hit * share * (o.round ? 0.5 : 0.15);
          // upward only when it's free to go up: a stack doesn't sink into itself
          const up = sign * ny * hit * share;
          if (up > 0) o.vy += up * 0.35;
        }
      }
    }
  }
}
