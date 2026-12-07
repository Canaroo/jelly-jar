import { Container, Graphics, Text } from 'pixi.js';
import type { ToonKind } from '@jelly/core';
import { reducedMotion } from '../tuning';
import { INK } from './jelly';
import { DISPLAY_FONT } from './theme';

/**
 * Toon Blob one-liners: a small speech bubble beside the blob, like a tank's taunt before it fires in an
 * old artillery game. It pops in, stays a beat, and is gone before the action lands, so it never covers
 * the jar or slows play. One bubble at a time; a new line replaces the old one.
 */

/** What each blob says as it parachutes in. */
export const TOON_ARRIVAL: Record<ToonKind, string> = {
  boom: 'Coming in hot!',
  zap: 'New sheriff in town!',
  slick: 'For my next trick…',
  squish: 'Scooch over!',
  tick: 'Did I miss anything?',
  copy: "Don't mind me…",
};

/** What each blob says as it goes off: four each, dealt from a shuffled deck (all four before any repeats, never twice in a row). */
export const TOON_LINES: Record<ToonKind, readonly string[]> = {
  boom: ['Lights out, Jellies!', "I've got a short fuse!", 'Anger management? Pass.', 'Hit the deck, squishies!'],
  zap: ['Yee-haw, lights on!', "Shocking, ain't it?!", 'Reach for the sky!', 'Draw, ya varmints!'],
  slick: ["Now you don't!", 'Pick a color, any color!', 'Abraca-jelly!', 'No refunds, folks!'],
  squish: ['Ten tons of hug!', 'Everybody, suck it in!', 'Personal space? Pfft.', 'Squish-a-roonie!'],
  tick: ['Five more minutes!', 'Hold everything!', "Time flies. You don't.", 'Wakey wakey, rush hour!'],
  // a line wrapped in *asterisks* is shown in italics (a stage direction): a mime's best line is silence
  copy: ['Nice color. Mine now.', 'Who wore it better?', 'Copy that!', '*mimes loudly*'],
};

const deck: Partial<Record<ToonKind, string[]>> = {};
const lastLine: Partial<Record<ToonKind, string>> = {};

export function pickLine(kind: ToonKind): string {
  let d = deck[kind];
  if (!d?.length) {
    d = [...TOON_LINES[kind]];
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    // a fresh deck never opens with the line that closed the last one (lines are dealt from the end)
    if (d.length > 1 && d[d.length - 1] === lastLine[kind]) [d[0], d[d.length - 1]] = [d[d.length - 1], d[0]];
    deck[kind] = d;
  }
  const line = d.pop()!;
  lastLine[kind] = line;
  return line;
}

/** Seconds for the pop-in and the fade-out. */
const POP_S = 0.14;
const FADE_S = 0.18;

export class SpeechBubble extends Container {
  private readonly box = new Graphics();
  private readonly words: Text;
  private life = 0;
  private max = 1;

  constructor() {
    super();
    this.words = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '700', fontSize: 16, fill: INK, align: 'center', wordWrap: true, breakWords: false } });
    this.words.anchor.set(0.5);
    this.addChild(this.box, this.words);
    this.visible = false;
  }

  /** Say `text` for `seconds` (fade included). */
  say(text: string, seconds: number): void {
    const stage = /^\*(.+)\*$/.exec(text);
    this.words.style.fontStyle = stage ? 'italic' : 'normal';
    this.words.text = stage ? stage[1] : text;
    this.life = this.max = seconds;
    this.visible = true;
  }

  hush(): void {
    this.life = 0;
    this.visible = false;
  }

  /**
   * Place it by the speaker: (x, y) is the top centre of the blob and `size` its height, in this layer's
   * pixels; `viewW` and `cell` keep it inside the jar and size the text. Above the blob when there is
   * room, else below it, with the tail pointing at the blob either way.
   */
  update(dt: number, x: number, y: number, size: number, viewW: number, cell: number): void {
    if (!this.visible) return;
    this.life -= dt;
    if (this.life <= 0) {
      this.hush();
      return;
    }
    const fs = Math.max(13, Math.round(cell * 0.4));
    const st = this.words.style;
    if (st.fontSize !== fs) st.fontSize = fs;
    const wrap = Math.max(cell * 3, Math.min(viewW - cell * 0.6, cell * 5.2));
    if (st.wordWrapWidth !== wrap) st.wordWrapWidth = wrap;

    const padX = fs * 0.6;
    const padY = fs * 0.4;
    const w = this.words.width + padX * 2;
    const h = this.words.height + padY * 2;
    const tail = fs * 0.55;
    const gap = cell * 0.08;
    const above = y - gap - tail - h >= -cell * 0.2;
    const by = above ? y - gap - tail - h : y + size + gap + tail;
    const bx = Math.min(Math.max(x - w / 2, 2), Math.max(2, viewW - w - 2));
    const tx = Math.min(Math.max(x, bx + fs * 0.9), bx + w - fs * 0.9);
    const lw = Math.max(2, fs * 0.16);

    const g = this.box;
    g.clear();
    // soft offset shadow, body, then the tail over the border so the joint is seamless
    g.roundRect(bx + lw, by + lw * 1.5, w, h, fs * 0.5).fill({ color: INK, alpha: 0.25 });
    g.roundRect(bx, by, w, h, fs * 0.5).fill({ color: 0xffffff }).stroke({ width: lw, color: INK });
    const edge = above ? by + h : by;
    const tip = above ? edge + tail : edge - tail;
    g.poly([tx - tail * 0.55, edge, tx + tail * 0.55, edge, tx - tail * 0.1, tip]).fill({ color: 0xffffff });
    g.moveTo(tx - tail * 0.55, edge).lineTo(tx - tail * 0.1, tip).lineTo(tx + tail * 0.55, edge).stroke({ width: lw, color: INK, join: 'round', cap: 'round' });
    this.words.position.set(bx + w / 2, by + h / 2);

    // pop in from the tail, hold, fade
    const age = this.max - this.life;
    const still = reducedMotion?.matches;
    const k = still || age >= POP_S ? 1 : easeOutBack(age / POP_S);
    this.pivot.set(tx, tip);
    this.position.set(tx, tip);
    this.scale.set(k);
    this.alpha = Math.min(1, this.life / FADE_S, still ? age / POP_S + 0.2 : 1);
  }
}

function easeOutBack(u: number): number {
  const s = 1.9;
  const v = u - 1;
  return 1 + (s + 1) * v * v * v + s * v * v;
}
