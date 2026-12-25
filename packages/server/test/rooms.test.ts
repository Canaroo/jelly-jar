import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import {
  COUNTDOWN_MS,
  OVERTIME_MS,
  PROTOCOL_VERSION,
  ROUND_BREAK_MS,
  decodeBoard,
  encodeBoard,
  type ClientMsg,
  type RoomState,
  type ServerMsg,
} from '@jelly/protocol';
import { LATE_START_MS, REJOIN_GRACE_MS, Referee, attachRelay, sameNetwork, type Clock, type Conn } from '../src/index.ts';

/** Manual clock: timers fire only when the test advances time. */
class FakeClock implements Clock {
  t = 0;
  private timers: { at: number; fn: () => void; id: number }[] = [];
  private next = 1;
  now = () => this.t;
  setTimeout = (fn: () => void, ms: number) => {
    const id = this.next++;
    this.timers.push({ at: this.t + ms, fn, id });
    return id;
  };
  clearTimeout = (h: unknown) => {
    this.timers = this.timers.filter((x) => x.id !== h);
  };
  advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      this.timers.sort((a, b) => a.at - b.at);
      const due = this.timers[0];
      if (!due || due.at > end) break;
      this.timers.shift();
      this.t = due.at;
      due.fn();
    }
    this.t = end;
  }
}

class FakeClient implements Conn {
  inbox: ServerMsg[] = [];
  private ref: Referee;
  ip: string;
  constructor(ref: Referee, ip = '192.168.1.20') {
    this.ref = ref;
    this.ip = ip;
    ref.connect(this);
  }
  send = (m: ServerMsg) => void this.inbox.push(m);
  say(m: ClientMsg) {
    this.ref.message(this, m);
  }
  hello(name: string) {
    this.say({ t: 'hello', v: PROTOCOL_VERSION, name });
    return this;
  }
  last<T extends ServerMsg['t']>(t: T): Extract<ServerMsg, { t: T }> | undefined {
    for (let i = this.inbox.length - 1; i >= 0; i--) if (this.inbox[i].t === t) return this.inbox[i] as Extract<ServerMsg, { t: T }>;
    return undefined;
  }
  get room(): RoomState {
    return this.last('room')!.room;
  }
  get id(): string {
    return this.last('welcome')!.id;
  }
}

function duel(bestOf: 3 | 5 | 7 = 3) {
  const clock = new FakeClock();
  let r = 0.123;
  const ref = new Referee(clock, () => (r = (r * 9301 + 0.49297) % 1));
  const a = new FakeClient(ref).hello('Ana');
  const b = new FakeClient(ref).hello('Ben');
  a.say({ t: 'create', bestOf });
  const code = a.room.code;
  b.say({ t: 'join', code });
  return { clock, ref, a, b, code };
}

function readyUp(a: FakeClient, b: FakeClient) {
  a.say({ t: 'set', ready: true });
  b.say({ t: 'set', ready: true });
}

describe('rooms', () => {
  it('lets the host pick best of 7, and falls back to 3 for anything else', () => {
    const { a, b } = duel(7);
    expect(b.room.settings.bestOf).toBe(7);
    a.say({ t: 'settings', bestOf: 9 as never });
    expect(b.room.settings.bestOf).toBe(3);
  });

  it('creates a 4-letter room and lets a second player join', () => {
    const { a, b, code } = duel();
    expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
    expect(b.room.players.map((p) => p.name)).toEqual(['Ana', 'Ben']);
    expect(a.room.players[0].host).toBe(true);
    expect(b.room.players[1].host).toBe(false);
  });

  it('keeps a name set before creating a room', () => {
    const ref = new Referee(new FakeClock());
    const a = new FakeClient(ref).hello('Player');
    a.say({ t: 'set', name: 'Ana' });
    a.say({ t: 'create' });
    expect(a.room.players[0].name).toBe('Ana');
  });

  it('rejects unknown codes, full rooms and old clients', () => {
    const { ref, code } = duel();
    const c = new FakeClient(ref).hello('Cy');
    c.say({ t: 'join', code: 'ZZZZ' });
    expect(c.last('error')?.code).toBe('not_found');
    c.say({ t: 'join', code: code.toLowerCase() });
    expect(c.room.players).toHaveLength(3);
    new FakeClient(ref).hello('Dot').say({ t: 'join', code });
    const e = new FakeClient(ref).hello('Eli');
    e.say({ t: 'join', code });
    expect(e.last('error')?.code).toBe('full');
    const old = new FakeClient(ref);
    old.say({ t: 'hello', v: 0, name: 'x' });
    expect(old.last('error')?.code).toBe('version');
  });

  it('starts a seeded countdown only when both players are ready', () => {
    const { clock, a, b } = duel();
    a.say({ t: 'set', level: 12, speed: 'hi', ready: true });
    expect(a.last('countdown')).toBeUndefined();
    b.say({ t: 'set', ready: true });
    const ca = a.last('countdown')!;
    const cb = b.last('countdown')!;
    expect(ca.seed).toBe(cb.seed); // same Drop sequence for both
    expect(ca.inMs).toBe(COUNTDOWN_MS);
    expect(a.room.phase).toBe('countdown');
    expect(a.room.players[0]).toMatchObject({ level: 12, speed: 'hi' });
    clock.advance(COUNTDOWN_MS);
    expect(b.room.phase).toBe('playing');
  });

  it('forwards attacks and board snapshots to the opponent only', () => {
    const { clock, a, b } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS);
    a.say({ t: 'attack', colors: [0, 1, 9], columns: [1, 4, 6] });
    expect(b.last('garbage')).toMatchObject({ from: a.id, colors: [0, 1, 2], columns: [1, 4, 6] });
    expect(a.last('garbage')).toBeUndefined();
    a.say({ t: 'board', b: '.'.repeat(128), jellies: 7, danger: true });
    expect(b.last('opponent')).toMatchObject({ id: a.id, jellies: 7, danger: true });
  });

  it('ignores attacks outside a round', () => {
    const { a, b } = duel();
    a.say({ t: 'attack', colors: [0, 1], columns: [1, 2] });
    expect(b.last('garbage')).toBeUndefined();
  });

  it('first to clear wins the round; next round starts by itself with a new seed', () => {
    const { clock, a, b } = duel();
    readyUp(a, b);
    const seed1 = a.last('countdown')!.seed;
    clock.advance(COUNTDOWN_MS);
    b.say({ t: 'result', outcome: 'cleared' });
    a.say({ t: 'result', outcome: 'cleared' }); // too late
    expect(a.room).toMatchObject({ phase: 'roundOver', roundWinner: b.id, roundReason: 'cleared' });
    expect(a.room.players.map((p) => p.wins)).toEqual([0, 1]);
    clock.advance(ROUND_BREAK_MS);
    expect(a.room.phase).toBe('countdown');
    expect(a.room.round).toBe(2);
    expect(a.last('countdown')!.seed).not.toBe(seed1);
  });

  it('topping out gives the round to the opponent', () => {
    const { clock, a, b } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS);
    a.say({ t: 'result', outcome: 'toppedOut' });
    expect(b.room.roundWinner).toBe(b.id);
  });

  it('best of 3 ends at 2 wins, then a rematch resets to the lobby', () => {
    const { clock, a, b } = duel(3);
    readyUp(a, b);
    for (let round = 0; round < 2; round++) {
      clock.advance(COUNTDOWN_MS);
      a.say({ t: 'result', outcome: 'cleared' });
      if (round === 0) clock.advance(ROUND_BREAK_MS);
    }
    expect(b.room).toMatchObject({ phase: 'matchOver', matchWinner: a.id });
    b.say({ t: 'rematch' });
    expect(a.room.phase).toBe('lobby');
    expect(a.room.players.every((p) => p.wins === 0)).toBe(true);
    // 3.8+: asking for the rematch counts as ready; one tap from the other player starts it
    expect(a.room.players.find((p) => p.id === b.id)!.ready).toBe(true);
    expect(a.room.players.find((p) => p.id === a.id)!.ready).toBe(false);
    a.say({ t: 'set', ready: true });
    expect(a.room.phase).toBe('countdown');
  });

  it('the next round counts down ROUND_BREAK_MS after the last one ends (4.1+: 7 s)', () => {
    const { clock, a, b } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS);
    a.say({ t: 'result', outcome: 'cleared' });
    expect(ROUND_BREAK_MS).toBe(7000);
    clock.advance(ROUND_BREAK_MS - 1);
    expect(b.last('countdown')!.round).toBe(1);
    clock.advance(1);
    expect(b.last('countdown')!.round).toBe(2);
  });

  it('sends overtime after 3 minutes of play', () => {
    const { clock, a, b } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS + OVERTIME_MS - 1);
    expect(a.last('overtime')).toBeUndefined();
    clock.advance(1);
    expect(a.last('overtime')).toBeDefined();
  });

  it('a dropped player can rejoin within the grace period', () => {
    const { clock, ref, a, b, code } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS);
    const { id, token } = b.last('welcome')!;
    ref.disconnect(b);
    expect(a.room.players[1].connected).toBe(false);
    clock.advance(REJOIN_GRACE_MS - 1000);
    const b2 = new FakeClient(ref);
    b2.say({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', rejoin: { code, id, token } });
    expect(a.room.players[1].connected).toBe(true);
    expect(a.room.phase).toBe('playing');
    a.say({ t: 'attack', colors: [0, 0], columns: [0, 1] });
    expect(b2.last('garbage')).toBeDefined();
  });

  it('a player who drops during the countdown gets the round start again on rejoin (3.8+)', () => {
    const { clock, ref, a, b, code } = duel();
    readyUp(a, b);
    const seed = a.last('countdown')!.seed;
    const { id, token } = b.last('welcome')!;
    clock.advance(1000);
    ref.disconnect(b);
    clock.advance(500);
    const b2 = new FakeClient(ref);
    b2.say({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', rejoin: { code, id, token } });
    const cd = b2.last('countdown')!;
    expect(cd).toMatchObject({ round: 1, seed, inMs: COUNTDOWN_MS - 1500 });
    // the start comes before the room state, so the client has its board before it sees the round in play
    expect(b2.inbox.findIndex((m) => m.t === 'countdown')).toBeLessThan(b2.inbox.findIndex((m) => m.t === 'room'));
  });

  it('a rejoin just after play started still gets the start; a later one does not (3.8+)', () => {
    for (const [late, gets] of [[1000, true], [LATE_START_MS + 500, false]] as const) {
      const { clock, ref, a, b, code } = duel();
      readyUp(a, b);
      const { id, token } = b.last('welcome')!;
      ref.disconnect(b);
      clock.advance(COUNTDOWN_MS + late);
      const b2 = new FakeClient(ref);
      b2.say({ t: 'hello', v: PROTOCOL_VERSION, name: 'Ben', rejoin: { code, id, token } });
      expect(b2.room.phase).toBe('playing');
      if (gets) expect(b2.last('countdown')).toMatchObject({ round: 1, seed: a.last('countdown')!.seed, inMs: 0 });
      else expect(b2.last('countdown')).toBeUndefined();
    }
  });

  it('a player who stays gone forfeits the match', () => {
    const { clock, ref, a, b } = duel();
    readyUp(a, b);
    clock.advance(COUNTDOWN_MS);
    ref.disconnect(b);
    clock.advance(REJOIN_GRACE_MS);
    expect(a.room).toMatchObject({ phase: 'matchOver', matchWinner: a.id, roundReason: 'forfeit' });
    expect(a.room.players).toHaveLength(1);
  });

  it('host leaving in the lobby passes host to the other player; empty rooms close', () => {
    const { ref, a, b } = duel();
    a.say({ t: 'leave' });
    expect(b.room.players).toHaveLength(1);
    expect(b.room.players[0].host).toBe(true);
    b.say({ t: 'leave' });
    expect(ref.roomCount).toBe(0);
  });

  it('only the host changes best-of, and that un-readies everyone', () => {
    const { a, b } = duel();
    b.say({ t: 'set', ready: true });
    b.say({ t: 'settings', bestOf: 5 });
    expect(b.last('error')?.code).toBe('not_host');
    a.say({ t: 'settings', bestOf: 5 });
    expect(b.room.settings.bestOf).toBe(5);
    expect(b.room.players.every((p) => !p.ready)).toBe(true);
  });

  it('the host sets level and speed for everyone; nobody else can (4.1+)', () => {
    const { ref, a, b, code } = duel();
    b.say({ t: 'set', ready: true });
    a.say({ t: 'settings', level: 6, speed: 'hi' });
    expect(b.room.settings).toMatchObject({ level: 6, speed: 'hi', bestOf: 3 });
    expect(b.room.players.map((p) => [p.level, p.speed, p.ready])).toEqual([[6, 'hi', false], [6, 'hi', false]]);
    // the other player: refused, by the new message and by an older game's
    b.say({ t: 'settings', speed: 'low' });
    expect(b.last('error')?.code).toBe('not_host');
    b.say({ t: 'set', level: 0, speed: 'low' });
    expect(a.room.players.map((p) => [p.level, p.speed])).toEqual([[6, 'hi'], [6, 'hi']]);
    // a late joiner gets the same rules
    const c = new FakeClient(ref).hello('Cy');
    c.say({ t: 'join', code });
    expect(c.room.players[2]).toMatchObject({ level: 6, speed: 'hi' });
    // an unchanged setting leaves everyone ready
    b.say({ t: 'set', ready: true });
    a.say({ t: 'settings', speed: 'hi' });
    expect(a.room.players[1].ready).toBe(true);
    // the host leaves: the rules stay, and the new host can change them
    a.say({ t: 'leave' });
    expect(b.room.settings).toMatchObject({ level: 6, speed: 'hi' });
    b.say({ t: 'settings', level: 99 });
    expect(c.room.players.map((p) => p.level)).toEqual([20, 20]);
  });

  it('the rules are locked once the match starts, and open again after a rematch (4.1+)', () => {
    const { clock, a, b } = duel(3);
    readyUp(a, b);
    a.say({ t: 'settings', level: 9 });
    a.say({ t: 'set', level: 9 });
    clock.advance(COUNTDOWN_MS);
    a.say({ t: 'result', outcome: 'cleared' });
    a.say({ t: 'settings', level: 9, bestOf: 7 });
    expect(b.room.settings).toMatchObject({ level: 0, bestOf: 3 });
    clock.advance(ROUND_BREAK_MS + COUNTDOWN_MS);
    a.say({ t: 'result', outcome: 'cleared' });
    expect(b.room.phase).toBe('matchOver');
    b.say({ t: 'rematch' });
    a.say({ t: 'settings', level: 9 });
    expect(b.room.settings.level).toBe(9);
    expect(b.room.players.some((p) => p.ready)).toBe(false); // the rematcher agrees to the new rules first
  });

  it('lists open rooms on the same network only', () => {
    const { ref, code } = duel();
    for (const n of ['Cy', 'Dot']) new FakeClient(ref).hello(n).say({ t: 'join', code });
    const solo = new FakeClient(ref).hello('Dee');
    solo.say({ t: 'create' });
    const lan = new FakeClient(ref, '192.168.1.77').hello('Eve');
    lan.say({ t: 'list' });
    const codes = lan.last('rooms')!.rooms.map((r) => r.code);
    expect(codes).toContain(solo.room.code);
    expect(codes).not.toContain(code); // full
    const far = new FakeClient(ref, '203.0.113.9').hello('Far');
    far.say({ t: 'list' });
    expect(far.last('rooms')!.rooms).toHaveLength(0);
    expect(sameNetwork('::ffff:10.0.0.4', '192.168.0.2')).toBe(true);
  });
});

describe('free-for-all', () => {
  function ffa(n: number) {
    const d = duel();
    const extra = ['Cy', 'Dot'].slice(0, n - 2).map((name) => {
      const c = new FakeClient(d.ref).hello(name);
      c.say({ t: 'join', code: d.code });
      return c;
    });
    const all = [d.a, d.b, ...extra];
    all.forEach((c) => c.say({ t: 'set', ready: true }));
    d.clock.advance(3000);
    return { ...d, all };
  }

  it('starts once all 3 are ready, and sends attacks to the leader only', () => {
    const { a, b, all } = ffa(3);
    const c = all[2];
    expect(a.room.phase).toBe('playing');
    a.say({ t: 'board', b: '.'.repeat(128), jellies: 9, danger: false });
    b.say({ t: 'board', b: '.'.repeat(128), jellies: 2, danger: false });
    c.say({ t: 'board', b: '.'.repeat(128), jellies: 6, danger: false });
    a.say({ t: 'attack', colors: [0, 1], columns: [2, 5] });
    expect(b.last('garbage')).toMatchObject({ from: a.id, colors: [0, 1] });
    expect(c.last('garbage')).toBeUndefined();
    expect(c.last('hit')).toMatchObject({ from: a.id, to: b.id, n: 2 });
    expect(a.last('hit')).toMatchObject({ to: b.id });
  });

  it('knocks out players who overflow; the last one standing takes the round', () => {
    const { a, b, all } = ffa(3);
    const c = all[2];
    b.say({ t: 'result', outcome: 'toppedOut' });
    expect(a.room.phase).toBe('playing');
    expect(a.room.players.find((p) => p.id === b.id)?.out).toBe(true);
    // knocked-out players aren't targeted
    a.say({ t: 'attack', colors: [2], columns: [0] });
    expect(b.last('garbage')).toBeUndefined();
    expect(c.last('garbage')).toBeDefined();
    c.say({ t: 'result', outcome: 'toppedOut' });
    expect(a.room).toMatchObject({ phase: 'roundOver', roundWinner: a.id });
  });

  it('a leaver in a 3-player match is just out; the match goes on', () => {
    const { a, b, all } = ffa(3);
    const c = all[2];
    c.say({ t: 'leave' });
    expect(a.room.phase).toBe('playing');
    expect(a.room.players).toHaveLength(2);
    b.say({ t: 'leave' });
    expect(a.room).toMatchObject({ phase: 'matchOver', matchWinner: a.id, roundReason: 'forfeit' });
  });

  it('when only one is left standing after a leave, they take the round', () => {
    const { a, b, all } = ffa(3);
    const c = all[2];
    b.say({ t: 'result', outcome: 'toppedOut' });
    c.say({ t: 'leave' });
    expect(a.room).toMatchObject({ phase: 'roundOver', roundWinner: a.id, roundReason: 'forfeit' });
  });
});

describe('board snapshots', () => {
  it('round-trip through the compact encoding', () => {
    const cells = new Map([
      ['0,0', { kind: 'jelly' as const, color: 2 }],
      ['7,15', { kind: 'half' as const, color: 0 }],
      ['3,4', { kind: 'garbage' as const, color: 1 }],
    ]);
    const s = encodeBoard((x, y) => cells.get(`${x},${y}`) ?? null);
    expect(s).toHaveLength(128);
    expect(decodeBoard(s)).toEqual(
      expect.arrayContaining([
        { x: 0, y: 0, kind: 'jelly', color: 2 },
        { x: 7, y: 15, kind: 'half', color: 0 },
        { x: 3, y: 4, kind: 'garbage', color: 1 },
      ]),
    );
    expect(decodeBoard(s)).toHaveLength(3);
  });
});

describe('relay over real WebSockets', () => {
  it('two clients create, join and ready up into a countdown', async () => {
    const server = createServer();
    const relay = attachRelay(server, '/ws');
    await new Promise<void>((r) => server.listen(0, r));
    const port = (server.address() as { port: number }).port;
    const open = () =>
      new Promise<{ ws: WebSocket; msgs: ServerMsg[] }>((res) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
        const msgs: ServerMsg[] = [];
        ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
        ws.on('open', () => res({ ws, msgs }));
      });
    const until = async (msgs: ServerMsg[], pred: (m: ServerMsg) => boolean) => {
      for (let i = 0; i < 100; i++) {
        const m = msgs.find(pred);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('timed out');
    };
    const send = (ws: WebSocket, m: ClientMsg) => ws.send(JSON.stringify(m));

    const a = await open();
    const b = await open();
    send(a.ws, { t: 'hello', v: PROTOCOL_VERSION, name: 'A' });
    send(b.ws, { t: 'hello', v: PROTOCOL_VERSION, name: 'B' });
    send(a.ws, { t: 'create' });
    const room = (await until(a.msgs, (m) => m.t === 'room')) as Extract<ServerMsg, { t: 'room' }>;
    send(b.ws, { t: 'join', code: room.room.code });
    await until(b.msgs, (m) => m.t === 'room');
    send(a.ws, { t: 'set', ready: true });
    send(b.ws, { t: 'set', ready: true });
    const cd = (await until(b.msgs, (m) => m.t === 'countdown')) as Extract<ServerMsg, { t: 'countdown' }>;
    expect(cd.inMs).toBe(COUNTDOWN_MS);

    a.ws.close();
    b.ws.close();
    relay.close();
    await new Promise((r) => server.close(r));
  });
});
