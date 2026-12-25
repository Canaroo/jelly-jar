/**
 * Room referee: lobby, ready-up, seeded rounds, attack forwarding, round and match results.
 * No sockets here: the relay feeds it messages and gives it a `send` per connection, so it can be
 * unit-tested with fake clients and a fake clock.
 */
import {
  COUNTDOWN_MS,
  MAX_LEVEL_VERSUS,
  MAX_PLAYERS,
  toBestOf,
  OVERTIME_MS,
  PROTOCOL_VERSION,
  ROOM_CODE_LENGTH,
  ROOM_CODE_LETTERS,
  ROUND_BREAK_MS,
  normalizeCode,
  winsNeeded,
  type ClientMsg,
  type PlayerInfo,
  type RoomSettings,
  type RoomState,
  type RoomSummary,
  type ServerMsg,
} from '@jelly/protocol';

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export interface Conn {
  send(msg: ServerMsg): void;
  /** Client address, used to list "nearby" rooms (same network). */
  ip: string;
}

interface Player extends PlayerInfo {
  token: string;
  conn: Conn | null;
  /** Reported result for the current round. */
  result?: 'cleared' | 'toppedOut';
  dropTimer?: unknown;
  /** Jellies left, from the latest board snapshot: free-for-all attacks go to the leader. */
  jellies: number;
}

interface Room {
  state: RoomState;
  players: Player[];
  hostIp: string;
  timers: unknown[];
  /** The current round's Drop seed, and when its play starts (clock time): so a player who drops during the
   * countdown can be sent it again when they rejoin. */
  seed?: number;
  playAt?: number;
}

/** How long a dropped player keeps their seat before they forfeit. */
export const REJOIN_GRACE_MS = 15_000;
/**
 * A player who rejoins this soon after play starts (having dropped during the countdown, so they never got the
 * seed) is sent the round's start again and plays it; any later, a missing board is a lost round as before
 * (reloading to swap a bad board for a fresh one must not pay).
 */
export const LATE_START_MS = 3000;
const MAX_ROOMS = 500;

export class Referee {
  private rooms = new Map<string, Room>();
  private sessions = new Map<Conn, { name: string; player?: Player; room?: Room; hello: boolean }>();

  private clock: Clock;
  private random: () => number;

  constructor(clock: Clock = realClock, random: () => number = Math.random) {
    this.clock = clock;
    this.random = random;
  }

  connect(conn: Conn): void {
    this.sessions.set(conn, { name: 'Player', hello: false });
  }

  disconnect(conn: Conn): void {
    const s = this.sessions.get(conn);
    this.sessions.delete(conn);
    const p = s?.player;
    const room = s?.room;
    if (!p || !room || p.conn !== conn) return;
    p.conn = null;
    p.connected = false;
    this.broadcast(room);
    p.dropTimer = this.clock.setTimeout(() => this.removePlayer(room, p, 'forfeit'), REJOIN_GRACE_MS);
  }

  message(conn: Conn, msg: ClientMsg): void {
    const s = this.sessions.get(conn);
    if (!s || typeof msg !== 'object' || !msg) return;
    if (!s.hello && msg.t !== 'hello') return conn.send({ t: 'error', code: 'bad_request', message: 'Say hello first.' });

    switch (msg.t) {
      case 'hello': {
        if (msg.v !== PROTOCOL_VERSION) return conn.send({ t: 'error', code: 'version', message: 'Please reload: the game was updated.' });
        s.hello = true;
        s.name = cleanName(msg.name);
        if (msg.rejoin) this.rejoin(conn, s, msg.rejoin);
        return;
      }
      case 'list':
        return conn.send({ t: 'rooms', rooms: this.nearby(conn.ip) });
      case 'create': {
        if (s.room) this.leave(conn);
        if (this.rooms.size >= MAX_ROOMS) return conn.send({ t: 'error', code: 'full', message: 'The server is busy. Try again soon.' });
        const code = this.newCode();
        const room: Room = {
          state: { code, phase: 'lobby', settings: { bestOf: toBestOf(msg.bestOf), level: 0, speed: 'med', maxPlayers: MAX_PLAYERS }, players: [], round: 0 },
          players: [],
          hostIp: conn.ip,
          timers: [],
        };
        this.rooms.set(code, room);
        this.seat(conn, s, room);
        return;
      }
      case 'join': {
        const room = this.rooms.get(normalizeCode(msg.code ?? ''));
        if (!room) return conn.send({ t: 'error', code: 'not_found', message: 'No room with that code.' });
        if (s.room === room) return this.broadcast(room);
        if (room.players.length >= room.state.settings.maxPlayers) return conn.send({ t: 'error', code: 'full', message: 'That room is full.' });
        if (room.state.phase !== 'lobby') return conn.send({ t: 'error', code: 'in_progress', message: 'That match has already started.' });
        if (s.room) this.leave(conn);
        this.seat(conn, s, room);
        return;
      }
      case 'leave':
        this.leave(conn);
        return conn.send({ t: 'left' });
    }

    // a name picked before creating / joining sticks to the session
    if (msg.t === 'set' && typeof msg.name === 'string') s.name = cleanName(msg.name);
    const room = s.room;
    const p = s.player;
    if (!room || !p) return;

    switch (msg.t) {
      case 'set': {
        if (msg.name !== undefined) p.name = cleanName(msg.name);
        // a host on a game before 4.1 still sends level and speed here; anyone else's are ignored
        if (p.host) this.setRules(room, { level: msg.level, speed: msg.speed });
        if (room.state.phase === 'lobby' && typeof msg.ready === 'boolean') p.ready = msg.ready;
        this.broadcast(room);
        this.maybeStart(room);
        return;
      }
      case 'settings': {
        if (!p.host) return conn.send({ t: 'error', code: 'not_host', message: 'Only the host can change that.' });
        this.setRules(room, msg);
        return this.broadcast(room);
      }
      case 'board':
        if (room.state.phase !== 'playing' || typeof msg.b !== 'string' || msg.b.length > 256) return;
        p.jellies = msg.jellies | 0;
        for (const q of room.players) {
          if (q !== p) q.conn?.send({ t: 'opponent', id: p.id, b: msg.b, jellies: msg.jellies | 0, danger: !!msg.danger });
        }
        return;
      case 'attack': {
        if (room.state.phase !== 'playing') return;
        const n = Math.min(4, Array.isArray(msg.colors) ? msg.colors.length : 0);
        const colors = msg.colors.slice(0, n).map((c) => clamp(c | 0, 0, 2));
        const columns = (Array.isArray(msg.columns) ? msg.columns : []).slice(0, n).map((c) => clamp(c | 0, 0, 7));
        if (!n || columns.length !== n) return;
        const target = this.target(room, p);
        if (!target) return;
        target.conn?.send({ t: 'garbage', from: p.id, colors, columns });
        for (const q of room.players) if (q !== target) q.conn?.send({ t: 'hit', from: p.id, to: target.id, n });
        return;
      }
      case 'result':
        if (room.state.phase !== 'playing' || p.result) return;
        p.result = msg.outcome === 'cleared' ? 'cleared' : 'toppedOut';
        this.judge(room, p);
        return;
      case 'rematch':
        if (room.state.phase !== 'matchOver') return;
        room.state.phase = 'lobby';
        room.state.round = 0;
        delete room.state.matchWinner;
        delete room.state.roundWinner;
        delete room.state.roundReason;
        room.players.forEach((q) => {
          q.wins = 0;
          // 3.8+: asking for the rematch counts as being ready for it (one tap less); the others still say so
          q.ready = q === p;
          delete q.result;
        });
        return this.broadcast(room);
    }
  }

  /** For tests and the health endpoint. */
  get roomCount(): number {
    return this.rooms.size;
  }

  // ------------------------------------------------------------------ internals

  /** The host's rules, for everyone. In the lobby only: a match keeps the rules it started with. */
  private setRules(room: Room, want: Partial<Pick<RoomSettings, 'bestOf' | 'level' | 'speed'>>): void {
    if (room.state.phase !== 'lobby') return;
    const now = room.state.settings;
    const next = { ...now };
    if (want.bestOf !== undefined) next.bestOf = toBestOf(want.bestOf);
    if (Number.isFinite(want.level)) next.level = clamp(Math.round(want.level!), 0, MAX_LEVEL_VERSUS);
    if (want.speed === 'low' || want.speed === 'med' || want.speed === 'hi') next.speed = want.speed;
    if (next.bestOf === now.bestOf && next.level === now.level && next.speed === now.speed) return;
    room.state.settings = next;
    for (const q of room.players) {
      q.level = next.level;
      q.speed = next.speed;
      q.ready = false; // everyone re-confirms new terms
    }
  }

  private seat(conn: Conn, s: { name: string; player?: Player; room?: Room }, room: Room): void {
    const p: Player = {
      id: this.randomId(8),
      token: this.randomId(16),
      name: s.name,
      level: room.state.settings.level,
      speed: room.state.settings.speed,
      ready: false,
      wins: 0,
      host: room.players.length === 0,
      connected: true,
      out: false,
      jellies: 99,
      conn,
    };
    room.players.push(p);
    s.player = p;
    s.room = room;
    conn.send({ t: 'welcome', id: p.id, token: p.token });
    this.broadcast(room);
  }

  private rejoin(conn: Conn, s: { player?: Player; room?: Room }, r: { code: string; id: string; token: string }): void {
    const room = this.rooms.get(normalizeCode(r.code));
    const p = room?.players.find((q) => q.id === r.id && q.token === r.token);
    if (!room || !p) return conn.send({ t: 'error', code: 'not_found', message: 'That match has ended.' });
    if (p.dropTimer !== undefined) this.clock.clearTimeout(p.dropTimer);
    p.dropTimer = undefined;
    if (p.conn && p.conn !== conn) this.sessions.delete(p.conn);
    p.conn = conn;
    p.connected = true;
    s.player = p;
    s.room = room;
    conn.send({ t: 'welcome', id: p.id, token: p.token });
    // before the room state: a client that has no board for a round in play gives that round up
    this.resendCountdown(room, p);
    this.broadcast(room);
  }

  /** A rejoining player missed the countdown (or may have): send the round's start again, if it's still early. */
  private resendCountdown(room: Room, p: Player): void {
    const { phase, round } = room.state;
    if (room.seed === undefined || room.playAt === undefined || p.result) return;
    const now = this.clock.now();
    if (phase !== 'countdown' && !(phase === 'playing' && now - room.playAt < LATE_START_MS)) return;
    p.conn?.send({ t: 'countdown', round, seed: room.seed, inMs: Math.max(0, room.playAt - now) });
  }

  private leave(conn: Conn): void {
    const s = this.sessions.get(conn);
    if (!s?.room || !s.player) return;
    const { room, player } = s;
    s.room = undefined;
    s.player = undefined;
    this.removePlayer(room, player, 'forfeit');
  }

  private removePlayer(room: Room, p: Player, _why: 'forfeit'): void {
    if (p.dropTimer !== undefined) this.clock.clearTimeout(p.dropTimer);
    const i = room.players.indexOf(p);
    if (i < 0) return;
    room.players.splice(i, 1);
    if (!room.players.length) return this.closeRoom(room);
    if (p.host) room.players[0].host = true;
    const phase = room.state.phase;
    if ((phase === 'countdown' || phase === 'playing' || phase === 'roundOver') && room.players.length >= 2) {
      // free-for-all: the match goes on without them; this round may now be decided
      if (phase === 'playing') {
        const alive = room.players.filter((q) => q.result !== 'toppedOut');
        if (alive.length === 1) {
          alive[0].result = 'cleared';
          return this.judge(room, alive[0], 'forfeit');
        }
      }
      return this.broadcast(room);
    }
    if (phase === 'countdown' || phase === 'playing' || phase === 'roundOver') {
      // a mid-match exit hands the match to whoever is left
      this.clearTimers(room);
      const winner = room.players[0];
      room.state.phase = 'matchOver';
      room.state.matchWinner = winner.id;
      room.state.roundWinner = winner.id;
      room.state.roundReason = 'forfeit';
    } else {
      room.players.forEach((q) => (q.ready = false));
    }
    this.broadcast(room);
  }

  private closeRoom(room: Room): void {
    this.clearTimers(room);
    this.rooms.delete(room.state.code);
  }

  private clearTimers(room: Room): void {
    room.timers.forEach((t) => this.clock.clearTimeout(t));
    room.timers = [];
  }

  private later(room: Room, ms: number, fn: () => void): void {
    room.timers.push(this.clock.setTimeout(fn, ms));
  }

  private maybeStart(room: Room): void {
    const ps = room.players;
    if (room.state.phase !== 'lobby' || ps.length < 2 || !ps.every((p) => p.ready && p.connected)) return;
    this.startRound(room);
  }

  private startRound(room: Room): void {
    this.clearTimers(room);
    room.state.round += 1;
    room.state.phase = 'countdown';
    delete room.state.roundWinner;
    delete room.state.roundReason;
    room.players.forEach((p) => {
      delete p.result;
      p.jellies = 99;
    });
    const seed = Math.floor(this.random() * 2 ** 32) >>> 0;
    room.seed = seed;
    room.playAt = this.clock.now() + COUNTDOWN_MS;
    this.broadcast(room);
    for (const p of room.players) p.conn?.send({ t: 'countdown', round: room.state.round, seed, inMs: COUNTDOWN_MS });
    this.later(room, COUNTDOWN_MS, () => {
      room.state.phase = 'playing';
      this.broadcast(room);
      this.later(room, OVERTIME_MS, () => {
        if (room.state.phase === 'playing') for (const p of room.players) p.conn?.send({ t: 'overtime' });
      });
    });
  }

  /** First to clear their Jellies wins the round; topping out hands it to the other player. */
  private judge(room: Room, reporter: Player, why?: 'forfeit'): void {
    let winner: Player | undefined;
    if (reporter.result === 'cleared') winner = reporter;
    else {
      const alive = room.players.filter((p) => p.result !== 'toppedOut');
      if (alive.length === 1) winner = alive[0];
      else if (alive.length === 0) winner = undefined; // can't happen in a duel; both topped out = draw
      else return this.broadcast(room); // free-for-all: they're out, the rest play on
    }
    this.clearTimers(room);
    room.state.roundReason = why ?? (reporter.result === 'cleared' ? 'cleared' : 'toppedOut');
    if (winner) {
      winner.wins += 1;
      room.state.roundWinner = winner.id;
    }
    if (winner && winner.wins >= winsNeeded(room.state.settings.bestOf)) {
      room.state.phase = 'matchOver';
      room.state.matchWinner = winner.id;
      room.players.forEach((p) => (p.ready = false));
      this.broadcast(room);
      return;
    }
    room.state.phase = 'roundOver';
    this.broadcast(room);
    this.later(room, ROUND_BREAK_MS, () => this.startRound(room));
  }

  private broadcast(room: Room): void {
    room.state.players = room.players.map(({ id, name, level, speed, ready, wins, host, connected, result }) => ({
      id,
      name,
      level,
      speed,
      ready,
      wins,
      host,
      connected,
      out: result === 'toppedOut',
    }));
    const msg: ServerMsg = { t: 'room', room: structuredClone(room.state) };
    for (const p of room.players) p.conn?.send(msg);
  }

/** Free-for-all: attacks go to whoever is closest to winning (fewest Jellies left); ties are random. */
  private target(room: Room, from: Player): Player | undefined {
    const alive = room.players.filter((q) => q !== from && q.result !== 'toppedOut');
    if (!alive.length) return undefined;
    const least = Math.min(...alive.map((q) => q.jellies));
    const lead = alive.filter((q) => q.jellies === least);
    return lead[Math.floor(this.random() * lead.length)];
  }

  private nearby(ip: string): RoomSummary[] {
    const out: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.state.phase !== 'lobby' || room.players.length >= room.state.settings.maxPlayers) continue;
      if (!sameNetwork(ip, room.hostIp)) continue;
      out.push({ code: room.state.code, host: room.players.find((p) => p.host)?.name ?? '?', players: room.players.length, maxPlayers: room.state.settings.maxPlayers });
    }
    return out.slice(0, 12);
  }

  private newCode(): string {
    for (;;) {
      let c = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) c += ROOM_CODE_LETTERS[Math.floor(this.random() * ROOM_CODE_LETTERS.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  private randomId(n: number): string {
    const a = 'abcdefghijkmnpqrstuvwxyz23456789';
    let s = '';
    for (let i = 0; i < n; i++) s += a[Math.floor(this.random() * a.length)];
    return s;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function cleanName(raw: unknown): string {
  const s = String(raw ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 14);
  return s || 'Player';
}

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|::1$|fc|fd|fe80)/i;

/** Same public address, or both on a private network (the relay is running on the LAN). */
export function sameNetwork(a: string, b: string): boolean {
  const norm = (ip: string) => ip.replace(/^::ffff:/, '');
  const x = norm(a);
  const y = norm(b);
  return x === y || (PRIVATE.test(x) && PRIVATE.test(y));
}
