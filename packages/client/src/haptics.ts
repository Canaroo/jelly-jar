/**
 * Haptic patterns. Web uses navigator.vibrate (Android Chrome; iOS Safari has none).
 * The app build uses the phone's haptic engine (@capacitor/haptics), which also works on iPhone.
 */
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { T } from './tuning';

const NATIVE = Capacitor.isNativePlatform();

/** Same names, mapped onto native impacts / notifications. */
const NATIVE_FX: Record<string, () => Promise<void>> = {
  move: () => Haptics.impact({ style: ImpactStyle.Light }),
  rotate: () => Haptics.impact({ style: ImpactStyle.Light }),
  lock: () => Haptics.impact({ style: ImpactStyle.Medium }),
  clear: () => Haptics.impact({ style: ImpactStyle.Medium }),
  chain: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  garbageWarn: () => Haptics.notification({ type: NotificationType.Warning }),
  garbageLand: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  win: () => Haptics.notification({ type: NotificationType.Success }),
  lose: () => Haptics.notification({ type: NotificationType.Error }),
};

const PATTERNS = {
  move: 4,
  rotate: 6,
  lock: 12,
  clear: 18,
  chain: [25, 25, 45, 25, 70],
  garbageWarn: [10, 50, 10],
  garbageLand: 35,
  win: [30, 40, 30, 40, 80],
  lose: [80, 50, 160],
} satisfies Record<string, number | number[]>;

export type HapticKind = keyof typeof PATTERNS;

let enabled = true;

export function setHaptics(on: boolean): void {
  enabled = on;
}

export function haptic(kind: HapticKind): void {
  if (!enabled || T.hapticScale <= 0) return;
  if (NATIVE) {
    if (kind === 'move' && !T.moveHaptic) return;
    void NATIVE_FX[kind]?.().catch(() => {});
    return;
  }
  // browsers refuse (and log) vibration before the first user tap
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (kind === 'move' && !T.moveHaptic) return;
  const p = PATTERNS[kind];
  // scale "on" pulses only (even indices); keep the gaps
  const scaled = Array.isArray(p) ? p.map((v, i) => (i % 2 === 0 ? Math.round(v * T.hapticScale) : v)) : Math.round(p * T.hapticScale);
  try {
    navigator.vibrate?.(scaled);
  } catch {
    /* unsupported */
  }
}
