import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { attachRelay } from '@jelly/server';

/** First LAN IPv4 address, so the room QR code points phones at this computer rather than "localhost". */
function lanHost(): string {
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return '';
}

/** The game version ("1.17"): shown on the start screen and compared against the live version.json. */
const APP_VERSION: string = JSON.parse(readFileSync(new URL('./app-version.json', import.meta.url), 'utf8')).version;

/** Build output: version.json for update checks, and the service worker's cache named after the version. */
function versionFiles(): Plugin {
  let outDir = 'dist';
  return {
    name: 'jelly-version',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir.startsWith('/') || /^[a-z]:/i.test(c.build.outDir) ? c.build.outDir : join(c.root, c.build.outDir);
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: `${JSON.stringify({ version: APP_VERSION })}\n` });
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (existsSync(sw)) writeFileSync(sw, readFileSync(sw, 'utf8').replaceAll('__APP_VERSION__', APP_VERSION));
    },
  };
}

/** The Candy Kitchen trial (VITE_KITCHEN=1): the whole game in one HTML file, so it can be shared as a single page. */
function onePage(): Plugin {
  return {
    name: 'jelly-one-page',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let page = String(html.source);
      for (const f of Object.values(bundle)) {
        if (f.type === 'chunk') {
          page = page.replace(/<script type="module"[^>]*><\/script>/, '');
          page = page.replace('</body>', () => `<script type="module">${f.code.replaceAll('__VITE_PRELOAD__', 'void 0').replaceAll('</script', '<\\/script')}</script></body>`);
        } else if (f.fileName.endsWith('.css')) page = page.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`);
      }
      html.source = page
        .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '')
        .replace(/<title>.*<\/title>/, '<title>Candy Kitchen</title><meta name="claude:search" content="A playable trial of a falling-block puzzle game about making candy. Match four colored pieces to squeeze them into a gumdrop, then merge touching candies into bigger ones to fill each stage\'s orders. Three short stages with star scores, bright cartoon candy faces in a glass jar, made for phones.">');
      for (const k of Object.keys(bundle)) if (k !== 'index.html') delete bundle[k];
    },
  };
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
    const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
    const relayUrl = env.VITE_RELAY_URL;
    return {
    // relative paths: the same build works at a site's root (local server) or in a folder (GitHub Pages /jelly-jar/)
    base: './',
    plugins: [relay(), ...(env.VITE_KITCHEN === '1' ? [onePage()] : [versionFiles()])],
    // list of every built file: the service worker caches all of them for offline play
    build:
      env.VITE_KITCHEN === '1'
        ? { outDir: 'dist-kitchen', copyPublicDir: false, assetsInlineLimit: 1e6, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } }
        : { manifest: 'asset-manifest.json' },
    // the Android project holds a copy of the build: don't reload the page when cap sync rewrites it
    server: { watch: { ignored: ['**/android/**', '**/ios/**'] } },
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION),
      __LAN_HOST__: JSON.stringify(lanHost()),
      __DEFAULT_RELAY__: JSON.stringify(relayUrl || (lanHost() ? `ws://${lanHost()}:5173/ws` : '')),
      // where the web game lives (GitHub Pages): QR links and update checks from the app point here
      __WEB_URL__: JSON.stringify(env.VITE_WEB_URL || ''),
      // a static host (GitHub Pages) has no room server of its own: the page uses __DEFAULT_RELAY__
      __STATIC_WEB__: JSON.stringify(env.JELLY_STATIC === '1'),
    },
  };
});
