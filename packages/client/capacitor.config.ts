import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Installed-app wrapper. The app bundles the built game (dist/) and talks to a room server over the
 * network: the dev PC on Wi-Fi by default (ws://, hence cleartext + mixed content below), or a hosted
 * wss:// server set with VITE_RELAY_URL at build time or in the app's "Room server" field.
 */
const config: CapacitorConfig = {
  appId: 'app.jellyjar.game',
  appName: 'Jelly Jar',
  webDir: 'dist',
  server: {
    // plain ws:// to a PC on the same Wi-Fi; a hosted server should use wss:// and these can go
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#0b1020',
  },
  ios: {
    backgroundColor: '#0b1020',
    contentInset: 'never',
  },
};

export default config;
