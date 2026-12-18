import { describe, expect, it } from 'vitest';
import { installKind, isIos } from '../src/ui/installRules';

const base = { native: false, installed: false, hasPrompt: false, ios: false };

describe('Install app button', () => {
  it('uses the browser prompt when Chrome offers one', () => {
    expect(installKind({ ...base, hasPrompt: true })).toBe('prompt');
  });
  it('shows the Share tip on iPhone and iPad', () => {
    expect(installKind({ ...base, ios: true })).toBe('ios');
  });
  it('hides when installed, in the Android app, or with nothing to offer', () => {
    expect(installKind({ ...base, hasPrompt: true, installed: true })).toBeNull();
    expect(installKind({ ...base, ios: true, installed: true })).toBeNull();
    expect(installKind({ ...base, hasPrompt: true, native: true })).toBeNull();
    expect(installKind(base)).toBeNull();
  });
  it('spots iPhones and iPads that say they are Macs', () => {
    expect(isIos('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isIos('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isIos('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5)).toBe(false);
  });
});
