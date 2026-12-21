/**
 * Keeps the screen on while a round is being played (3.30+), so the phone doesn't dim or lock while the player
 * plans a move, watches a Toon Blob's show or spectates in Versus. Let go at menus, on pause and on result cards.
 * Browsers without the Screen Wake Lock API skip it; the system drops the lock by itself when the app goes to the
 * background, and it's asked for again once the app is back and a round is still on.
 */
type Sentinel = { released: boolean; release(): Promise<void>; addEventListener(type: 'release', fn: () => void): void };
type WakeLockApi = { request(type: 'screen'): Promise<Sentinel> };

let lock: Sentinel | null = null;
let asking = false;
let want = false;
/** A refused request (low battery, a policy, an iframe) isn't retried every frame: wait this long. */
const RETRY_MS = 15_000;
let refusedAt = -Infinity;

function api(): WakeLockApi | null {
  return (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock ?? null;
}

/** Call every frame (cheap): true while a round is on screen and running. */
export function keepAwake(on: boolean): void {
  want = on;
  const wl = api();
  if (!wl) return;
  if (on && !lock && !asking && !document.hidden && performance.now() - refusedAt > RETRY_MS) {
    asking = true;
    wl.request('screen').then(
      (s) => {
        asking = false;
        if (!want) {
          void s.release().catch(() => {});
          return;
        }
        lock = s;
        s.addEventListener('release', () => {
          if (lock === s) lock = null;
        });
      },
      () => {
        asking = false;
        refusedAt = performance.now();
      },
    );
  } else if (!on && lock) {
    const s = lock;
    lock = null;
    void s.release().catch(() => {});
  }
}
