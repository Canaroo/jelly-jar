import { H, W } from './constants';
import { Game } from './game';
import { candies } from './kitchen';
import type { FrameInput, Rot } from './types';

/**
 * A simple placement bot, for simulations (Journey star targets, scoring checks), not for players.
 * For each new Drop it tries every column and turn on a copy of the game, plays the Drop out until the next
 * one appears, and keeps the placement that scores best by a plain heuristic: Jellies popped, points, a low
 * and tidy stack, and same colors kept together. Deterministic: the same game always gets the same moves.
 */

export interface BotPlan {
  x: number;
  rot: Rot;
}

export interface BotOptions {
  /** Frames to wait before moving each Drop, like a person deciding (0 = instant, a bot's pace). */
  think?: number;
  /** Use a Sugar Rush as soon as it's ready (true), or only once the stack gets high (false, default). */
  rushEarly?: boolean;
}

const MAX_FRAMES = 4000;

/** One frame of input that moves the active Drop toward the plan, then drops it. */
export function inputFor(game: Game, plan: BotPlan, tries: { n: number }): FrameInput {
  const a = game.active;
  if (!a) return { cmds: [], soft: false };
  if (++tries.n > 24) return { cmds: ['hard'], soft: true }; // blocked by the stack: drop where it is
  if (a.rot !== plan.rot) return { cmds: ['cw'], soft: true };
  if (a.x < plan.x) return { cmds: ['right'], soft: true };
  if (a.x > plan.x) return { cmds: ['left'], soft: true };
  return { cmds: ['hard'], soft: true };
}

/** Run frames until the next Drop is in play (or the game ends). Returns false if it never got there. */
export function runToNextDrop(game: Game, plan: BotPlan | null, rush = false, think = 0): boolean {
  const tries = { n: 0 };
  let first = true;
  for (let f = 0; f < MAX_FRAMES; f++) {
    if (game.phase === 'won' || game.phase === 'lost') return true;
    const inp = plan && game.phase === 'falling' && game.active && f >= think ? inputFor(game, plan, tries) : { cmds: [], soft: f >= think };
    if (first && rush) inp.cmds = ['rush', ...inp.cmds];
    first = false;
    const ev = game.step(inp);
    if (ev.some((e) => e.type === 'spawn')) return true;
  }
  return false;
}

function heights(game: Game): number[] {
  const h: number[] = [];
  for (let x = 0; x < W; x++) {
    let y = H - 1;
    while (y >= 0 && !game.board.get(x, y)) y--;
    h.push(y + 1);
  }
  return h;
}

/** Score a straight run of cells for being on its way to a match: longer is better, more so with Jellies in it. */
function runValue(len: number, jellies: number, need: number): number {
  if (len < 2) return 0;
  const near = Math.min(len, need - 1);
  return near * near * (jellies ? 60 + 40 * jellies : 12);
}

/** Kitchen experiments: `plan` false plays the Candy Kitchen blind, just making matches as in the main game. */
export const botStyle = { plan: true };

/** The Candy Kitchen: how far the candy in the jar is toward the orders, and whether like candies are near each other. */
function kitchenValue(g: Game): number {
  let v = 0;
  const all = candies(g.board);
  const open: number[][] = [0, 1, 2].map(() => []);
  for (const o of g.orders) {
    v += o.done * 60000 * 2 ** (o.size - 1);
    for (let i = o.done; i < o.need; i++) for (const c of o.color === null ? [0, 1, 2] : [o.color]) open[c].push(o.size);
  }
  for (const c of all) {
    const useful = open.some((o) => o.some((s) => s > c.size));
    v += useful ? 9000 * 2.4 ** (c.size - 1) : -2500 * c.size;
  }
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      if (a.size !== b.size) continue;
      const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x, b.x) - a.size);
      const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y, b.y) - a.size);
      v -= (dx * 900 + dy * 1100) * a.size;
    }
  return v;
}

/** How good a board is, after a placement. Higher is better. */
function evaluate(before: { score: number; jellies: number }, g: Game): number {
  if (g.phase === 'lost') return -1e12;
  if (g.phase === 'won') return 1e12 + g.score;
  const hs = heights(g);
  const need = g.rushing ? 3 : 4;
  let v = (before.jellies - g.jellies) * (g.kitchen ? 300 : 5000) + (g.score - before.score) * (g.kitchen && !botStyle.plan ? 0 : 0.5);
  // the spawn columns matter most: a tall stack there loses the game
  v -= Math.max(hs[3], hs[4]) ** 3 * 3 + hs.reduce((s, h) => s + h * h, 0) * 2;
  // runs in the making (vertical and horizontal), and Jellies buried under other colors
  for (let x = 0; x < W; x++) {
    let len = 0;
    let jel = 0;
    let col = -1;
    for (let y = 0; y <= H; y++) {
      const c = y < H ? g.board.get(x, y) : null;
      if (c && !c.toon && (c.size ?? 1) === 1 && c.color === col) {
        len++;
        if (c.kind === 'jelly') jel++;
      } else {
        v += runValue(len, jel, need);
        len = c && !c.toon && (c.size ?? 1) === 1 ? 1 : 0;
        jel = c?.kind === 'jelly' ? 1 : 0;
        col = c && !c.toon && (c.size ?? 1) === 1 ? c.color : -1;
      }
    }
  }
  for (let y = 0; y < H; y++) {
    let len = 0;
    let jel = 0;
    let col = -1;
    for (let x = 0; x <= W; x++) {
      const c = x < W ? g.board.get(x, y) : null;
      if (c && !c.toon && (c.size ?? 1) === 1 && c.color === col) {
        len++;
        if (c.kind === 'jelly') jel++;
      } else {
        v += runValue(len, jel, need) * 0.7;
        len = c && !c.toon && (c.size ?? 1) === 1 ? 1 : 0;
        jel = c?.kind === 'jelly' ? 1 : 0;
        col = c && !c.toon && (c.size ?? 1) === 1 ? c.color : -1;
      }
    }
  }
  if (g.kitchen && botStyle.plan) v += kitchenValue(g);
  return v;
}

function plans(): BotPlan[] {
  const out: BotPlan[] = [];
  for (const rot of [0, 1, 2, 3] as Rot[]) for (let x = 0; x < W; x++) if (!((rot === 0 || rot === 2) && x === W - 1)) out.push({ x, rot });
  return out;
}
const PLANS = plans();
/** How many of the best first placements get a second look, with the next Drop placed too. */
const WIDTH = 6;

/** The best placement for the Drop in play now (the game is not changed). Looks one Drop ahead. */
export function choosePlan(game: Game, think = 0): BotPlan {
  const snap = game.snapshot();
  const before = { score: game.score, jellies: game.jellies };
  const first = PLANS.map((plan) => {
    const g = Game.restore(snap)!;
    runToNextDrop(g, plan, false, think);
    return { plan, g, v: evaluate(before, g) };
  }).sort((a, b) => b.v - a.v);
  let best = first[0];
  let bestV = -Infinity;
  for (const f of first.slice(0, WIDTH)) {
    let v = f.v;
    if (f.g.phase === 'falling' && f.g.active) {
      const snap2 = f.g.snapshot();
      let v2 = -Infinity;
      for (const plan of PLANS) {
        const g2 = Game.restore(snap2)!;
        runToNextDrop(g2, plan, false, think);
        v2 = Math.max(v2, evaluate(before, g2));
      }
      v = Math.max(v, v2);
    }
    if (v > bestV) {
      bestV = v;
      best = f;
    }
  }
  return best.plan;
}

export interface BotResult {
  won: boolean;
  score: number;
  drops: number;
  frames: number;
}

/** Play a whole level with the bot. */
export function playLevel(game: Game, opts: BotOptions = {}, maxDrops = 400): BotResult {
  let drops = 0;
  // let the first Drop come in
  for (let f = 0; f < MAX_FRAMES && !game.active && game.phase !== 'won' && game.phase !== 'lost'; f++) game.step({ cmds: [], soft: true });
  while (game.phase !== 'won' && game.phase !== 'lost' && drops < maxDrops) {
    const plan = choosePlan(game);
    const hs = heights(game);
    const rush = game.rushReady && (opts.rushEarly || Math.max(...hs) >= H - 8);
    // the kitchen bot tips the jar when it's ready and the stack is getting high
    const tip = game.tipReady && Math.max(...hs) >= H - 8;
    if (!runToNextDrop(game, tip ? null : plan, rush || tip, opts.think ?? 0)) break;
    if (tip) continue;
    drops++;
  }
  return { won: game.phase === 'won', score: game.score, drops, frames: game.frame };
}
