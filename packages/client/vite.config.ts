import { networkInterfaces } from 'node:os';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { attachRelay } from '@jelly/server';

/** First LAN IPv4 address, so the room QR code points phones at this computer rather than "localhost". */
function lanHost(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return '';
}

/** Runs the room relay inside the Vite dev/preview server on /ws: one port, one address for phones. */
function relay(): Plugin {
  return {
      name: 'jelly-relay',
      configureServer(server) {
        if (server.httpServer) attachRelay(server.httpServer as import('node:http').Server, '/ws');
      },
      configurePreviewServer(server) {
        attachRelay(server.httpServer as import('node:http').Server, '/ws');
      },
    };
  }

  export default defineConfig(({ mode }) => {
    // .env files aren't in process.env while the config runs; a shell variable still wins
    const relayUrl = process.env.VITE_RELAY_URL || loadEnv(mode, process.cwd(), 'VITE_').VITE_RELAY_URL;
    return {
    plugins: [relay()],
    // list of every built file: the service worker caches all of them for offline play
    build: { manifest: 'asset-manifest.json' },
    // the Android project holds a copy of the build: don't reload the page when cap sync rewrites it
    server: { watch: { ignored: ['**/android/**', '**/ios/**'] } },
    define: {
      __LAN_HOST__: JSON.stringify(lanHost()),
      __DEFAULT_RELAY__: JSON.stringify(relayUrl || (lanHost() ? `ws://${lanHost()}:5173/ws` : '')),
    },
  };
});
