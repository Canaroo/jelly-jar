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
}

/** Boom-Boom (diamond blast, 2 steps out), Zap-Zany (its row and column), Slick-O (up to 6 Jellies of the trigger color). */
export type ToonKind = 'boom' | 'zap' | 'slick';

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

export type Cmd = 'left' | 'right' | 'cw' | 'ccw' | 'hard' | 'rush';

export interface FrameInput {
  cmds: Cmd[];
  soft: boolean;
}

export interface Attack {
  colors: Color[];
  columns: number[];
}
