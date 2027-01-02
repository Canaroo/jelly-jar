import { Container, Graphics, Text } from 'pixi.js';
import type { Color, Game } from '@jelly/core';
import { INK, drawJelly, placeUnit, star, type Mood } from './jelly';
import { CARD_MUTED, DISPLAY_FONT, candyCard } from './theme';

const FONT = DISPLAY_FONT; // 2.9: the game's own font, not the phone's

interface Slot {
  flinchAt: number;
  faintAt: number; // time the color was wiped out (-1 = still in play)
  count: number;
  bumpAt: number;
  label: Text;
}

/**
 * The "specimen" sidebar: one big Jelly per color with its remaining count.
 * They dance to the beat, flinch when their color gets popped, cackle when you're in danger,
 * and keel over dizzy when their color is wiped out.
 */
export class Trio extends Container {
  private g = new Graphics();
  private title: Text;
  private slots: Slot[];
  private x0 = 0;
  private y0 = 0;
  private slotH = 0;
  private size = 0;
  panelH = 0;
  /** This card's place, for what's shown there instead (the Candy Kitchen's orders): x, y, w, h, room kept at the bottom, a row or a column. */
  box: [number, number, number, number, number, boolean] = [0, 0, 0, 0, 0, true];
  private panelW = 0;
  /** Top-left of each specimen's unit box. */
  private pos: { px: number; py: number }[] = [];

  constructor() {
    super();
    this.title = new Text({ text: 'JELLIES', style: { fontFamily: FONT, fontWeight: '800', fontSize: 12, fill: CARD_MUTED, letterSpacing: 1 } });
    this.title.anchor.set(0.5, 0);
    this.slots = [0, 1, 2].map(() => {
      const label = new Text({
        text: '0',
        style: { fontFamily: FONT, fontWeight: '900', fontSize: 16, fill: 0xffffff, stroke: { color: INK, width: 3, join: 'round' } },
      });
      label.anchor.set(0.5, 0.5);
      return { flinchAt: -9, faintAt: -1, count: -1, bumpAt: -9, label };
    });
    this.addChild(this.g, this.title, ...this.slots.map((s) => s.label));
  }

  /** Vertical column, or with `rowH` a horizontal row (portrait top strip) with counts beside each Jelly. */
  layout(x0: number, y0: number, w: number, cell: number, panelRowH = 0, padB = 0): void {
    this.x0 = x0;
    this.y0 = y0;

    this.panelW = w;
    if (panelRowH) {
      const slotW = w / 3;
      this.panelH = panelRowH;
      this.box = [x0, y0, w, panelRowH, padB, true];
      // `padB`: room kept along the card's bottom (the par meter sits there); the Jellies share the rest
      const rowH = panelRowH - padB;
      this.size = Math.min(slotW * 0.56, rowH * 0.74);
      this.title.visible = false;
      // a narrow strip (versus) shrinks Jelly and number together so each pair stays inside its third
      let fsRow = Math.max(12, cell * 0.55);
      const fitW = slotW * 0.94 - 4;
      if (this.size + fsRow * 1.15 > fitW) {
        const k = fitW / (this.size + fsRow * 1.15);
        this.size *= k;
        fsRow = Math.max(10, fsRow * k);
      }
      this.slots.forEach((s, i) => {
        const sx = x0 + i * slotW;
        // each Jelly and its count read as one pair: 4px apart, the pair centered in its third (wide gaps between pairs)
        const fs = fsRow;
        const groupW = this.size + 4 + fs * 1.15;
        const gx = sx + (slotW - groupW) / 2;
        this.pos[i] = { px: gx, py: y0 + (rowH - this.size) / 2 - rowH * 0.02 };
        s.label.style.fontSize = fs;
        s.label.anchor.set(0, 0.5);
        s.label.position.set(gx + this.size + 4, y0 + rowH / 2);
      });
      return;
    }
    this.title.visible = true;
    this.slotH = cell * 1.95;
    this.panelH = cell * 0.55 + this.slotH * 3 + cell * 0.1;
    this.size = Math.min(w * 0.78, this.slotH * 0.68);
    this.box = [x0, y0, w, this.panelH, 0, false];
    this.slots.forEach((_, i) => {
      this.pos[i] = { px: x0 + w / 2 - this.size / 2, py: y0 + cell * 0.55 + i * this.slotH + this.slotH * 0.06 };
    });
    this.title.style.fontSize = Math.max(8, cell * 0.28);
    this.title.position.set(x0 + w / 2, y0 + cell * 0.18);
    this.slots.forEach((s, i) => {
      s.label.style.fontSize = Math.max(11, cell * 0.5);
      s.label.anchor.set(0.5, 0.5);
      s.label.position.set(x0 + w / 2, y0 + cell * 0.55 + i * this.slotH + this.slotH * 0.86);
    });
  }

  reset(game: Game): void {
    const counts = game.jelliesByColor();
    this.slots.forEach((s, i) => {
      s.count = counts[i];
      s.faintAt = counts[i] === 0 ? -100 : -1;
      s.flinchAt = -9;
      s.label.text = String(counts[i]);
    });
  }

  /** Popped jellies by color, called after the board has been cleared. */
  onPop(hit: Set<Color>, counts: [number, number, number], t: number): void {
    this.slots.forEach((s, i) => {
      if (hit.has(i as Color)) s.flinchAt = t;
      if (counts[i] !== s.count) {
        s.count = counts[i];
        s.label.text = String(counts[i]);
        s.bumpAt = t;
      }
      if (counts[i] === 0 && s.faintAt < 0) s.faintAt = t;
    });
  }

  private cheerAt = -9;
  private cheerBig = 1;

  /** Big chain: the trio jumps for joy (the more chain, the higher). */
  cheer(t: number, chain: number): void {
    this.cheerAt = t;
    this.cheerBig = Math.min(chain, 5);
  }

  update(t: number, beatPulse: number, danger: boolean, lost: boolean): void {
    const g = this.g.clear();
    candyCard(g, this.x0, this.y0, this.panelW, this.panelH);

    const size = this.size;
    this.slots.forEach((s, i) => {
      const { px, py } = this.pos[i];
      const cx = px + size / 2;

      let mood: Mood = 'calm';
      let rot = Math.sin(t * 2.2 + i * 2.1) * 0.1;
      let sx = 1;
      let sy = 1;
      let dx = 0;
      let dy = 0;
      let alpha = 1;
      const flinch = t - s.flinchAt;

      if (s.faintAt >= 0 || s.faintAt === -100) {
        // wiped out: keel over, stars circle, then a faded silhouette remains
        const a = s.faintAt === -100 ? 9 : t - s.faintAt;
        const k = Math.min(1, a / 0.45);
        mood = 'dizzy';
        // tip over to the left, away from the counter, and slump down a little
        rot = -k * 1.3 + Math.sin(a * 18) * 0.06 * (1 - k);
        dx = k * size * 0.2;
        dy = k * size * 0.02;
        alpha = a > 2.2 ? 0.35 : 1;
        if (a < 2.2) {
          for (let j = 0; j < 3; j++) {
            const ang = a * 5 + (j * Math.PI * 2) / 3;
            star(g, cx + Math.cos(ang) * size * 0.42, py - size * 0.02 + Math.sin(ang) * size * 0.12, size * 0.1, 0xffe27a, Math.min(1, (2.2 - a) * 2));
          }
        }
      } else if (flinch < 0.55) {
        mood = 'surprised';
        dx = Math.sin(flinch * 60) * size * 0.06 * (1 - flinch / 0.55);
        const k = Math.max(0, 1 - flinch / 0.2);
        sy = 1 - 0.25 * k;
        sx = 1 + 0.15 * k;
      } else if (t - this.cheerAt < 0.4 + this.cheerBig * 0.2 && !lost) {
        // cheering: staggered hops with a spin
        const a = t - this.cheerAt - i * 0.07;
        const ph = a > 0 ? (a % 0.36) / 0.36 : 0;
        mood = 'glee';
        dy = -Math.sin(ph * Math.PI) * size * (0.12 + this.cheerBig * 0.04);
        sy = 1 + Math.sin(ph * Math.PI) * 0.08 - (ph > 0.9 ? 0.12 : 0);
        sx = 1 / sy;
        rot = Math.sin(a * 14) * 0.18;
      } else if (lost || danger) {
        // cackling: bouncing in place
        mood = 'glee';
        dy = -Math.abs(Math.sin(t * 9 + i)) * size * 0.14;
        rot = Math.sin(t * 9 + i) * 0.12;
      } else if (s.count === 1) {
        mood = 'panic';
        dx = Math.sin(t * 30) * size * 0.03;
      } else {
        // dancing: staggered bob on the beat
        const lag = Math.max(0, beatPulse - i * 0.05);
        sy = 1 - lag * 0.09;
        sx = 1 + lag * 0.05;
        dy = -(Math.sin(t * 3 + i * 1.7) ** 2) * size * 0.05;
      }

      placeUnit(g, px + dx, py + dy, size, sx, sy, rot, 0.5, 1);
      drawJelly(g, i as Color, size, t, 0, mood, i * 17, { x: -0.7, y: 0.2 }, alpha);
      g.resetTransform();

      const bump = t - s.bumpAt;
      s.label.scale.set(bump < 0.3 ? 1 + 0.45 * Math.exp(-bump * 12) * Math.cos(bump * 25) : 1);
      s.label.alpha = s.count === 0 ? 0.35 : 1;
    });
  }
}
