import { Container, Graphics, Text } from 'pixi.js';
import { T } from '../tuning';
import { easeOutBack } from './jelly';

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: number;
  life: number;
  max: number;
}

interface Stain {
  blobs: { x: number; y: number; r: number }[];
  color: number;
  life: number;
  max: number;
}

interface Trail {
  x: number;
  y0: number;
  y1: number;
  w: number;
  color: number;
  life: number;
  max: number;
}

interface Popup {
  tag?: string;
  text: Text;
  life: number;
  max: number;
  y0: number;
}

interface Word {
  tag?: string;
  box: Container;
  letters: Text[];
  life: number;
  max: number;
  y0: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wob: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Juice layer: radial droplets, glass splatter stains, hard-drop trails, chain popups, ambient bubbles. */
export class Fx {
  /** Drawn under the cells: stains on the glass, ambient bubbles. */
  readonly under = new Graphics();
  /** Drawn over the cells: droplets, trails. */
  readonly over = new Graphics();
  readonly popups = new Container();

  private droplets: Droplet[] = [];
  private stains: Stain[] = [];
  private trails: Trail[] = [];
  private texts: Popup[] = [];
  private words: Word[] = [];
  private bubbles: Bubble[] = [];
  private w = 0;
  private h = 0;
  private cell = 32;

  /** Horizontal stretch of the jar layer; popups are drawn unstretched, so their x is mapped through it. */
  xScale = 1;

  resize(w: number, h: number, cell: number): void {
    this.w = w;
    this.h = h;
    this.cell = cell;
    this.bubbles = [];
    this.syncBubbles();
  }

  private newBubble(): Bubble {
    const c = this.cell;
    return { x: rand(0, this.w), y: rand(0, this.h), r: rand(c * 0.04, c * 0.12), speed: rand(c * 0.3, c * 0.9), wob: rand(0, 10) };
  }

  private syncBubbles(): void {
    const n = Math.round(T.bubbles);
    while (this.bubbles.length < n) this.bubbles.push(this.newBubble());
    if (this.bubbles.length > n) this.bubbles.length = n;
  }

  /** Burst of juice from a popped cell (center cx, cy). */
  burst(cx: number, cy: number, color: number, cell: number, count = 7, power = 1): void {
    const n = Math.round(count * T.droplets);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const sp = rand(2.5, 6) * cell * power * T.dropletSpeed;
      const max = rand(0.45, 0.75) * T.dropletLife;
      this.droplets.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - cell * 2,
        r: rand(0.07, 0.15) * cell,
        color,
        life: max,
        max,
      });
    }
  }

  stain(cx: number, cy: number, color: number, cell: number): void {
    const blobs = Array.from({ length: 4 }, (_, i) => ({
      x: cx + (i === 0 ? 0 : rand(-0.5, 0.5) * cell),
      y: cy + (i === 0 ? 0 : rand(-0.5, 0.5) * cell),
      r: (i === 0 ? 0.5 : rand(0.12, 0.25)) * cell,
    }));
    if (T.stainLife <= 0 || T.stainAlpha <= 0) return;
    this.stains.push({ blobs, color, life: T.stainLife, max: T.stainLife });
  }

  trail(x: number, y0: number, y1: number, w: number, color: number): void {
    this.trails.push({ x, y0, y1, w, color, life: 0.16, max: 0.16 });
  }

  /** A new popup with the same tag hurries older ones off-stage, so rapid chains never pile up. */
  private retire(tag?: string): void {
    if (!tag) return;
    for (const p of this.texts) if (p.tag === tag) p.life = Math.min(p.life, 0.12);
    for (const w of this.words) if (w.tag === tag) w.life = Math.min(w.life, 0.12);
  }

  popup(text: string, x: number, y: number, color: number, size: number, tag?: string): void {
    this.retire(tag);
    const t = new Text({
      text,
      style: {
        fontFamily: 'ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif',
        fontWeight: '900',
        fontSize: size * T.popupSize,
        fill: color,
        stroke: { color: 0x0b1020, width: Math.max(3, size * 0.16), join: 'round' },
        align: 'center',
      },
    });
    t.anchor.set(0.5);
    // keep the whole label inside the jar (at its 1.2× peak scale)
    const half = (t.width * 1.2) / 2 + 4;
    const W = this.w * this.xScale;
    x *= this.xScale;
    t.position.set(W > half * 2 ? Math.min(Math.max(x, half), W - half) : W / 2, y);
    this.popups.addChild(t);
    this.texts.push({ tag, text: t, life: 0.95, max: 0.95, y0: y });
  }

  /** Bouncy multicolor word: each letter pops in on a stagger and rides a wave. */
  wordPopup(word: string, x: number, y: number, size: number, colors = [0xff2a55, 0xffbe00, 0x0088ff, 0xffffff], life = 1.1, tag?: string): void {
    this.retire(tag);
    const box = new Container();
    const letters: Text[] = [];
    let cx = 0;
    [...word].forEach((ch, i) => {
      const t = new Text({
        text: ch,
        style: {
          fontFamily: 'ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif',
          fontWeight: '900',
          fontSize: size * T.popupSize,
          fill: colors[i % colors.length],
          stroke: { color: 0x0b1020, width: Math.max(3, size * T.popupSize * 0.18), join: 'round' },
        },
      });
      t.anchor.set(0, 0.5);
      t.x = cx;
      cx += t.width - size * T.popupSize * 0.06;
      t.scale.set(0);
      letters.push(t);
      box.addChild(t);
    });
    for (const l of letters) l.x -= cx / 2;
    const half = cx / 2 + 6;
    const W = this.w * this.xScale;
    x *= this.xScale;
    box.position.set(W > half * 2 ? Math.min(Math.max(x, half), W - half) : W / 2, y);
    this.popups.addChild(box);
    this.words.push({ tag, box, letters, life, max: life, y0: y });
  }

  clear(): void {
    this.droplets = [];
    this.stains = [];
    this.trails = [];
    for (const p of this.texts) p.text.destroy();
    this.texts = [];
    for (const w of this.words) w.box.destroy({ children: true });
    this.words = [];
  }

  update(dt: number, cell: number, intensity: number): void {
    const g = cell * 22; // gravity px/s²

    // under: stains + bubbles
    const u = this.under.clear();
    for (const s of this.stains) {
      s.life -= dt;
      const a = Math.max(0, s.life / s.max) * T.stainAlpha;
      for (const b of s.blobs) u.circle(b.x, b.y, b.r).fill({ color: s.color, alpha: a });
    }
    this.stains = this.stains.filter((s) => s.life > 0);
    this.syncBubbles();
    for (const b of this.bubbles) {
      b.y -= b.speed * dt * (1 + intensity * 1.5);
      b.wob += dt * 3;
      if (b.y < -b.r) {
        b.y = this.h + b.r;
        b.x = rand(0, this.w);
      }
      u.circle(b.x + Math.sin(b.wob) * cell * 0.12, b.y, b.r).stroke({ width: 1.2, color: 0xffffff, alpha: 0.12 });
    }

    // over: trails + droplets
    const o = this.over.clear();
    for (const tr of this.trails) {
      tr.life -= dt;
      const k = Math.max(0, tr.life / tr.max);
      o.rect(tr.x - (tr.w * k) / 2, tr.y0, tr.w * k, tr.y1 - tr.y0).fill({ color: tr.color, alpha: T.trailAlpha * k });
    }
    this.trails = this.trails.filter((t) => t.life > 0);
    for (const d of this.droplets) {
      d.life -= dt;
      d.vy += g * dt;
      d.vx *= 0.985;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const k = Math.max(0, d.life / d.max);
      o.circle(d.x, d.y, d.r * (0.4 + 0.6 * k)).fill({ color: d.color, alpha: k });
    }
    this.droplets = this.droplets.filter((d) => d.life > 0);

    // popups: pop in, float up, fade
    for (const p of this.texts) {
      p.life -= dt;
      const age = p.max - p.life;
      const s = age < 0.12 ? 0.4 + (age / 0.12) * 0.8 : 1.2 - Math.min(0.2, (age - 0.12) * 1.2);
      p.text.scale.set(s);
      p.text.y = p.y0 - age * cell * 1.4;
      p.text.alpha = Math.min(1, p.life / 0.3);
    }
    for (const w of this.words) {
      w.life -= dt;
      const age = w.max - w.life;
      w.letters.forEach((l, i) => {
        const a = age - i * 0.035;
        const pop = a <= 0 ? 0 : a < 0.18 ? easeOutBack(a / 0.18) : 1;
        l.scale.set(pop);
        l.y = Math.sin(age * 9 - i * 0.7) * cell * 0.1;
        l.rotation = Math.sin(age * 7 - i) * 0.08;
      });
      w.box.y = w.y0 - age * cell * 0.8;
      w.box.alpha = Math.min(1, w.life / 0.3);
    }
    for (const w of this.words.filter((q) => q.life <= 0)) w.box.destroy({ children: true });
    this.words = this.words.filter((w) => w.life > 0);
    for (const p of this.texts.filter((q) => q.life <= 0)) p.text.destroy();
    this.texts = this.texts.filter((p) => p.life > 0);
  }
}
