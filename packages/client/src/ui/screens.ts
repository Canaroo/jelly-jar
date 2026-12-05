import { MAX_LEVEL, type SpeedSetting } from '@jelly/core';
import { stageInfo } from './stages';
import { APP_VERSION } from '../update';

const levelLabel = (l: number) => `${l + 1} · ${stageInfo(l).theme.name}`;

const overlay = document.getElementById('overlay')!;
export const panel = document.getElementById('panel')!;

export interface Settings {
  level: number;
  speed: SpeedSetting;
  music: boolean;
  sound: boolean;
  haptics: boolean;
  ghost: boolean;
  /** On-screen controller buttons instead of finger-follow gestures. */
  buttons: boolean;
}

type Toggle = 'music' | 'sound' | 'haptics' | 'ghost' | 'buttons';
const TOGGLES: { key: Toggle; label: string }[] = [
  { key: 'music', label: 'Music' },
  { key: 'sound', label: 'Sound' },
  { key: 'haptics', label: 'Haptics' },
  { key: 'ghost', label: 'Ghost' },
  { key: 'buttons', label: 'Buttons' },
];

const KEY = 'jellyjar.settings';
const DEFAULTS: Settings = { level: 0, speed: 'med', music: true, sound: true, haptics: true, ghost: false, buttons: false };

export function loadSettings(): Settings {
  try {
    const s = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (typeof s.level === 'number' && ['low', 'med', 'hi'].includes(s.speed)) return s;
  } catch {
    /* first run or storage blocked */
  }
  return { ...DEFAULTS };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function hideOverlay(): void {
  overlay.classList.add('hidden');
}

export function show(html: string): void {
  panel.innerHTML = html;
  overlay.classList.remove('hidden');
}

export const TITLE = '<h1><span class="r">Jelly</span> <span class="b">J</span><span class="y">a</span><span class="r">r</span></h1>';

function togglesHtml(s: Settings): string {
  return `<div class="toggles">${TOGGLES.map(
    (t) => `<button data-t="${t.key}" class="chip ${s[t.key] ? 'on' : ''}" aria-pressed="${s[t.key]}">${t.label}</button>`,
  ).join('')}</div>`;
}

function bindToggles(s: Settings, onChange: (s: Settings) => void): void {
  panel.querySelectorAll<HTMLButtonElement>('.toggles button').forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.dataset.t as Toggle;
      s[k] = !s[k];
      b.classList.toggle('on', s[k]);
      b.classList.remove('flip');
      void b.offsetWidth; // restart the wobble
      b.classList.add('flip');
      b.setAttribute('aria-pressed', String(s[k]));
      saveSettings(s);
      onChange(s);
    }),
  );
}

export function showMenu(
  settings: Settings,
  onStart: (s: Settings) => void,
  onChange: (s: Settings) => void,
  onLevelPreview?: (level: number) => void,
  onVersus?: () => void,
): void {
  const s = settings;
  show(`
    ${TITLE}
    <p>Match 4 to pop every Jelly.</p>
    <div class="field">
      <label for="lvl"><span>Start level</span><span id="lvl-val">${levelLabel(s.level)}</span></label>
      <input id="lvl" type="range" min="0" max="${Math.max(MAX_LEVEL, s.level)}" value="${s.level}" />
    </div>
    <div class="field">
      <label><span>Drop Speed</span></label>
      <div class="seg" id="speed">
        ${(['low', 'med', 'hi'] as const)
          .map((v) => `<button data-v="${v}" class="${v === s.speed ? 'on' : ''}">${v === 'med' ? 'Med' : v[0].toUpperCase() + v.slice(1)}</button>`)
          .join('')}
      </div>
    </div>
    ${togglesHtml(s)}
    <button class="btn primary" id="start">Play</button>
    ${onVersus ? '<button class="btn versus" id="versus">Play with a friend</button>' : ''}
    <div class="keys">Keys: ←/→ move · ↑/X rotate CW · Z rotate CCW · ↓ soft drop · Space hard drop · P pause · G test garbage</div>
    <div class="version">Jelly Jar version ${APP_VERSION}</div>
  `);
  const lvl = panel.querySelector<HTMLInputElement>('#lvl')!;
  lvl.addEventListener('input', () => {
    s.level = Number(lvl.value);
    panel.querySelector('#lvl-val')!.textContent = levelLabel(s.level);
    onLevelPreview?.(s.level);
  });
  panel.querySelectorAll<HTMLButtonElement>('#speed button').forEach((b) =>
    b.addEventListener('click', () => {
      s.speed = b.dataset.v as SpeedSetting;
      panel.querySelectorAll('#speed button').forEach((o) => o.classList.toggle('on', o === b));
    }),
  );
  bindToggles(s, onChange);
  panel.querySelector('#start')!.addEventListener('click', () => {
    saveSettings(s);
    hideOverlay();
    onStart(s);
  });
  panel.querySelector('#versus')?.addEventListener('click', () => {
    saveSettings(s);
    onVersus?.();
  });
}

export function showResult(won: boolean, score: number, next: string | null, onPrimary: () => void, onMenu: () => void): void {
  show(`
    <h1>${won ? 'Jar cleared!' : 'Jar overflowed'}</h1>
    <p>Score ${score.toLocaleString()}${next ? `<br><span class="next-up">Next: ${next}</span>` : ''}</p>
    <button class="btn primary" id="primary">${won ? 'Next level' : 'Try again'}</button>
    <button class="btn" id="menu">Menu</button>
  `);
  panel.querySelector('#primary')!.addEventListener('click', () => {
    hideOverlay();
    onPrimary();
  });
  panel.querySelector('#menu')!.addEventListener('click', onMenu);
}

export function showPause(settings: Settings, onResume: () => void, onMenu: () => void, onChange: (s: Settings) => void): void {
  show(`
    <h1>Paused</h1>
    <p>&nbsp;</p>
    ${togglesHtml(settings)}
    <button class="btn primary" id="resume">Resume</button>
    <button class="btn" id="menu">Quit to menu</button>
  `);
  bindToggles(settings, onChange);
  panel.querySelector('#resume')!.addEventListener('click', () => {
    hideOverlay();
    onResume();
  });
  panel.querySelector('#menu')!.addEventListener('click', onMenu);
}
