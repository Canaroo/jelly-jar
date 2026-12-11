import { Container, Graphics, Text } from 'pixi.js';
import type { Color } from '@jelly/core';
import { reducedMotion } from '../tuning';
import { INK, PALETTE, drawJelly, easeOutBack, mix, type Mood } from './jelly';
import { DISPLAY_FONT } from './theme';

/** How each color pipes up in its portrait: Ruby cocky, Cobalt fretting, Amber cheery. */
const TAUNT_MOOD: readonly Mood[] = ['glee', 'worried', 'happy'];
const IN_S = 0.35;
const OUT_S = 0.3;

/**
 * The last Jelly's taunt, said from a fixed spot: a comic banner in the gap between the top strip and the jar,
 * with a little portrait of the speaker and a notch pointing down at its column. It never covers the jar, so
 * it doesn't have to dodge the falling Drop, and it stays up long enough to read.
 */
export class TauntBanner extends Container {
  private readonly box = new Graphics();
  private readonly face = new Graphics();
  private readonly words: Text;
  private full = '';
  private color: Color = 0;
  private typeS = 0;
  private age = 0;
  private hold = 0;
  private leaving = -1;

  constructor() {
    super();
    this.words = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '800', fontSize: 15, fill: INK, align: 'left', wordWrap: true, breakWords: false, lineHeight: 18 } });
    this.words.anchor.set(0, 0);
    this.addChild(this.box, this.face, this.words);
    this.visible = false;
  }

  /** Say `text` as Jelly `color` for `seconds` (not counting the slide in and out), typing over `typeSeconds`. */
  say(color: Color, text: string, seconds: number, typeSeconds = 0): void {
    this.full = text;
    this.color = color;
    this.typeS = reducedMotion?.matches ? 0 : typeSeconds;
    this.age = 0;
    this.hold = seconds;
    this.leaving = -1;
    this.visible = true;
  }

  /** Slide away now (the round ended, or the last Jelly popped). */
  dismiss(): void {
    if (this.visible && this.leaving < 0) this.leaving = 0;
  }

  hush(): void {
    this.visible = false;
    this.leaving = -1;
  }

  /** Lay out over the strip rect (x, y, w, h); `pointX` is the speaker's column centre, for the notch. */
  update(dt: number, t: number, x: number, y: number, w: number, h: number, pointX: number): void {
    if (!this.visible) return;
    this.age += dt;
    if (this.leaving < 0 && this.age > IN_S + this.hold) this.leaving = 0;
    if (this.leaving >= 0) {
      this.leaving += dt;
      if (this.leaving >= OUT_S) return this.hush();
    }
    const inK = reducedMotion?.matches ? 1 : easeOutBack(Math.min(1, this.age / IN_S));
    const outK = this.leaving >= 0 ? this.leaving / OUT_S : 0;
    this.alpha = Math.min(1, this.age / (IN_S * 0.5)) * (1 - outK);
    const drop = (1 - inK) * -h * 0.6 - outK * h * 0.4;

    const lw = Math.max(2.5, h * 0.035);
    const r = h * 0.42;
    const by = y + drop;
    const g = this.box.clear();
    // offset shadow, white comic card, and a notch at the bottom pointing at the speaker's column
    g.roundRect(x + lw, by + lw * 1.6, w, h, r).fill({ color: INK, alpha: 0.3 });
    g.roundRect(x, by, w, h, r).fill({ color: 0xffffff }).stroke({ width: lw, color: INK });
    const notch = h * 0.16;
    const nx = Math.min(Math.max(pointX, x + r + notch), x + w - r - notch);
    g.poly([nx - notch, by + h, nx + notch, by + h, nx, by + h + notch * 1.1]).fill({ color: 0xffffff });
    g.moveTo(nx - notch, by + h).lineTo(nx, by + h + notch * 1.1).lineTo(nx + notch, by + h).stroke({ width: lw, color: INK, join: 'round', cap: 'round' });

    // portrait: the speaker in a tinted roundel that pokes up out of the banner, bobbing as it talks
    const ps = h * 1.12;
    const px = x + h * 0.14;
    const py = by + h - ps - h * 0.06;
    const talking = this.age < IN_S + Math.max(this.typeS, 0.6);
    const bob = talking && !reducedMotion?.matches ? Math.abs(Math.sin(t * 11)) : 0;
    g.roundRect(px + lw, py + lw * 1.4, ps, ps, ps * 0.3).fill({ color: INK, alpha: 0.25 });
    g.roundRect(px, py, ps, ps, ps * 0.3).fill({ color: mix(PALETTE[this.color], 0xffffff, 0.75) }).stroke({ width: lw, color: INK });
    const f = this.face.clear();
    const fc = ps * 0.82;
    const sx = 1 + bob * 0.05;
    const sy = 1 - bob * 0.07;
    f.setTransform(sx, 0, 0, sy, px + (ps - fc * sx) / 2, py + ps - fc * sy - ps * 0.04 - bob * ps * 0.06);
    drawJelly(f, this.color, fc, t, 0, TAUNT_MOOD[this.color], this.color * 7, { x: 0, y: 0 });

    // the line, typed out word by word in step with the babble; the font steps down until it fits in two lines
    const tx = px + ps + h * 0.2;
    const wrap = Math.max(40, x + w - tx - h * 0.25);
    const st = this.words.style;
    if (st.wordWrapWidth !== wrap) st.wordWrapWidth = wrap;
    for (let fs = Math.min(17, Math.round(h * 0.34)); fs >= 11; fs--) {
      if (st.fontSize !== fs) {
        st.fontSize = fs;
        st.lineHeight = Math.round(fs * 1.12);
      }
      this.words.text = this.full;
      if (this.words.height <= h - lw * 2 - 2) break;
    }
    // place it from the finished line's height, so nothing moves as the words type in
    const top = by + (h - this.words.height) / 2;
    const typed = this.age - IN_S * 0.6;
    const ws = this.full.split(' ');
    this.words.text = this.typeS > 0 && typed < this.typeS ? ws.slice(0, Math.max(1, 1 + Math.floor((ws.length * Math.max(0, typed)) / this.typeS))).join(' ') : this.full;
    this.words.position.set(tx, top);
  }
}
