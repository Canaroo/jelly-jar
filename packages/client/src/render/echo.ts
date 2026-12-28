import { Container, Graphics, Text } from 'pixi.js';
import { BOARD_VISIBLE_H, BOARD_W, decodeBoard } from '@jelly/protocol';
import type { Color } from '@jelly/core';
import { INK, OUTLINE, PALETTE } from './jelly';
import { DISPLAY_FONT } from './theme';

/**
 * Duet Hall (4.3+): the jars you've already played, tiny, replaying beside the one you're on. They keep step with
 * your Drops (Drop 12 here shows them after their Drop 12), so there's never anything to hurry for.
 */
export class EchoView extends Container {
  /** One string (encodeBoard) per jar, and its letter. */
  boards: { name: string; board: string }[] = [];
  private g = new Graphics();
  private labels: Text[] = [];
  private rect = { x: 0, y: 0, w: 0, h: 0 };
  private shown = '';

  constructor() {
    super();
    this.addChild(this.g);
    for (let i = 0; i < 2; i++) {
      const t = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 11, fill: 0xffffff, stroke: { color: INK, width: 3 } } });
      t.anchor.set(0.5, 1);
      this.labels.push(t);
      this.addChild(t);
    }
  }

  layout(x: number, y: number, w: number, h: number): void {
    this.rect = { x, y, w, h };
    this.shown = '';
  }

  update(): void {
    const key = this.boards.map((b) => b.name + b.board).join('|');
    if (key === this.shown) return;
    this.shown = key;
    const g = this.g.clear();
    this.labels.forEach((l) => (l.visible = false));
    const n = this.boards.length;
    if (!n) return;
    const { x, y, w, h } = this.rect;
    const slot = w / n;
    const cs = Math.min((h - 10) / BOARD_VISIBLE_H, (slot - 10) / BOARD_W);
    const gw = cs * BOARD_W;
    const gh = cs * BOARD_VISIBLE_H;
    this.boards.forEach((b, i) => {
      const gx = x + slot * i + (slot - gw) / 2;
      const gy = y + (h - gh) / 2;
      // a tiny die-cut sticker, like the big jar and the versus mini-jars
      g.roundRect(gx - 4.5, gy - 4.5, gw + 9, gh + 9, 6).fill({ color: OUTLINE });
      g.roundRect(gx - 3, gy - 3, gw + 6, gh + 6, 5).fill({ color: 0xffffff });
      g.roundRect(gx - 1.5, gy - 1.5, gw + 3, gh + 3, 3).fill({ color: 0x2a1238 });
      for (const c of decodeBoard(b.board)) {
        const px = gx + c.x * cs;
        const py = gy + (BOARD_VISIBLE_H - 1 - c.y) * cs;
        const col = c.color >= 0 ? PALETTE[c.color as Color] : 0x8b97b8;
        if (c.kind === 'jelly') g.circle(px + cs / 2, py + cs / 2, cs * 0.5).fill({ color: col });
        else g.roundRect(px + 0.2, py + 0.2, cs - 0.4, cs - 0.4, cs * 0.3).fill({ color: col, alpha: 0.75 });
      }
      const l = this.labels[i];
      if (!l) return;
      l.visible = true;
      l.text = b.name;
      l.position.set(gx + gw / 2, gy + 14);
    });
  }
}
