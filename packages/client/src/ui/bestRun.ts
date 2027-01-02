import { H, W, type Board, type Color, type GameEvent, type JourneyStage, type Pos } from '@jelly/core';

/**
 * Show my best run (4.7+): on the Candy Kitchen's Medium and Fast stages, the run behind your best result is kept, and
 * a faint outline can show where it put each Drop. Off until the player turns it on, from the result card. A stage's
 * jar and Drops never change, so the nth Drop of any run is the same Drop.
 *
 * A Drop is 4 digits: its left (or lower) cell's column, 1 if it stood upright, and its two colors from that cell on;
 * a "*" before it means the jar was shaken while it was in play.
 */
export interface BestRun {
  /** The jar it was played on: a stage given a new jar drops its old run. */
  seed: number;
  score: number;
  stars: number;
  drops: string[];
}

const KEY = 'jellyjar.bestruns';
const ON_KEY = 'jellyjar.bestrun.on';
/** The stages it's for. */
export const hasBestRun = (st: JourneyStage): boolean => !!st.kitchen && st.speed !== 'low';

/** Where storage is blocked or full (a sandboxed page), what would have been saved lasts until the game is closed. */
const kept = new Map<string, string>();
function read(key: string): string | null {
  try {
    return kept.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, v: string): void {
  try {
    localStorage.setItem(key, v);
    kept.delete(key);
  } catch {
    kept.set(key, v);
  }
}

type Saved = Record<string, [seed: number, score: number, stars: number, drops: string]>;
function all(): Saved {
  try {
    const v = JSON.parse(read(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

export function loadBestRun(st: JourneyStage): BestRun | null {
  const r = all()[st.id];
  if (!Array.isArray(r) || r[0] !== st.seed || typeof r[3] !== 'string') return null;
  return { seed: r[0], score: r[1], stars: r[2], drops: r[3].match(/\*?\d{4}/g) ?? [] };
}

/** Keep a cleared run if it beats the one kept: more stars, or as many and a better score. */
export function keepBestRun(st: JourneyStage, run: BestRun): void {
  const old = loadBestRun(st);
  if (!run.drops.length || (old && (old.stars > run.stars || (old.stars === run.stars && old.score >= run.score)))) return;
  write(KEY, JSON.stringify({ ...all(), [st.id]: [run.seed, run.score, run.stars, run.drops.join('')] }));
}

export const bestRunOn = (): boolean => read(ON_KEY) === '1';
export const setBestRunOn = (on: boolean): void => write(ON_KEY, on ? '1' : '0');

/** Writes down a run as it's played. */
export class Tape {
  readonly drops: string[] = [];
  private shaken = false;

  note(events: readonly GameEvent[], board: Board): void {
    for (const e of events) {
      if (e.type === 'rattle') this.shaken = true;
      if (e.type !== 'lock' || e.cells.length !== 2) continue;
      const [p, q] = [...e.cells].sort((a, b) => a.x - b.x || a.y - b.y);
      const color = (c: Pos) => board.get(c.x, c.y)?.color ?? 0;
      this.drops.push(`${this.shaken ? '*' : ''}${p.x}${p.x === q.x ? 1 : 0}${color(p)}${color(q)}`);
      this.shaken = false;
    }
  }

  /** Where the best run put the Drop now in play, on the jar as it is now. */
  next(best: BestRun, board: Board): BestSpot | null {
    const d = best.drops[this.drops.length];
    if (!d) return null;
    const [x, up, a, b] = [...d.replace('*', '')].map(Number);
    const at = (y: number): Pos[] => [{ x, y }, up ? { x, y: y + 1 } : { x: x + 1, y }];
    let y = H - 2;
    while (y > 0 && at(y - 1).every((p) => p.x < W && board.isFree(p.x, p.y))) y--;
    const cells = at(y);
    if (!cells.every((p) => p.x < W && board.isFree(p.x, p.y))) return null;
    return {
      cells: cells.map((p, i) => ({ ...p, color: [a, b][i] as Color })),
      same: this.drops.every((v, i) => v === best.drops[i]) && (!this.shaken || d[0] === '*'),
      shake: d[0] === '*' && !this.shaken,
    };
  }
}

export interface BestSpot {
  cells: { x: number; y: number; color: Color }[];
  /** This run has been the same as the best one so far. */
  same: boolean;
  /** The best run shook the jar before setting this Drop. */
  shake: boolean;
}
