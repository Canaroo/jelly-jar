/**
 * The onboarding diet (3.1+): at most one teaching tip per session (the controls, the flick, Fever music, the Sugar
 * Rush meter, the home screen's "tap the Drops"). The rest keep their once-only flags unset and wait for a later visit,
 * so a new player isn't taught five things in their first minute.
 */
let left = 1;
/** Played before (any level, any mode): the home screen's toy hint waits until then. */
export const PLAYED_KEY = 'jellyjar.played';

/** Whether this session's tip is still free. */
export const tipFree = (): boolean => left > 0;

/**
 * Spends the session's tip on `key`, a once-only flag: true (and the flag set) if it's free and `key` was never shown.
 * Storage blocked: false, so a tip never repeats every visit.
 */
export function teach(key: string): boolean {
  if (left <= 0) return false;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, '1');
  } catch {
    return false;
  }
  left--;
  return true;
}

/** Spends the session's tip without a flag (the home hint keeps its own count). */
export function spendTip(): void {
  left = Math.max(0, left - 1);
}
