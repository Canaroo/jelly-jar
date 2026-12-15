import { Container, Graphics, Text } from 'pixi.js';
import { BOARD_VISIBLE_H, BOARD_W, decodeBoard } from '@jelly/protocol';
import type { Color } from '@jelly/core';
import { INK, OUTLINE, PALETTE, mix } from './jelly';
import { DISPLAY_FONT, candyCard } from './theme';

const FONT = DISPLAY_FONT; // 2.9: the game's own font, not the phone's
const DANGER = 0xff2a55;
const MAX_OPPS = 3;

export interface OppState {
  id: string;
  name: string;
  board: string;
  jellies: number;
  danger: boolean;
  wins: number;
  winsNeeded: number;
  connected: boolean;
  /** Overflowed this round (free-for-all). */
  out: boolean;
  /** Time (s) this player was last hit by garbage, for a flash. */
  hitAt: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Labels {
  name: Text;
  count: Text;
  out: Text;
}

/**
 * Opponents' live mini-jars: name, Jellies left, round wins, danger pulse and a flash when hit.
 * One opponent gets a roomy layout; 2–3 (free-for-all) share the space side by side (portrait strip)
 * or stacked (side panel).
 */
export class OppView extends Container {
  states: OppState[] = [];
  private g = new Graphics();
  private labels: Labels[] = [];
  private rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private drawBox = false;
  private cache = new Map<string, { board: string; cells: ReturnType<typeof decodeBoard> }>();

  constructor() {
    super();
    this.addChild(this.g);
    for (let i = 0; i < MAX_OPPS; i++) {
      const l: Labels = {
        name: new Text({ text: '', style: { fontFamily: FONT, fontWeight: '800', fontSize: 12, fill: 0xeef2ff } }),
        count: new Text({ text: '', style: { fontFamily: FONT, fontWeight: '900', fontSize: 14, fill: 0xffffff, stroke: { color: INK, width: 3 } } }),
        out: new Text({ text: 'OUT', style: { fontFamily: FONT, fontWeight: '900', fontSize: 12, fill: 0xffffff, stroke: { color: INK, width: 3 }, letterSpacing: 1 } }),
      };
      l.out.anchor.set(0.5);
      this.labels.push(l);
      this.addChild(l.name, l.count, l.out);
    }
    this.visible = false;
  }

  /** `box`: draw our own panel background (side layout); the strip draws one for us in portrait. */
  layout(x: number, y: number, w: number, h: number, box: boolean): void {
    this.rect = { x, y, w, h };
    this.drawBox = box;
  }

  update(t: number): void {
    const g = this.g.clear();
    this.labels.forEach((l) => (l.name.visible = l.count.visible = l.out.visible = false));
    const list = this.states.slice(0, MAX_OPPS);
    if (!list.length) return;
    const { x, y, w, h } = this.rect;
    if (this.drawBox) candyCard(g, x, y, w, h);
    const tall = h > w * 1.3;
    const n = list.length;
    list.forEach((s, i) => {
      // split the space: columns in the strip, rows in the side panel
      const r: Rect = tall ? { x, y: y + (h / n) * i, w, h: h / n } : { x: x + (w / n) * i, y, w: w / n, h };
      if (n === 1) this.drawWide(g, s, r, t, this.labels[i], tall);
      else if (tall) this.drawWide(g, s, r, t, this.labels[i], false);
      else this.drawCompact(g, s, r, t, this.labels[i]);
    });
  }

  private cells(s: OppState) {
    let c = this.cache.get(s.id);
    if (!c || c.board !== s.board) {
      c = { board: s.board, cells: decodeBoard(s.board) };
      this.cache.set(s.id, c);
    }
    return c.cells;
  }

  private grid(g: Graphics, s: OppState, gx: number, gy: number, cs: number, t: number): void {
    const gw = cs * BOARD_W;
    const gh = cs * BOARD_VISIBLE_H;
    const live = s.danger && !s.out;
    const pulse = live ? 0.5 + 0.5 * Math.sin(t * 10) : 0;
    // since 3.2 a tiny die-cut sticker, like the big jar: ink, white, then the glass with an ink (or danger) edge
    g.roundRect(gx - 4.5, gy - 4.5, gw + 9, gh + 9, 5).fill({ color: OUTLINE });
    g.roundRect(gx - 3, gy - 3, gw + 6, gh + 6, 4).fill({ color: 0xffffff });
    g.roundRect(gx - 1.5, gy - 1.5, gw + 3, gh + 3, 3)
      .fill({ color: 0x0b1020, alpha: 0.95 })
      .stroke({ width: live ? 1.5 : 1, color: live ? mix(OUTLINE, DANGER, pulse) : OUTLINE });
    const dim = s.out || !s.connected ? 0.35 : 1;
    for (const c of this.cells(s)) {
      const px = gx + c.x * cs;
      const py = gy + (BOARD_VISIBLE_H - 1 - c.y) * cs;
      const col = c.color >= 0 ? PALETTE[c.color as Color] : 0x8b97b8;
      if (c.kind === 'jelly') g.circle(px + cs / 2, py + cs / 2, cs * 0.5).fill({ color: col, alpha: dim });
      else g.roundRect(px + 0.3, py + 0.3, cs - 0.6, cs - 0.6, cs * 0.3).fill({ color: col, alpha: (c.kind === 'garbage' ? 0.65 : 0.95) * dim });
    }
    const ha = t - s.hitAt;
    if (ha < 0.4) g.roundRect(gx - 1.5, gy - 1.5, gw + 3, gh + 3, 3).fill({ color: 0xffffff, alpha: 0.35 * (1 - ha / 0.4) });
  }

  private pips(g: Graphics, s: OppState, x0: number, cy: number, pr: number): void {
    for (let i = 0; i < s.winsNeeded; i++) {
      const cx = x0 + pr + i * pr * 2.8;
      if (i < s.wins) g.circle(cx, cy, pr).fill(0xffbe00);
      else g.circle(cx, cy, pr).stroke({ width: 1.2, color: 0x8b97b8 });
    }
  }

  private outLabel(l: Labels, s: OppState, cx: number, cy: number, size: number): void {
    if (!s.out) return;
    l.out.visible = true;
    l.out.style.fontSize = size;
    l.out.position.set(cx, cy);
  }

  /** Grid plus a text column (wide), or name / grid / count stacked (tall: one opponent in the side panel). */
  private drawWide(g: Graphics, s: OppState, r: Rect, t: number, l: Labels, tall: boolean): void {
    const { x, y, w, h } = r;
    const pad = Math.max(4, Math.min(w, h) * 0.07);
    const fs = Math.max(8, Math.min(11, (tall ? w : h) * 0.15));
    const countFs = Math.max(11, Math.min(18, (tall ? w : h) * 0.24));
    const pr = Math.max(2.5, fs * 0.33);
    const textH = fs * 1.3;
    const footH = countFs * 1.2;
    const cs = tall
      ? Math.floor(Math.min((h - pad * 2 - textH - footH) / BOARD_VISIBLE_H, (w - pad * 2) / BOARD_W) * 10) / 10
      : Math.floor(Math.min((h - 6) / BOARD_VISIBLE_H, (w * 0.5) / BOARD_W) * 10) / 10; // as tall as the strip allows (≈40×80 on a phone)
    const gw = cs * BOARD_W;
    const gh = cs * BOARD_VISIBLE_H;
    const gx = tall ? x + (w - gw) / 2 : x + pad;
    const gy = tall ? y + pad + textH : y + (h - gh) / 2;
    this.grid(g, s, gx, gy, cs, t);
    this.outLabel(l, s, gx + gw / 2, gy + gh / 2, Math.max(9, gw * 0.32));

    const tx = tall ? x + pad : gx + gw + pad;
    const tw = tall ? w - pad * 2 : x + w - tx - pad * 0.5;
    this.drawName(l, s, tx, y + pad * 0.6, tw, fs);
    l.count.visible = true;
    l.count.style.fontSize = countFs;
    l.count.text = String(s.jellies);
    l.count.alpha = s.out ? 0.4 : 1;
    l.count.position.set(tx, tall ? gy + gh + 2 : y + h * 0.34);
    const pipY = tall ? gy + gh + 2 + countFs * 0.6 : y + h - pad - pr;
    const pipX0 = tall ? x + w - pad - pr * 2 - (s.winsNeeded - 1) * pr * 2.8 : tx;
    this.pips(g, s, pipX0, pipY, pr);
  }

  /** Free-for-all in the portrait strip: name on top, mini-jar below with the Jelly count on it. */
  private drawCompact(g: Graphics, s: OppState, r: Rect, t: number, l: Labels): void {
    const { x, y, w, h } = r;
    const fs = Math.max(7, Math.min(9, w * 0.17));
    const pr = Math.max(1.8, fs * 0.26);
    const top = fs * 1.25 + pr * 2 + 3;
    const cs = Math.floor(Math.min((h - top - 4) / BOARD_VISIBLE_H, (w - 6) / BOARD_W) * 10) / 10;
    const gw = cs * BOARD_W;
    const gh = cs * BOARD_VISIBLE_H;
    const gx = x + (w - gw) / 2;
    const gy = y + h - gh - 3;
    this.grid(g, s, gx, gy, cs, t);
    this.drawName(l, s, x + 3, y + 2, w - 6, fs);
    this.pips(g, s, x + 3, y + fs * 1.25 + pr + 2, pr);
    l.count.visible = true;
    l.count.style.fontSize = Math.max(10, Math.min(14, gw * 0.42));
    l.count.text = String(s.jellies);
    l.count.alpha = s.out ? 0.4 : 1;
    l.count.position.set(gx + gw + 1 - l.count.width, gy + gh - l.count.height + 2);
    this.outLabel(l, s, gx + gw / 2, gy + gh / 2, Math.max(8, gw * 0.3));
  }

  private drawName(l: Labels, s: OppState, x: number, y: number, maxW: number, fs: number): void {
    l.name.visible = true;
    l.name.style.fontSize = fs;
    l.name.text = fit(s.connected ? s.name : `${s.name}…`, maxW, fs);
    l.name.alpha = s.connected && !s.out ? 1 : 0.5;
    l.name.position.set(x, y);
  }
}

/** Rough truncation so long names never spill out of a tiny box. */
function fit(s: string, maxW: number, fs: number): string {
  const max = Math.max(3, Math.floor(maxW / (fs * 0.58)));
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
