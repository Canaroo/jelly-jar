/**
 * In-game tips ("Touch and drag to move…"): a glass card in the empty upper part of the jar, so the
 * Next box and Jelly counts above the jar stay visible. It goes away on the player's first touch or key
 * (after a short grace, so the tap that started the level doesn't swallow it) or after `holdSec`.
 * App-level messages ("Updated to version…") still use the toast at the top of the screen.
 */
const el = document.getElementById('tip')!;
let timer = 0;
let shownAt = 0;
const GRACE_MS = 900;

export function tip(text: string, holdSec = 6): void {
  clearTimeout(timer);
  el.textContent = text;
  el.classList.remove('hidden', 'out');
  void el.offsetWidth; // restart the entrance animation
  el.classList.add('in');
  shownAt = performance.now();
  timer = window.setTimeout(hideTip, holdSec * 1000);
}

export function hideTip(): void {
  if (el.classList.contains('hidden') || el.classList.contains('out')) return;
  clearTimeout(timer);
  el.classList.remove('in');
  el.classList.add('out');
  timer = window.setTimeout(() => el.classList.add('hidden'), 300);
}

/** Place it inside the jar: below the corner buttons, full jar width minus a margin. */
export function placeTip(left: number, top: number, width: number): void {
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.style.width = `${width}px`;
}

const dismiss = () => {
  if (performance.now() - shownAt > GRACE_MS) hideTip();
};
addEventListener('pointerdown', dismiss, { capture: true, passive: true });
addEventListener('keydown', dismiss, { capture: true });
