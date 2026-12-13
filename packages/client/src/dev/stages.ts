import { Board, type ActiveDrop, type Color, type Game, type GameOptions, type ToonKind } from '@jelly/core';

/** Hand-built boards for tuning effects without having to play into the situation. */
export interface Stage {
  label: string;
  board: () => Board;
  active: ActiveDrop;
  /** Hard-drop automatically shortly after staging. */
  autoDrop: boolean;
  /** Toon Blob test: staged on Level 5 with this blob in play. */
  toon?: ToonKind;
  /** Extra game options (Sugar Rush, Shake, …). */
  opts?: Partial<GameOptions>;
  /** Poke the game once it's staged (start a Rush, preset counters, …). */
  setup?: (g: Game) => void;
}

/** Blob in the corner, one Red beside it: the Drop's Red lines up behind it, and with the blob that makes 3. */
function toonStage(kind: ToonKind, label: string, extra?: (b: Board) => void): Stage {
  return {
    label,
    toon: kind,
    board: () => {
      const b = new Board();
      b.set(0, 0, { kind: 'half', color: 0, link: null, toon: kind });
      jelly(b, 1, 0, R);
      jelly(b, 0, 1, B);
      jelly(b, 1, 1, Y);
      half(b, 1, 2, B);
      [5, 6, 7].forEach((x, i) => jelly(b, x, 0, ([B, Y, B] as Color[])[i]));
      [[6, 5], [4, 6], [7, 7], [0, 4]].forEach(([x, y]) => jelly(b, x, y, R));
      extra?.(b);
      keepAlive(b);
      return b;
    },
    active: { x: 2, y: 8, rot: 0, a: R, b: Y },
    autoDrop: true,
  };
}

const R = 0 as Color;
const B = 1 as Color;
const Y = 2 as Color;

function jelly(b: Board, x: number, y: number, color: Color): void {
  b.set(x, y, { kind: 'jelly', color, link: null });
}

function half(b: Board, x: number, y: number, color: Color): void {
  b.set(x, y, { kind: 'half', color, link: null });
}

/** A couple of Jellies up high so staging never wins the round by accident. */
function keepAlive(b: Board): void {
  jelly(b, 6, 9, Y);
  jelly(b, 7, 9, B);
}

export const STAGES: Record<string, Stage> = {
  // a Rush with 14 pops banked and 2 s left: watch the Sugar Crash pay out, and earn the Shake
  crash: {
    label: 'Sugar Crash',
    board: () => {
      const b = new Board();
      [5, 6, 7].forEach((x, i) => jelly(b, x, 0, ([B, Y, B] as Color[])[i]));
      keepAlive(b);
      return b;
    },
    active: { x: 0, y: 12, rot: 1, a: Y, b: R },
    autoDrop: false,
    opts: { rush: true, shake: true },
    setup: (g) => {
      g.rushFrames = 120;
      g.rushPops = 14;
    },
  },
  // the jar is full to just under the spawn, with a Shake held: this Drop fills it, the next can't come, and the Shake saves the run
  shake: {
    label: 'Sugar Shake',
    board: () => {
      const b = new Board();
      for (let y = 0; y <= 14; y++) for (const x of [2, 3, 4, 5]) half(b, x, y, ((x + y) % 3) as Color);
      jelly(b, 0, 0, R);
      jelly(b, 7, 0, B);
      return b;
    },
    active: { x: 3, y: 15, rot: 0, a: R, b: B },
    autoDrop: true,
    opts: { rush: true, shake: true, shakeHeld: true },
  },
  toonBoom: toonStage('boom', 'Boom-Boom'),
  toonZap: toonStage('zap', 'Zap-Zany'),
  toonSlick: toonStage('slick', 'Ka-Poof'),
  // a pill hangs over a hole on one supported half: the slam breaks it and the loose half drops in
  toonSquish: toonStage('squish', 'Squish-O', (b) => {
    jelly(b, 5, 1, Y);
    half(b, 5, 2, B);
    half(b, 6, 2, Y);
    b.linkH(5, 2);
  }),
  toonTick: toonStage('tick', 'Dizzy-Tick'),
  // its neighbours (a Blue, a Yellow, a Blue half) all turn Red and go with it
  toonCopy: toonStage('copy', 'Copy-Cat'),
  // a 2-chain on Level 5 earns Zap-Zany, who parachutes in
  toonEarn: {
    label: 'Earn a Toon',
    toon: 'zap',
    board: () => {
      const b = new Board();
      [0, 1, 2].forEach((y) => jelly(b, 0, y, R));
      [1, 2, 3].forEach((x) => jelly(b, x, 0, Y));
      keepAlive(b);
      return b;
    },
    active: { x: 0, y: 12, rot: 1, a: Y, b: R },
    autoDrop: true,
  },

  // the last Jelly on the board, two Red halves beside it: the Drop's Red makes 4 and it takes its final bow
  finale: {
    label: 'Final bow',
    board: () => {
      const b = new Board();
      half(b, 0, 0, R);
      half(b, 1, 0, R);
      jelly(b, 2, 0, R);
      return b;
    },
    active: { x: 3, y: 12, rot: 0, a: R, b: Y },
    autoDrop: true,
    opts: { par: 30 }, // the efficiency bonus too: well under par, and a clean jar
  },

  // one Jelly pops on its own, the rest stay: to watch a single ghost leave
  onePop: {
    label: 'One ghost',
    board: () => {
      const b = new Board();
      half(b, 0, 0, R);
      half(b, 1, 0, R);
      jelly(b, 2, 0, R);
      jelly(b, 6, 0, B);
      keepAlive(b);
      return b;
    },
    active: { x: 3, y: 12, rot: 0, a: R, b: Y },
    autoDrop: true,
  },

  chain2: {
    label: '2-chain',
    board: () => {
      const b = new Board();
      [0, 1, 2].forEach((y) => jelly(b, 0, y, R));
      [1, 2, 3].forEach((x) => jelly(b, x, 0, Y));
      keepAlive(b);
      return b;
    },
    active: { x: 0, y: 12, rot: 1, a: Y, b: R },
    autoDrop: true,
  },

  // R column → Y row → loose B drops into a B row → loose R×3 drop into an R row
  chain4: {
    label: '4-chain',
    board: () => {
      const b = new Board();
      [0, 1, 2].forEach((y) => jelly(b, 0, y, R));
      [1, 2, 3].forEach((x) => jelly(b, x, 0, Y));
      [4, 5, 6].forEach((x) => jelly(b, x, 0, B));
      jelly(b, 7, 0, R);
      half(b, 3, 1, B);
      [4, 5, 6].forEach((x) => half(b, x, 1, R));
      keepAlive(b);
      return b;
    },
    active: { x: 0, y: 12, rot: 1, a: Y, b: R },
    autoDrop: true,
  },

  double: {
    label: 'L double',
    board: () => {
      const b = new Board();
      [0, 1, 2].forEach((y) => jelly(b, 0, y, R));
      [2, 3].forEach((x) => jelly(b, x, 3, R));
      keepAlive(b);
      return b;
    },
    active: { x: 0, y: 12, rot: 0, a: R, b: R },
    autoDrop: true,
  },

  danger: {
    label: 'Danger',
    board: () => {
      const b = new Board();
      for (let y = 0; y <= 13; y++) half(b, 7, y, (y % 3) as Color);
      for (let y = 0; y <= 11; y++) half(b, 0, y, ((y + 1) % 3) as Color);
      jelly(b, 2, 0, R);
      jelly(b, 3, 1, B);
      jelly(b, 5, 0, Y);
      jelly(b, 4, 2, R);
      return b;
    },
    active: { x: 3, y: 15, rot: 0, a: R, b: B },
    autoDrop: false,
  },

  lastJelly: {
    label: 'Last of color',
    board: () => {
      const b = new Board();
      [1, 2, 3].forEach((x) => jelly(b, x, 0, R));
      jelly(b, 6, 0, B);
      jelly(b, 6, 4, Y);
      return b;
    },
    active: { x: 0, y: 12, rot: 1, a: R, b: R },
    autoDrop: false,
  },

  // one Jelly left (a random color), nothing about to hit it: to hear what it has to say
  lastOne: {
    label: 'Last one',
    board: () => {
      const b = new Board();
      jelly(b, 5, 0, Math.floor(Math.random() * 3) as Color);
      half(b, 0, 0, Y);
      return b;
    },
    active: { x: 1, y: 12, rot: 0, a: R, b: B },
    autoDrop: false,
  },

  santa: {
    label: 'Santa hats',
    board: () => {
      const b = new Board();
      [0, 2, 4, 6].forEach((x, i) => jelly(b, x, 0, ([R, B, Y, R] as Color[])[i]));
      [1, 3, 5, 7].forEach((x, i) => jelly(b, x, 1, ([Y, R, B, Y] as Color[])[i]));
      b.get(2, 0)!.hat = true; // covered by the half above: squashed flat
      half(b, 2, 1, Y);
      b.get(5, 1)!.hat = true; // open sky: full slouch, until the Drop lands on it
      keepAlive(b);
      return b;
    },
    active: { x: 5, y: 8, rot: 0, a: R, b: Y },
    autoDrop: true,
  },
  worried: {
    label: 'Worried',
    board: () => {
      const b = new Board();
      [0, 2, 4, 6].forEach((x, i) => jelly(b, x, 0, ([R, B, Y, R] as Color[])[i]));
      [1, 3, 5, 7].forEach((x, i) => jelly(b, x, 1, ([Y, R, B, Y] as Color[])[i]));
      keepAlive(b);
      return b;
    },
    active: { x: 2, y: 8, rot: 0, a: B, b: Y },
    autoDrop: false,
  },
};
