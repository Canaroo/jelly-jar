/**
 * Standalone server for deployment: serves the built client (packages/client/dist) and the relay
 * on one port. Run with: PORT=8080 node packages/server/src/main.ts  (Node 24 runs TypeScript directly)
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRelay } from './relay.ts';

const PORT = Number(process.env.PORT ?? 8080);
const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), process.env.STATIC_DIR ?? '../../client/dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

/** Hashed build files never change under the same name; everything else must be re-checked. */
function cacheControl(path: string): string {
  return path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, rooms: relay.referee.roomCount }));
  }
  let file = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end();
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404);
    return res.end('Build the client first: npm run build');
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': cacheControl(url.pathname),
    'x-content-type-options': 'nosniff',
  });
  createReadStream(file).pipe(res);
});

const relay = attachRelay(server, '/ws');
server.listen(PORT, '0.0.0.0', () => console.log(`Jelly Jar server on http://localhost:${PORT} (relay at /ws)`));
