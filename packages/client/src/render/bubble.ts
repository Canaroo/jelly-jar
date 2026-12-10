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

/** The last Jelly's last words, said in the spotlight just before its final bow (1.41). */
export const LAST_WORDS: readonly string[] = [
  'Tell my mom I wobbled!',
  'I regret nothing!',
  'Remember me as squishy!',
  'Was it something I said?',
  'Avenge meee!',
  'Worth it.',
  'I see the light!',
  'Say cheese!',
  'Not the face!',
  'Goodbye, cruel jar!',
  'I had a good jiggle.',
  "Don't wait up!",
];

let lastWordsDeck: string[] = [];
let lastWordsLast = '';

/** Dealt like the blobs' lines: every one comes up before any repeats, never the same twice in a row. */
export function pickLastWords(): string {
  if (!lastWordsDeck.length) {
    lastWordsDeck = [...LAST_WORDS];
    for (let i = lastWordsDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lastWordsDeck[i], lastWordsDeck[j]] = [lastWordsDeck[j], lastWordsDeck[i]];
    }
    const n = lastWordsDeck.length - 1;
    if (lastWordsDeck[n] === lastWordsLast) [lastWordsDeck[0], lastWordsDeck[n]] = [lastWordsDeck[n], lastWordsDeck[0]];
  }
  lastWordsLast = lastWordsDeck.pop()!;
  return lastWordsLast;
}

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

export interface SayOptions {
  /** Type the words out over this many seconds, in step with the speaker's babble (0: all at once). */
  typeSeconds?: number;
  /** A name tag pinned to the bubble's top edge (first meeting): e.g. "Dizzy-Tick · freezes time". */
  tag?: { text: string; color: number };
}

export class SpeechBubble extends Container {
  private readonly box = new Graphics();
  private readonly words: Text;
  private readonly tagBox = new Graphics();
  private readonly tagText: Text;
  private full = '';
  private typeS = 0;
  private hasTag = false;
  private tagColor = 0xffffff;
  private life = 0;
  private max = 1;
  /** Stepping aside from the falling Drop (eased), and how faded it is when it can't (0→1). */
  private bx = NaN;
  private dim = 0;
  /** Seconds it has waited, faded, for a Drop to pass (its clock stops meanwhile, so the line isn't missed). */
  private waited = 0;

  constructor() {
    super();
    // left-aligned and laid out from its top-left corner: as it types, each word appears where it will stay
    this.words = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '800', fontSize: 16, fill: INK, align: 'left', wordWrap: true, breakWords: false } });
    this.words.anchor.set(0, 0);
    this.tagText = new Text({ text: '', style: { fontFamily: DISPLAY_FONT, fontWeight: '800', fontSize: 12, fill: 0xffffff, stroke: { color: INK, width: 3, join: 'round' } } });
    this.tagText.anchor.set(0, 0.5);
    this.addChild(this.box, this.words, this.tagBox, this.tagText);
    this.visible = false;
  }

  /** Say `text` for `seconds` (fade included). */
  say(text: string, seconds: number, opts: SayOptions = {}): void {
    const stage = /^\*(.+)\*$/.exec(text);
    this.words.style.fontStyle = stage ? 'italic' : 'normal';
    this.full = stage ? stage[1] : text;
    this.words.text = this.full;
    this.typeS = reducedMotion?.matches ? 0 : Math.max(0, opts.typeSeconds ?? 0);
    this.bx = NaN;
    this.dim = 0;
    this.waited = 0;
    this.hasTag = !!opts.tag;
    this.tagText.text = opts.tag?.text ?? '';
    this.tagColor = opts.tag?.color ?? 0xffffff;
    this.tagBox.visible = this.tagText.visible = this.hasTag;
    this.life = this.max = seconds;
    this.visible = true;
  }

  hush(): void {
    this.life = 0;
    this.visible = false;
  }

  /**
   * Place it by the speaker: (x, y) is the top centre of the speaker and `size` its height, in this layer's
   * pixels; `viewW` and `cell` keep it inside the jar and size the text. Above the speaker when there is
   * room, else below it, with the tail pointing at the speaker either way.
   */
  /**
   * `lane`: during live play, the falling Drop's columns from the top of the jar down to where it will land
   * (same coordinates as x/y). The bubble steps sideways out of it, or fades right down if there's no room,
   * so it never hides the Drop or its landing spot.
   */
  update(dt: number, x: number, y: number, size: number, viewW: number, cell: number, lane: { x0: number; x1: number; y1: number } | null = null): void {
    if (!this.visible) return;
    // faded out of a falling Drop's way: hold the line (and its typing) until it's back, up to 4 s
    if (this.dim > 0.5 && this.waited < 4) this.waited += dt;
    else this.life -= dt;
    if (this.life <= 0) {
      this.hush();
      return;
    }
    const age = this.max - this.life;
    // comic-book size: big enough to read at a glance
    const fs = Math.max(15, Math.round(cell * 0.5));
    const st = this.words.style;
    if (st.fontSize !== fs) st.fontSize = fs;
    const padX = fs * 0.6;
    const padY = fs * 0.42;
    const tail = fs * 0.55;
    const gap = cell * 0.08;
    const tagH = this.hasTag ? fs * 1.05 : 0;
    // measure the whole line (so the bubble doesn't grow as it types) at a given wrap width
    const lay = (wrap: number) => {
      if (st.wordWrapWidth !== wrap) st.wordWrapWidth = wrap;
      this.words.text = this.full;
      const w = this.words.width + padX * 2;
      const h = this.words.height + padY * 2;
      const above = y - gap - tail - h - tagH * 0.6 >= -cell * 0.2;
      return { w, h, above, by: above ? y - gap - tail - h : y + size + gap + tail };
    };
    let L = lay(Math.max(cell * 3.4, Math.min(viewW - cell * 0.5, cell * 6.2)));
    const centred = (w: number) => Math.min(Math.max(x - w / 2, 2), Math.max(2, viewW - w - 2));
    let target = centred(L.w);
    let dim = 0;
    const lw0 = Math.max(2.5, fs * 0.17);
    // live play: keep out of the falling Drop's lane. Step to whichever side is nearer; if the bubble is too
    // wide for either side, re-wrap it narrower to fit the roomier side; if even that won't do, fade right down.
    if (lane && L.by - (this.hasTag ? fs * 1.2 : 0) < lane.y1 && L.by + L.h + tail + lw0 > 0) {
      const m = cell * 0.12; // a little air between the bubble and the lane
      const hits = (l: number, w: number) => l < lane.x1 + m && l + w > lane.x0 - m;
      if (hits(target, L.w)) {
        const roomL = lane.x0 - m - 2;
        const roomR = viewW - 2 - (lane.x1 + m);
        const leftOf = (w: number) => lane.x0 - m - w;
        const canL = L.w <= roomL;
        const canR = L.w <= roomR;
        if (canL && (!canR || target - leftOf(L.w) <= lane.x1 + m - target)) target = leftOf(L.w);
        else if (canR) target = lane.x1 + m;
        else {
          const room = Math.max(roomL, roomR);
          const N = room - padX * 2 >= cell * 2.2 ? lay(room - padX * 2) : null;
          if (N && N.w <= room) {
            L = N;
            target = roomL >= roomR ? leftOf(N.w) : lane.x1 + m;
          } else {
            L = lay(Math.max(cell * 3.4, Math.min(viewW - cell * 0.5, cell * 6.2)));
            dim = 1;
          }
        }
      }
    }
    const { w, h, above, by } = L;
    if (this.typeS > 0 && age < this.typeS) {
      // whole words, one after another (word wrap is the same for the start of a line, so nothing moves)
      const ws = this.full.split(' ');
      this.words.text = ws.slice(0, Math.min(ws.length, 1 + Math.floor((ws.length * age) / this.typeS))).join(' ');
    }
    this.bx = Number.isNaN(this.bx) ? target : this.bx + (target - this.bx) * Math.min(1, dt * 10);
    this.dim += (dim - this.dim) * Math.min(1, dt * 8);
    const bx = this.bx;
    const tx = Math.min(Math.max(x, bx + fs * 0.9), bx + w - fs * 0.9);
    const lw = Math.max(2.5, fs * 0.17);

    const g = this.box;
    g.clear();
    // soft offset shadow, body, then the tail over the border so the joint is seamless
    g.roundRect(bx + lw, by + lw * 1.6, w, h, fs * 0.55).fill({ color: INK, alpha: 0.28 });
    g.roundRect(bx, by, w, h, fs * 0.55).fill({ color: 0xffffff }).stroke({ width: lw, color: INK });
    const edge = above ? by + h : by;
    const tip = above ? edge + tail : edge - tail;
    g.poly([tx - tail * 0.55, edge, tx + tail * 0.55, edge, tx - tail * 0.1, tip]).fill({ color: 0xffffff });
    g.moveTo(tx - tail * 0.55, edge).lineTo(tx - tail * 0.1, tip).lineTo(tx + tail * 0.55, edge).stroke({ width: lw, color: INK, join: 'round', cap: 'round' });
    this.words.position.set(bx + padX, by + padY);

    // the name tag: a colored plate pinned over the bubble's top edge, sliding in just after the bubble
    if (this.hasTag) {
      const tfs = Math.max(11, Math.round(fs * 0.68));
      if (this.tagText.style.fontSize !== tfs) this.tagText.style.fontSize = tfs;
      const tw = this.tagText.width + tfs * 1.1;
      const th = tfs * 1.55;
      const slide = Math.min(1, Math.max(0, (age - 0.12) / 0.22));
      const ease = 1 - (1 - slide) ** 3;
      const txx = Math.min(Math.max(bx - fs * 0.25, 2), viewW - tw - 2) - (1 - ease) * cell;
      const tyy = above ? by - th * 0.62 : by + h - th * 0.38; // on the edge away from the tail
      const tg = this.tagBox;
      tg.clear();
      tg.alpha = this.tagText.alpha = ease;
      tg.roundRect(txx + lw * 0.8, tyy + lw, tw, th, th / 2).fill({ color: INK, alpha: 0.3 });
      tg.roundRect(txx, tyy, tw, th, th / 2).fill({ color: this.tagColor }).stroke({ width: Math.max(2, lw * 0.8), color: INK });
      this.tagText.position.set(txx + tfs * 0.55, tyy + th / 2);
    }

    // pop in from the tail with a little comic wobble, hold, fade
    const still = reducedMotion?.matches;
    const k = still || age >= POP_S ? 1 : easeOutBack(age / POP_S);
    this.pivot.set(tx, tip);
    this.position.set(tx, tip);
    this.scale.set(k * (1 - 0.1 * this.dim));
    this.rotation = still ? 0 : Math.sin(age * 9) * 0.035 * Math.max(0, 1 - age / 0.6);
    this.alpha = Math.min(1, this.life / FADE_S, still ? age / POP_S + 0.2 : 1) * (1 - 0.8 * this.dim);
  }
}

function easeOutBack(u: number): number {
  const s = 1.9;
  const v = u - 1;
  return 1 + (s + 1) * v * v * v + s * v * v;
}

/** Roll call hellos: "hi!" is the house favourite, the rest are for variety. */
const GREETINGS = ['hi!', 'hola!', 'hey!', 'yo!', 'howdy!', 'hiya!', 'ahoy!', 'aloha!', 'bonjour!', 'ciao!', 'sup?', 'hallo!', "g'day!", 'heyyy!', 'oh hi!', 'helloooo!'];

/** `n` different greetings for one roll call; "hi!" turns up in most of them. */
export function pickGreetings(n: number): string[] {
  const rest = GREETINGS.slice(1);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  const out = rest.slice(0, n);
  if (n > 0 && Math.random() < 0.7) out[Math.floor(Math.random() * n)] = 'hi!';
  return out;
}

/** "Bye Ruby!" when a color is wiped out: plain "Bye" about 40% of the time, otherwise one of these (never twice in a row). */
const FAREWELLS = ['Bye-bye', 'Adiós', 'Ciao', 'Later,', 'See ya,', 'So long,', 'Toodles,', 'Ta-ta,', 'Cheerio,', 'Sayonara,', 'Au revoir,', 'Aloha,', 'Farewell,'];
let lastFarewell = '';

export function pickFarewell(name: string): string {
  let hello = 'Bye';
  if (Math.random() >= 0.4) {
    const pool = FAREWELLS.filter((f) => f !== lastFarewell);
    hello = pool[Math.floor(Math.random() * pool.length)];
  }
  lastFarewell = hello;
  return `${hello} ${name}!`;
}

/**
 * What the last Jelly of a solo level says to you, once, as it realises it's on its own (1.44).
 * Ruby is a cocky trash-talker, Cobalt a nervous bargainer, Amber a citrus-pun goofball.
 */
export const LAST_ONE_LINES: readonly (readonly string[])[] = [
  [
    'You call that aiming?',
    'Come at me!',
    "I've survived worse jars.",
    'Last one standing, baby!',
    'Miss me? You will.',
    "You'll never match me!",
    'Nice try. Not.',
    "I'm the main character.",
    'Is that all you got?',
    'Bring it, pill-pusher!',
    "I don't do \"popped\".",
    'Ruby rules this jar!',
  ],
  [
    "I'm not even supposed to be here today!",
    "Let's talk about this…",
    "I'll do your homework!",
    'Spare me? Pretty please?',
    'Should we call it a tie?',
    'What if I just… leave?',
    'I could be red! Look! …No?',
    'Five more minutes?',
    "I'll give you 100 points!",
    "We're friends, right? Right?",
    "It's not my fault I'm blue!",
    'Mercy! I bruise easily!',
  ],
  [
    "Orange you glad I'm here?",
    'Lemon think about it…',
    'Jelly good to see you!',
    'Zest in peace? Not yet!',
    'Peel free to miss!',
    "I'm sweet on you!",
    'Knock knock! …Hello?',
    "Citrus-ly? Me? Now?",
    'Squeeze me, coming through!',
    "Things are looking a-peel-ing!",
    "Don't be so sour!",
    "I'm the zest-ival finale!",
  ],
];

const lastOneDeck: string[][] = [[], [], []];
const lastOneLast = ['', '', ''];

/** Dealt per color like the other lines: all of them before any repeat, never the same twice in a row. */
export function pickLastOneLine(color: number): string {
  const d = lastOneDeck[color];
  if (!d.length) {
    d.push(...LAST_ONE_LINES[color]);
    for (let i = d.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    if (d[d.length - 1] === lastOneLast[color]) [d[0], d[d.length - 1]] = [d[d.length - 1], d[0]];
  }
  lastOneLast[color] = d.pop()!;
  return lastOneLast[color];
}
