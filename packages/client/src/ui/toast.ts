/** Small message pill at the top of the screen ("Updated to version 1.17"). */
const el = document.getElementById('toast')!;
let timer = 0;

/** `holdSec` 0 keeps it up until the next toast (e.g. "Downloading…"). */
export function toast(text: string, holdSec = 3.5): void {
  clearTimeout(timer);
  el.textContent = text;
  el.classList.remove('hidden', 'out');
  void el.offsetWidth; // restart the entrance animation
  el.classList.add('in');
  if (holdSec > 0) timer = window.setTimeout(hideToast, holdSec * 1000);
}

export function hideToast(): void {
  clearTimeout(timer);
  el.classList.remove('in');
  el.classList.add('out');
  timer = window.setTimeout(() => el.classList.add('hidden'), 300);
}
