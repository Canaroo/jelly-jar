/**
 * WebSocket transport for the Referee. Attaches to any Node HTTP server on one path, so in
 * development it shares Vite's port (phones only need one address) and in production it shares the
 * static file server.
 */
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClientMsg, ServerMsg } from '@jelly/protocol';
import { Referee, type Conn } from './rooms.ts';

const MAX_MSG_BYTES = 2048;
const MAX_MSGS_PER_SEC = 40;
const HEARTBEAT_MS = 10_000;

export interface Relay {
  referee: Referee;
  close(): void;
}

export function attachRelay(server: Server, path = '/ws', referee = new Referee()): Relay {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG_BYTES });
  const alive = new WeakSet<WebSocket>();

  const onUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname !== path) return; // leave other upgrades (e.g. Vite HMR) alone
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  };
  server.on('upgrade', onUpgrade);

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const fwd = req.headers['x-forwarded-for'];
    const ip = (typeof fwd === 'string' ? fwd.split(',')[0].trim() : '') || req.socket.remoteAddress || '';
    const conn: Conn = {
      ip,
      send: (msg: ServerMsg) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    referee.connect(conn);
    alive.add(ws);
    let windowStart = Date.now();
    let count = 0;

    ws.on('pong', () => alive.add(ws));
    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > MAX_MSGS_PER_SEC) return; // drop floods quietly
      let msg: ClientMsg;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      try {
        referee.message(conn, msg);
      } catch (err) {
        console.error('[relay] bad message', err);
      }
    });
    ws.on('close', () => referee.disconnect(conn));
    ws.on('error', () => ws.terminate());
  });

  // drop connections that stopped answering (phone locked, Wi-Fi gone)
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.has(ws)) {
        ws.terminate();
        continue;
      }
      alive.delete(ws);
      ws.ping();
    }
  }, HEARTBEAT_MS);

  return {
    referee,
    close() {
      clearInterval(beat);
      server.off('upgrade', onUpgrade);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
