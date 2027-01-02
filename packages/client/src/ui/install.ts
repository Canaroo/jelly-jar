/**
 * "Install app" on the home menu (3.14). Chrome and Edge fire `beforeinstallprompt` once the game can be
 * installed: we keep the event and show a button that opens the browser's own install dialog. iPhone and iPad
 * never fire it, so there the button shows how to add the game from the Share menu instead. The button hides
 * once the game is installed, when it's opened from the home screen, and in the Android app.
 */
import { Capacitor } from '@capacitor/core';
import { toast } from './toast';
import { installKind, isIos, type InstallKind } from './installRules';

/** The part of Chrome's BeforeInstallPromptEvent we use (it isn't in TypeScript's DOM types). */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // no mini-infobar: our own button asks instead
  deferred = e as InstallPromptEvent;
  changed();
});
addEventListener('appinstalled', () => {
  deferred = null;
  justInstalled = true;
  changed();
});

const openedFromIcon = (): boolean => {
  try {
    return sessionStorage.getItem('jellyjar.app') === '1';
  } catch {
    return false; // storage blocked: it used to stop the home screen halfway (4.4)
  }
};

function runningInstalled(): boolean {
  return (
    justInstalled ||
    openedFromIcon() || // opened from the home-screen icon (see fullScreenApp)
    matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function currentKind(): InstallKind {
  return installKind({
    native: Capacitor.isNativePlatform(),
    installed: runningInstalled(),
    hasPrompt: deferred !== null,
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
  });
}

const DOWNLOAD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';

async function install(kind: InstallKind): Promise<void> {
  if (kind === 'ios') {
    toast('Tap Share, then “Add to Home Screen”', 7);
    return;
  }
  const ev = deferred;
  if (!ev) return;
  deferred = null; // Chrome allows one prompt() per event; it sends a new event if they say no
  changed();
  await ev.prompt().catch(() => {});
  const { outcome } = await ev.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
  if (outcome === 'accepted') toast('Installing Jelly Jar…');
}

/**
 * Fills `slot` with the Install button whenever one applies. The event can arrive after the menu is up, so it
 * re-renders on changes, and stops listening once the slot leaves the page.
 */
export function mountInstall(slot: HTMLElement): void {
  const draw = () => {
    if (!slot.isConnected) return void listeners.delete(draw);
    const kind = currentKind();
    if (!kind) {
      slot.replaceChildren();
      slot.hidden = true;
      return;
    }
    slot.hidden = false;
    slot.innerHTML = `<button class="install-btn" type="button">${DOWNLOAD}<span>Install app</span></button>`;
    slot.querySelector('button')!.addEventListener('click', () => void install(kind));
  };
  listeners.add(draw);
  draw();
}
