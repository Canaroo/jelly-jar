/** LAN IPv4 of the dev machine (set in vite.config.ts), for QR join links. */
declare const __LAN_HOST__: string;
/** App builds: room server to use when none is saved (VITE_RELAY_URL, else the dev PC). */
declare const __DEFAULT_RELAY__: string;
/** Game version from app-version.json, e.g. "1.17". */
declare const __APP_VERSION__: string;
/** The web game's address (VITE_WEB_URL), e.g. https://canaroo.github.io/jelly-jar/ ('' if unset). */
declare const __WEB_URL__: string;
/** Built for a static host (GitHub Pages): rooms live on __DEFAULT_RELAY__, not on the page's own host. */
declare const __STATIC_WEB__: boolean;
