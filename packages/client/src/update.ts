/**
 * Version and updates.
 *
 * On launch (and when the game comes back after a while in the background) we fetch the live
 * version.json. If it's newer than the running code, the web app downloads it (the service worker
 * fetches and caches the new build), reloads, and greets the player with "Updated to version X".
 * Mid-round we never reload: the new version loads next time instead. The installed Android app
 * can't swap its own code, so it only says a new version is out.
 */
import { NATIVE, webBase } from './net/net';
import { toast } from './ui/toast';

export const APP_VERSION = __APP_VERSION__;

const SEEN_KEY = 'jellyjar.version';
const TRIED_KEY = 'jellyjar.updateTried';
const STALE_KEY = 'jellyjar.staleReload';
const RECHECK_MS = 10 * 60_000;

/** "1.17" > "1.9" (compared number by number, not as text). */
export function isNewer(a: string, b: string): boolean {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

function store(key: string, value?: string, session = false): string | null {
  try {
    const s = session ? sessionStorage : localStorage;
    if (value !== undefined) s.setItem(key, value);
    return s.getItem(key);
  } catch {
    return null;
  }
}

/** First launch after an update: tell the player what they're now on. */
function announceIfUpdated(): void {
  const seen = store(SEEN_KEY);
  if (seen && isNewer(APP_VERSION, seen)) toast(`Updated to version ${APP_VERSION}`);
  store(SEEN_KEY, APP_VERSION);
}

async function liveVersion(): Promise<string | null> {
  const url = NATIVE ? `${webBase()}version.json` : './version.json';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!res.ok) return null;
    const v = (await res.json())?.version;
    return typeof v === 'string' ? v : null;
  } catch {
    return null; // offline or asleep: try again later
  } finally {
    clearTimeout(t);
  }
}

/** Resolves once the registration's new worker (if any) has finished installing, or after `ms`. */
function installed(reg: ServiceWorkerRegistration, ms = 20_000): Promise<void> {
  const w = reg.installing;
  if (!w) return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, ms);
    w.addEventListener('statechange', () => {
      if (w.state !== 'installing') {
        clearTimeout(t);
        res();
      }
    });
  });
}

/**
 * 3.14+: the new worker waits until it's told to take over (sw.js), so it can't swap files under a page
 * that's still running. Resolves once it's in charge (or timed out).
 */
function handOver(reg: ServiceWorkerRegistration): Promise<void> {
  const w = reg.waiting;
  if (!w) return Promise.resolve();
  const changed = new Promise<void>((res) => navigator.serviceWorker.addEventListener('controllerchange', () => res(), { once: true }));
  w.postMessage('skipWaiting');
  return Promise.race([changed, new Promise<void>((r) => setTimeout(r, 5000))]);
}

let lastCheck = 0;
let checking = false;
/** Set just before an update reload, so the page's "leave this page?" guard lets it through. */
export let reloading = false;

/**
 * `busy`: a round is on screen, paused or not (don't yank the page away). Safe to call often: it rate-limits itself.
 */
export async function checkForUpdate(busy: () => boolean, force = false): Promise<void> {
  if (checking || (!force && Date.now() - lastCheck < RECHECK_MS)) return;
  checking = true;
  lastCheck = Date.now();
  try {
    const live = await liveVersion();
    if (!live || !isNewer(live, APP_VERSION)) return;
    if (NATIVE) {
      toast(`Version ${live} is out: install the new app to update`, 5);
      return;
    }
    const reg = await navigator.serviceWorker?.getRegistration();
    if (store(TRIED_KEY, undefined, true) !== live) {
      store(TRIED_KEY, live, true);
      toast(`Downloading version ${live}…`, 0);
      await reg?.update().catch(() => {});
      if (reg) await installed(reg);
      if (busy()) {
        toast(`Version ${live} is ready: it loads next time you open the game`, 5);
        return;
      }
    } else if (busy() || !reg?.waiting) {
      // one download per version per tab, so a stale cache can never cause a reload loop. A version that was
      // downloaded mid-round is still waiting, though: it loads at the next check between rounds.
      return;
    }
    if (reg) await handOver(reg); // nothing waiting: the worker is already current, the page is just older
    reloading = true;
    location.reload(); // the greeting comes from announceIfUpdated() on the fresh page
  } finally {
    checking = false;
  }
}

let stale = false;

/**
 * A file this page needs on demand (Firebase at the end of a run, a renderer) failed to load: most likely the
 * site moved on to a newer build while this page was open. The page reloads the next time it's back on the
 * menu (never mid-round or on the results), once per version per tab so being offline can't loop it.
 */
export function reloadIfStale(): void {
  if (!stale || reloading || store(STALE_KEY, undefined, true) === APP_VERSION) return;
  store(STALE_KEY, APP_VERSION, true);
  reloading = true;
  location.reload();
}

/** Call once at startup (production web app and native app; dev builds skip the live check). */
export function startUpdateChecks(busy: () => boolean): void {
  announceIfUpdated();
  if (!import.meta.env.PROD) return;
  if (!NATIVE) addEventListener('vite:preloadError', () => (stale = true)); // the import still fails: callers retry later
  void checkForUpdate(busy, true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void checkForUpdate(busy);
  });
}
