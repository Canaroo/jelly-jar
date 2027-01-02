/** 0 = Red (Ruby Berry), 1 = Blue (Cobalt Splash), 2 = Yellow (Amber Citrus) */
export type Color = 0 | 1 | 2;
export const COLORS: readonly Color[] = [0, 1, 2];

/** Direction from this half toward its linked partner. */
export type Link = 'L' | 'R' | 'U' | 'D' | null;

export interface Cell {
  kind: 'jelly' | 'half';
  color: Color;
  link: Link;
  garbage?: boolean;
  /** A Toon Blob (kind 'half', always loose): colorless, never part of a match; color is meaningless. */
  toon?: ToonKind;
  /** Cosmetic only: this half came as a Duet gift (4.3+), so it wears a ribbon. */
  gift?: boolean;
  /** The Candy Kitchen: part of this candy (its id, the same in every cell it covers), of this size (1–3). Never part of a match. */
  candy?: number;
  size?: 1 | 2 | 3;
  /** …and tied up in this licorice rope (Licorice Lane, 4.7+): it can't merge until a match beside it pops. */
  tied?: number;
  /** Cosmetic only (December, solo): this Jelly wears a Santa hat. Travels with the Jelly and is saved with it. */
  hat?: boolean;
}

/**
 * Boom-Boom (diamond blast, 2 steps out), Zap-Zany (its row and column), Ka-Poof (up to 6 Jellies of the trigger color),
 * Squish-O (unlinks every Drop pair so loose pieces fall into the gaps), Dizzy-Tick (Sugar Rush boost and 3 hovering
 * Drops), Copy-Cat (repaints its 3×3 in the trigger color and pops the joined cluster).
 */
export type ToonKind = 'boom' | 'zap' | 'slick' | 'squish' | 'tick' | 'copy';

export type Rot = 0 | 1 | 2 | 3;

/** Active Drop. (x, y) is the bottom-left pivot. */
export interface ActiveDrop {
  x: number;
  y: number;
  rot: Rot;
  a: Color;
  b: Color;
}

export interface Pos {
  x: number;
  y: number;
}

export type SpeedSetting = 'low' | 'med' | 'hi';

/** 'up'/'down' only work while a Dizzy-Tick Drop is frozen (free grip); otherwise they're ignored. */
export type Cmd = 'left' | 'right' | 'cw' | 'ccw' | 'hard' | 'rush' | 'up' | 'down';

export interface FrameInput {
  cmds: Cmd[];
  soft: boolean;
  /**
   * Hold to guide (3.16+): the row the Drop's bottom should go to (a held finger, just above it). Above that row the
   * Drop falls fast; on reaching it, it waits once (see GUIDE_WAIT_FRAMES). Null/absent: no guide.
   */
  guide?: number | null;
}

/** A Duet gift (4.3+): the chain made on Drop `drop` of one jar sends a loose half of its color to column `x` of the next. */
export interface Gift {
  drop: number;
  color: Color;
  x: number;
}

export interface Attack {
  colors: Color[];
  columns: number[];
}
