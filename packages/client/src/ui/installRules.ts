/** Who gets the Install app button (3.10). Pure, so the tests can run without a browser. */
export type InstallKind = 'prompt' | 'ios' | null;

export interface InstallEnv {
  native: boolean; // the Capacitor Android app
  installed: boolean; // running as the home-screen app, or just installed
  hasPrompt: boolean; // Chrome gave us a beforeinstallprompt event
  ios: boolean;
}

/** Which Install button to show, if any. */
export function installKind(e: InstallEnv): InstallKind {
  if (e.native || e.installed) return null;
  if (e.hasPrompt) return 'prompt';
  return e.ios ? 'ios' : null;
}

/** iPhone, iPod, or an iPad (which says it's a Mac since iPadOS 13, but has a touch screen). */
export function isIos(ua: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}
