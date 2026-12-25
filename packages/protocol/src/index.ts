/**
 * Wire protocol shared by the client and the relay server.
 *
 * Design rule: the server is a referee and a relay, not a simulator. Each phone runs its own
 * deterministic board; the server only hands out seeds, forwards attacks and board snapshots,
 * and decides who won a round from the results the players report. So new cell kinds or special
 * Jellies only need new codes in CELL_CODES (and client rendering): the server passes boards through
 * untouched.
 */

export const PROTOCOL_VERSION = 2;

export type Speed = 'low' | 'med' | 'hi';
export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'roundOver' | 'matchOver';

export const ROOM_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O: they read as 1 and 0
export const ROOM_CODE_LENGTH = 4;
export const MAX_LEVEL_VERSUS = 20;
/** 2-player duel up to a 4-player free-for-all. */
export const MAX_PLAYERS = 4;
export const COUNTDOWN_MS = 3000;
export const OVERTIME_MS = 180_000;
/** From a round's end to the next countdown: how it ended, then the standings (7 s since 4.1; 2.5 s in 3.8–4.0). */
export const ROUND_BREAK_MS = 7000;

export interface PlayerInfo {
  id: string;
  name: string;
  /** 0-based Jelly Level and speed. Since 4.1 always the room's (RoomSettings); kept here for older clients. */
  level: number;
  speed: Speed;
  ready: boolean;
  wins: number;
  host: boolean;
  connected: boolean;
  /** Overflowed this round (free-for-all: watching until the round ends). */
  out: boolean;
}

/** Match length the host picks: best of 3, 5 or (since 1.19) 7 rounds. */
export type BestOf = 3 | 5 | 7;
export const BEST_OF: readonly BestOf[] = [3, 5, 7];
/** Anything else (an old client, a bad value) falls back to best of 3. */
export const toBestOf = (n: unknown): BestOf => (BEST_OF.includes(n as BestOf) ? (n as BestOf) : 3);

/** The match's rules, the same for everyone. Only the host sets them, and only in the lobby (level and speed since 4.1). */
export interface RoomSettings {
  bestOf: BestOf;
  /** 0-based Jelly Level every player starts each round on. */
  level: number;
  speed: Speed;
  maxPlayers: number;
}

export interface RoomState {
  code: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: PlayerInfo[];
  round: number;
  /** Set during roundOver / matchOver. */
  roundWinner?: string;
  roundReason?: 'cleared' | 'toppedOut' | 'forfeit';
  matchWinner?: string;
}

export interface RoomSummary {
  code: string;
  host: string;
  players: number;
  maxPlayers: number;
}

export interface AttackMsg {
  colors: number[];
  columns: number[];
}

// ---------------------------------------------------------------- client → server

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; rejoin?: { code: string; id: string; token: string } }
  | { t: 'create'; bestOf?: BestOf }
  | { t: 'join'; code: string }
  | { t: 'list' }
  /** level and speed: only from the host, as games before 4.1 send them (now 'settings'). */
  | { t: 'set'; name?: string; level?: number; speed?: Speed; ready?: boolean }
  | { t: 'settings'; bestOf?: BestOf; level?: number; speed?: Speed }
  | { t: 'board'; b: string; jellies: number; danger: boolean }
  | { t: 'attack'; colors: number[]; columns: number[] }
  | { t: 'result'; outcome: 'cleared' | 'toppedOut' }
  | { t: 'rematch' }
  | { t: 'leave' };

// ---------------------------------------------------------------- server → client

export type ErrorCode = 'version' | 'not_found' | 'full' | 'in_progress' | 'bad_request' | 'not_host';

export type ServerMsg =
  | { t: 'welcome'; id: string; token: string }
  | { t: 'room'; room: RoomState }
  | { t: 'rooms'; rooms: RoomSummary[] }
  | { t: 'left' }
  | { t: 'error'; code: ErrorCode; message: string }
  /** Round starts `inMs` from now. Everyone plays the same seed (same Drop sequence). */
  | { t: 'countdown'; round: number; seed: number; inMs: number }
  | { t: 'opponent'; id: string; b: string; jellies: number; danger: boolean }
  | { t: 'garbage'; from: string; colors: number[]; columns: number[] }
  /** Someone else got hit (free-for-all): for the mini-jar flash. `n` = segments. */
  | { t: 'hit'; from: string; to: string; n: number }
  | { t: 'overtime' };

// ---------------------------------------------------------------- board snapshots

/**
 * One character per visible cell, row by row from the top (row 15) down, left to right.
 * Lower case = Drop half, upper case = Jelly, '.' = empty, '*' = the falling Drop.
 * Add new kinds (special Jellies, power-ups) by adding codes here.
 */
export const CELL_CODES = {
  empty: '.',
  half: ['r', 'b', 'y'],
  jelly: ['R', 'B', 'Y'],
  garbage: ['p', 'c', 'a'],
} as const;

export const BOARD_W = 8;
export const BOARD_VISIBLE_H = 16;

export interface SnapshotCell {
  kind: 'half' | 'jelly' | 'garbage';
  color: number;
}

export function encodeBoard(get: (x: number, y: number) => SnapshotCell | null): string {
  let s = '';
  for (let y = BOARD_VISIBLE_H - 1; y >= 0; y--) {
    for (let x = 0; x < BOARD_W; x++) {
      const c = get(x, y);
      s += c ? CELL_CODES[c.kind][c.color] ?? '?' : CELL_CODES.empty;
    }
  }
  return s;
}

/** Inverse of encodeBoard: returns (x, y, cell) for every non-empty cell. Unknown codes come back as kind 'unknown'. */
export function decodeBoard(s: string): { x: number; y: number; kind: SnapshotCell['kind'] | 'unknown'; color: number }[] {
  const out: { x: number; y: number; kind: SnapshotCell['kind'] | 'unknown'; color: number }[] = [];
  for (let i = 0; i < Math.min(s.length, BOARD_W * BOARD_VISIBLE_H); i++) {
    const ch = s[i];
    if (ch === CELL_CODES.empty) continue;
    const x = i % BOARD_W;
    const y = BOARD_VISIBLE_H - 1 - Math.floor(i / BOARD_W);
    let hit = false;
    for (const kind of ['half', 'jelly', 'garbage'] as const) {
      const color = (CELL_CODES[kind] as readonly string[]).indexOf(ch);
      if (color >= 0) {
        out.push({ x, y, kind, color });
        hit = true;
        break;
      }
    }
    if (!hit) out.push({ x, y, kind: 'unknown', color: -1 });
  }
  return out;
}

export function winsNeeded(bestOf: number): number {
  return Math.floor(bestOf / 2) + 1;
}

export function normalizeCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}
