/**
 * Connection to the relay. Reconnects on its own and re-claims the player's seat (code + id + token),
 * so a phone that blips off Wi-Fi mid-round keeps playing.
 */
import { Capacitor } from '@capacitor/core';
import { PROTOCOL_VERSION, type ClientMsg, type ServerMsg } from '@jelly/protocol';
import { readStoredName, writeStoredName } from '../ui/nameStore';

/** Running as the installed app (Capacitor), not in a browser tab. */
export const NATIVE = Capacitor.isNativePlatform();
const SERVER_KEY = 'jellyjar.server';

export type NetStatus = 'offline' | 'connecting' | 'online';

const SEAT_KEY = 'jellyjar.seat';
/** Hidden longer than this, the connection is replaced when the game comes back (see Net's constructor). */
const STALE_AFTER_HIDDEN_MS = 3000;

type Seat = { code: string; id: string; token: string };

/** The seat survives a reload of this tab (phones often reload a tab that was in the background). */
function loadSeat(): Seat | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SEAT_KEY) ?? 'null');
    return s && typeof s.code === 'string' && typeof s.id === 'string' && typeof s.token === 'string' ? s : null;
  } catch {
    return null;
  }
}

function storeSeat(s: Seat | null): void {
  try {
    if (s?.code) sessionStorage.setItem(SEAT_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SEAT_KEY);
  } catch {
    /* storage blocked */
  }
}

/**
 * Where the room server is. A page served by the room server talks to it; the app and the GitHub Pages
 * build have no server of their own, so they use the saved address, else the one baked in at build time
 * (VITE_RELAY_URL: the hosted server, or the dev PC).
 */
export function relayUrl(): string {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return toRelayUrl(q);
  const saved = savedServer();
  if (saved) return toRelayUrl(saved);
  if ((NATIVE || __STATIC_WEB__) && __DEFAULT_RELAY__) return __DEFAULT_RELAY__;
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

/** "192.168.1.5:5173", "http://host:5173" or "wss://host/ws" → a WebSocket URL ending in /ws. */
export function toRelayUrl(input: string): string {
  let s = input.trim();
  if (!/^[a-z]+:\/\//i.test(s)) s = `ws://${s}`;
  const u = new URL(s);
  if (u.protocol === 'http:') u.protocol = 'ws:';
  if (u.protocol === 'https:') u.protocol = 'wss:';
  if (u.pathname === '/' || u.pathname === '') u.pathname = '/ws';
  return u.toString();
}

/** The web game for that room server: QR codes from the app point friends' browsers here. */
export function webBase(relay = relayUrl()): string {
  if (__WEB_URL__ && relay === __DEFAULT_RELAY__) return __WEB_URL__; // hosted rooms → the GitHub Pages game
  const u = new URL(relay);
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  u.pathname = '/';
  u.search = '';
  return u.toString();
}

/** The room server is on the internet (wss://, e.g. the hosted one on Render), not a computer on this Wi-Fi. */
export function hostedRelay(relay = relayUrl()): boolean {
  return relay.startsWith('wss:');
}

let warmedAt = -Infinity;
/**
 * 3.8+: the hosted room server sleeps when idle and takes up to a minute to wake. Knock on it (its /health page)
 * while the player is still on the menu, so it's up, or nearly, by the time they open Versus. At most every 5 min.
 */
export function warmRelay(): void {
  if (!hostedRelay() || performance.now() - warmedAt < 5 * 60_000) return;
  warmedAt = performance.now();
  try {
    const u = new URL(relayUrl());
    u.protocol = 'https:';
    u.pathname = '/health';
    u.search = '';
    void fetch(u, { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
  } catch {
    /* a server address that isn't a URL: nothing to wake */
  }
}

export function savedServer(): string {
  try {
    return localStorage.getItem(SERVER_KEY) || '';
  } catch {
    return '';
  }
}

/** For the server field in the app: shown without the ws:// and /ws noise. */
export function serverLabel(relay = relayUrl()): string {
  const u = new URL(relay);
  return u.protocol === 'wss:' ? `https://${u.host}` : u.host;
}

export function savedName(): string {
  return readStoredName().trim();
}

export function saveName(n: string): void {
  writeStoredName(n);
}

export class Net {
  status: NetStatus = 'offline';
  /** Seat in the current room, used to rejoin after a dropped connection. */
  private _seat: Seat | null = loadSeat();
  get seat(): Seat | null {
    return this._seat;
  }
  set seat(s: Seat | null) {
    this._seat = s;
    storeSeat(s);
  }
  name = savedName() || 'Player';

  private ws: WebSocket | null = null;
  private listeners = new Set<(m: ServerMsg) => void>();
  private statusListeners = new Set<(s: NetStatus) => void>();
  private queue: ClientMsg[] = [];
  private retry = 0;
  private retryTimer = 0;
  private wanted = false;
  private hiddenAt = 0;

  constructor() {
    // 3.8+: a phone that locked, or switched apps or networks, often comes back with a socket that looks open
    // but is dead (the server dropped it): sends vanish and the badge says online. Start a fresh one instead;
    // hello carries the seat, so the room picks up where it was.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.hiddenAt = performance.now();
      else if (this.hiddenAt && performance.now() - this.hiddenAt > STALE_AFTER_HIDDEN_MS) this.refresh();
    });
    addEventListener('online', () => this.refresh());
  }

  on(fn: (m: ServerMsg) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: (s: NetStatus) => void): () => void {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  /** Open (or keep) the connection. Safe to call repeatedly. */
  connect(): void {
    this.wanted = true;
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    clearTimeout(this.retryTimer);
    this.setStatus('connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(relayUrl());
    } catch {
      return this.scheduleRetry();
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.setStatus('online');
      this.raw({ t: 'hello', v: PROTOCOL_VERSION, name: this.name, rejoin: this.seat ?? undefined });
      const q = this.queue;
      this.queue = [];
      q.forEach((m) => this.raw(m));
    };
    ws.onmessage = (ev) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (m.t === 'welcome') this.seat = { code: this.seat?.code ?? '', id: m.id, token: m.token };
      if (m.t === 'room') {
        const me = this.seat?.id;
        if (this.seat && me) this.seat = m.room.players.some((p) => p.id === me) ? { ...this.seat, code: m.room.code } : null;
      }
      if (m.t === 'left') this.seat = null;
      this.listeners.forEach((fn) => fn(m));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.setStatus('offline');
      if (this.wanted) this.scheduleRetry();
    };
    ws.onerror = () => ws.close();
  }

  send(m: ClientMsg): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.raw(m);
    else if (m.t !== 'board') {
      this.queue.push(m); // snapshots are stale by reconnect time; everything else is replayed
      this.connect();
    }
  }

  setName(n: string): void {
    this.name = n.trim().slice(0, 14) || 'Player';
    saveName(this.name);
    if (this.status === 'online') this.raw({ t: 'set', name: this.name });
  }

  /** Point at another room server (the app's server field) and reconnect. */
  setServer(input: string): void {
    const v = input.trim();
    if (v) toRelayUrl(v); // throws on nonsense before we save it
    try {
      if (v) localStorage.setItem(SERVER_KEY, v);
      else localStorage.removeItem(SERVER_KEY);
    } catch {
      /* storage blocked */
    }
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.setStatus('offline');
    if (this.wanted) this.connect();
  }

  /** Replace the connection with a fresh one, if one is wanted (the seat rejoins on hello). */
  private refresh(): void {
    if (!this.wanted) return;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.retry = 0;
    this.connect();
  }

  /** Leave the room and stop reconnecting. */
  close(): void {
    this.wanted = false;
    this.seat = null;
    this.queue = [];
    clearTimeout(this.retryTimer);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.setStatus('offline');
  }

  private raw(m: ClientMsg): void {
    this.ws?.send(JSON.stringify(m));
  }

  private scheduleRetry(): void {
    clearTimeout(this.retryTimer);
    const ms = Math.min(4000, 400 * 2 ** this.retry++);
    this.retryTimer = window.setTimeout(() => this.connect(), ms);
  }

  private setStatus(s: NetStatus): void {
    if (s === this.status) return;
    this.status = s;
    this.statusListeners.forEach((fn) => fn(s));
  }
}
