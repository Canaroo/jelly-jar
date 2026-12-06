import { type SpeedSetting } from '@jelly/core';
import { stageInfo } from './stages';
import { APP_VERSION } from '../update';
import {
  NAME_MAX,
  addScore,
  bestScore,
  cleanName,
  displayName,
  loadName,
  loadScores,
  renameScore,
  saveName,
  shareScore,
  type RunSave,
  type ScoreEntry,
} from './profile';
import { toast } from './toast';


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
  /** Finger-follow: holding a finger still makes the Drop fall fast (soft drop). Off by default. */
  holdDrop: boolean;
  /** Music style: false = Original (default), true = Fever. */
  fever: boolean;
}

type Toggle = 'music' | 'sound' | 'haptics' | 'ghost' | 'holdDrop' | 'buttons' | 'fever';
const TOGGLES: { key: Toggle; label: string }[] = [
  { key: 'music', label: 'Music' },
  { key: 'fever', label: 'Fever music' },
  { key: 'sound', label: 'Sound' },
  { key: 'haptics', label: 'Haptics' },
  { key: 'ghost', label: 'Ghost' },
  { key: 'holdDrop', label: 'Hold drop' },
  { key: 'buttons', label: 'Buttons' },
];

const KEY = 'jellyjar.settings';
const DEFAULTS: Settings = { level: 0, speed: 'med', music: true, sound: true, haptics: true, ghost: false, buttons: false, holdDrop: false, fever: false };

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
  overlay.classList.remove('soft');
  panel.innerHTML = html;
  overlay.classList.remove('hidden');
}

/**
 * The logo: chunky rounded letters run through an SVG "goo" filter (blur + alpha threshold), so they melt
 * into soft jelly shapes whatever font the device has, with a glossy highlight and slow drips.
 */
const LOGO_FONT = 72;
/** One goo layer per color, so neighbouring letters melt into their own color but never into each other. */
function logoLayer(color: string, jelly: boolean, jar: [boolean, boolean, boolean], drips: [number, number][]): string {
  const ts = (ch: string, on: boolean) => `<tspan fill="${on ? color : 'transparent'}" stroke="${on ? color : 'none'}">${ch}</tspan>`;
  return `<g class="lg-color">
      <text class="lg-word w1" x="12" y="84" textLength="170" lengthAdjust="spacingAndGlyphs">${ts('Jelly', jelly)}</text>
      <text class="lg-word w2" x="196" y="84" textLength="122" lengthAdjust="spacingAndGlyphs">${ts('J', jar[0])}${ts('a', jar[1])}${ts('r', jar[2])}</text>
      ${drips.map(([cx, d], i) => `<ellipse cx="${cx}" cy="90" rx="4.5" ry="5" fill="${color}"><animate attributeName="ry" values="4;${d};4" dur="${2.6 + i * 0.7}s" begin="-${i}s" repeatCount="indefinite" /></ellipse>`).join('')}
    </g>`;
}

/**
 * The logo: chunky rounded letters run through an SVG "goo" filter (blur + alpha threshold), so their edges
 * melt soft like jelly whatever font the device has, with a glossy highlight and slow drips.
 */
export const TITLE = `<h1 class="logo" aria-label="Jelly Jar">
  <svg viewBox="0 0 330 120" aria-hidden="true" style="font-size:${LOGO_FONT}px">
    <defs>
      <filter id="jj-goo" x="-10%" y="-20%" width="120%" height="160%">
        <feGaussianBlur in="SourceGraphic" stdDeviation="1.7" result="b" />
        <feColorMatrix in="b" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" />
      </filter>
      <linearGradient id="jj-gloss" x1="0" y1="0.15" x2="0" y2="0.75">
        <stop offset="0" stop-color="#fff" stop-opacity="0.75" />
        <stop offset="0.5" stop-color="#fff" stop-opacity="0" />
      </linearGradient>
    </defs>
    ${logoLayer('#ff2a55', true, [false, false, true], [[42, 12], [150, 9], [306, 10]])}
    ${logoLayer('#0088ff', false, [true, false, false], [[214, 11]])}
    ${logoLayer('#ffbe00', false, [false, true, false], [[256, 13]])}
    <g class="lg-gloss" opacity="0.55">
      <text class="lg-word w1" x="14" y="80" textLength="166" lengthAdjust="spacingAndGlyphs" fill="url(#jj-gloss)">Jelly</text>
      <text class="lg-word w2" x="198" y="80" textLength="118" lengthAdjust="spacingAndGlyphs" fill="url(#jj-gloss)">Jar</text>
    </g>
  </svg>
</h1>`;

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

export interface MenuHandlers {
  /** Resume the saved run (only when there is one). */
  onContinue?: () => void;
  /** Start a fresh run (always at Level 1) at this speed. */
  onNewGame: (s: Settings) => void;
  onChange: (s: Settings) => void;
  onVersus?: () => void;
}

type View = 'home' | 'new' | 'settings' | 'scores' | 'help';

const SPEED_NAME = { low: 'Low', med: 'Med', hi: 'Hi' } as const;
const esc = (t: string) => t.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const ICON = {
  trophy: '<svg viewBox="0 0 24 24"><path d="M7 4h10v3a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 12v4M8 20h8M9 20l1-4h4l1 4"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.5M12 17h.01"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

/** True if this one-time flag was already set; sets it. */
function seenOnce(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return true;
    localStorage.setItem(key, '1');
  } catch {
    /* storage blocked */
  }
  return false;
}

function sheetHead(title: string): string {
  return `<div class="sheet-head"><button class="icon-btn" data-go="home" aria-label="Back">${ICON.back}</button><h2>${title}</h2><span></span></div>`;
}

const SWITCHES: { key: Toggle; label: string; hint: string }[] = [
  { key: 'music', label: 'Music', hint: '' },
  { key: 'sound', label: 'Sound effects', hint: '' },
  { key: 'haptics', label: 'Vibration', hint: 'Phones only' },
  { key: 'ghost', label: 'Landing preview', hint: 'Outline where the Drop will land' },
  { key: 'holdDrop', label: 'Hold to drop faster', hint: 'Keep your finger still on the screen and the Drop speeds down' },
  { key: 'buttons', label: 'On-screen buttons', hint: 'A d-pad instead of drag to move' },
];

function scoreRow(e: ScoreEntry, i: number): string {
  const d = new Date(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `<li><span class="rk">${i + 1}</span><span class="who"><b>${esc(displayName(e.name))}</b><small>Level ${e.level + 1} · ${SPEED_NAME[e.speed]} · ${d}</small></span><span class="pts">${e.score.toLocaleString()}</span><button class="icon-btn" data-share="${i}" aria-label="Share this score">${ICON.share}</button></li>`;
}

async function doShare(e: ScoreEntry): Promise<void> {
  const r = await shareScore(e);
  if (r === 'copied') toast('Score copied: paste it anywhere to share', 3);
  else if (r === 'failed') toast("Couldn't share from here", 2.5);
}

export function showMenu(settings: Settings, run: RunSave | null, h: MenuHandlers, start: View = 'home'): void {
  const s = settings;
  const render = (view: View) => {
    if (view === 'home') {
      const name = loadName();
      const best = bestScore();
      const go = run
        ? `<span class="b-main">Continue</span><span class="b-sub">Level ${run.level + 1} · ${stageInfo(run.level).theme.name}${run.banked ? ` · ${run.banked.toLocaleString()} pts` : ''}</span>`
        : `<span class="b-main">Play</span><span class="b-sub">Level 1 · ${stageInfo(0).theme.name} · ${SPEED_NAME[s.speed]}</span>`;
      show(`
        <div class="home">
          ${TITLE}
          <p class="tagline">Match 4 to pop every Jelly.</p>
          <button class="me-chip" data-go="settings">
            <span class="avatar"></span>
            <span class="pname">${name ? `Hi, ${esc(name)}` : 'Add your name'}</span>
            ${best ? `<span class="pbest">Best ${best.toLocaleString()}</span>` : ''}
          </button>
          <button class="btn primary big" id="go">${go}</button>
          <div class="row2">
            <button class="btn" data-go="new">New game</button>
            ${h.onVersus ? '<button class="btn versus" id="versus">With a friend</button>' : ''}
          </div>
          <nav class="iconbar">
            <button data-go="scores">${ICON.trophy}<span>Scores</span></button>
            <button data-go="settings">${ICON.gear}<span>Settings</span></button>
            <button data-go="help">${ICON.help}<span>How to play</span></button>
          </nav>
          <div class="version">Jelly Jar version ${APP_VERSION}</div>
        </div>
      `);
      panel.querySelector('#go')!.addEventListener('click', () => {
        saveSettings(s);
        hideOverlay();
        if (run && h.onContinue) h.onContinue();
        else h.onNewGame(s);
      });
      panel.querySelector('#versus')?.addEventListener('click', () => {
        saveSettings(s);
        h.onVersus?.();
      });
    } else if (view === 'new') {
      show(`
        ${sheetHead('New game')}
        <div class="field">
          <label><span>Drop speed</span></label>
          <div class="seg" id="speed">
            ${(['low', 'med', 'hi'] as const).map((v) => `<button data-v="${v}" class="${v === s.speed ? 'on' : ''}">${SPEED_NAME[v]}</button>`).join('')}
          </div>
        </div>
        <p class="note">Every run starts at Level 1 and lasts until the jar overflows.${run ? ` Your saved run (Level ${run.level + 1}) will be replaced.` : ''}</p>
        <button class="btn primary" id="start">Start</button>
        <button class="btn" data-go="home">Back</button>
      `);
      panel.querySelectorAll<HTMLButtonElement>('#speed button').forEach((b) =>
        b.addEventListener('click', () => {
          s.speed = b.dataset.v as SpeedSetting;
          panel.querySelectorAll('#speed button').forEach((o) => o.classList.toggle('on', o === b));
        }),
      );
      panel.querySelector('#start')!.addEventListener('click', () => {
        saveSettings(s);
        hideOverlay();
        h.onNewGame(s);
      });
    } else if (view === 'settings') {
      const newStyle = !seenOnce('jellyjar.seen.mstyle');
      show(`
        ${sheetHead('Settings')}
        <div class="field">
          <label for="pname"><span>Your name</span><span class="hint">Shown on your scores</span></label>
          <input id="pname" class="text" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="Player" value="${esc(loadName())}" />
        </div>
        <div class="field">
          <label><span>Music style ${newStyle ? '<em class="new-pill">New</em>' : ''}</span><span class="hint">Fever is faster and bouncier</span></label>
          <div class="seg seg2" id="mstyle">
            <button data-v="original" class="${s.fever ? '' : 'on'}" aria-pressed="${!s.fever}">Original</button>
            <button data-v="fever" class="${s.fever ? 'on' : ''}" aria-pressed="${s.fever}">Fever</button>
          </div>
        </div>
        <div class="switches">
          ${SWITCHES.map(
            (t) => `<button class="switch-row" data-t="${t.key}" role="switch" aria-checked="${s[t.key]}"><span class="sw-text"><b>${t.label}</b>${t.hint ? `<small>${t.hint}</small>` : ''}</span><span class="switch ${s[t.key] ? 'on' : ''}"><i></i></span></button>`,
          ).join('')}
        </div>
        <button class="btn primary" data-go="home">Done</button>
      `);
      panel.querySelectorAll<HTMLButtonElement>('#mstyle button').forEach((b) =>
        b.addEventListener('click', () => {
          s.fever = b.dataset.v === 'fever';
          panel.querySelectorAll<HTMLButtonElement>('#mstyle button').forEach((o) => {
            o.classList.toggle('on', o === b);
            o.setAttribute('aria-pressed', String(o === b));
          });
          saveSettings(s);
          h.onChange(s);
        }),
      );
      const input = panel.querySelector<HTMLInputElement>('#pname')!;
      input.addEventListener('input', () => saveName(input.value));
      input.addEventListener('change', () => (input.value = cleanName(input.value)));
      panel.querySelectorAll<HTMLButtonElement>('.switch-row').forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.t as Toggle;
          s[k] = !s[k];
          b.setAttribute('aria-checked', String(s[k]));
          const sw = b.querySelector('.switch')!;
          sw.classList.toggle('on', s[k]);
          sw.classList.remove('flip');
          void (sw as HTMLElement).offsetWidth;
          sw.classList.add('flip');
          saveSettings(s);
          h.onChange(s);
        }),
      );
    } else if (view === 'scores') {
      const list = loadScores();
      show(`
        ${sheetHead('Your scores')}
        ${
          list.length
            ? `<ol class="scores">${list.map(scoreRow).join('')}</ol><p class="note">Saved on this device. Tap ${ICON.share} to send a score to a friend.</p>`
            : '<p class="note empty">No scores yet. Finish a run and it lands here.</p>'
        }
        <button class="btn" data-go="home">Back</button>
      `);
      panel.querySelectorAll<HTMLButtonElement>('[data-share]').forEach((b) =>
        b.addEventListener('click', () => void doShare(list[Number(b.dataset.share)])),
      );
    } else {
      show(`
        ${sheetHead('How to play')}
        <div class="help">
          <p><b>Goal:</b> line up 4 of a color, across or down, to pop them. Pop every Jelly to clear the jar.</p>
          <p><b>Touch:</b> drag anywhere to slide the Drop · tap to turn it · hold ⤓ to drop it fast (or switch on Hold to drop faster in Settings, then just keep your finger still). Or switch on On-screen buttons in Settings.</p>
          <p><b>Keys:</b> ← → move · ↑ or X turn · Z turn back · ↓ faster · Space drop · P pause.</p>
          <p><b>Sugar Rush:</b> popping Jellies and making chains fills the candy meter in the jar's top-left corner. When it's full, tap it (or press R): for 30 seconds, <b>3 in a row pops instead of 4</b>, the Drop falls slower and every pop scores double. Tip: line up some 3s first. They all pop on your next landing during the Rush. The meter carries over to the next level.</p>
          <p><b>Toon Blobs</b> (Level 5 and up): a chain of 2 earns a colorless Toon Blob, which parachutes into the lowest column. It counts as <b>any color</b>: get <b>2 of a color</b> in a straight line with it (it makes the 3rd), or 3 of a color (2 in a Sugar Rush) touching any side of it, and it goes off: <b>Boom-Boom</b> blasts the 3×3 around it, <b>Zap-Zany</b> zaps its whole row and its whole column in a lightning cross, <b>Slick-O</b> magics away up to 4 Jellies of that color. Up to two per level, one at a time: once the first goes off, your next chain earns a different one.</p>
          <p><b>Music:</b> pick Original or Fever (faster and bouncier) under Music style in Settings, or tap Fever music on the pause screen.</p>
          <p><b>Chains:</b> pieces that fall after a pop and make another match score a chain. In a friend match, pops send junk to the others.</p>
        </div>
        <button class="btn" data-go="home">Got it</button>
      `);
    }
    panel.querySelectorAll<HTMLElement>('[data-go]').forEach((el) =>
      el.addEventListener('click', () => {
        if (el.id !== 'go') render(el.dataset.go as View);
      }),
    );
  };
  render(start);
}

export interface RunResult {
  won: boolean;
  /** The player ended the run from the pause screen (rather than overflowing). */
  quit?: boolean;
  levelScore: number;
  /** Score of the whole run so far, this level included. */
  total: number;
  next: string | null;
  /** The run as a score entry (for sharing). */
  entry: ScoreEntry;
  /** Finished runs only: the entry's rank on the score board (0 if it missed the top 10). */
  rank?: number;
}

export function showResult(r: RunResult, onPrimary: () => void, onMenu: () => void): void {
  const finished = r.rank !== undefined;
  const needName = finished && !loadName();
  show(`
    <h1 class="${r.won ? 'win' : 'loss'}">${r.won ? 'Jar cleared!' : r.quit ? 'Run ended' : 'Jar overflowed'}</h1>
    <div class="result-score"><small>${r.won ? 'Run total' : 'Final score'}</small><b>${r.total.toLocaleString()}</b></div>
    <p>${r.won ? `This level ${r.levelScore.toLocaleString()}` : `Run over at Level ${r.entry.level + 1}${r.rank ? (r.rank === 1 ? ' · New best on this device!' : ` · #${r.rank} on your scores`) : ''}`}${r.next ? `<br><span class="next-up">Next: ${r.next}</span>` : ''}</p>
    ${needName ? `<div class="field"><label for="rname"><span>Your name for the scores</span></label><input id="rname" class="text" type="text" maxlength="${NAME_MAX}" placeholder="Player" autocomplete="nickname" /></div>` : ''}
    <button class="btn primary" id="primary">${r.won ? 'Next level' : 'New run from Level 1'}</button>
    <div class="row2">
      <button class="btn" id="menu">Menu</button>
      <button class="btn" id="share">${ICON.share} Share</button>
    </div>
  `);
  const entry = r.entry;
  const nameInput = panel.querySelector<HTMLInputElement>('#rname');
  nameInput?.addEventListener('input', () => {
    saveName(nameInput.value);
    entry.name = cleanName(nameInput.value);
    if (finished) renameScore(entry.date, nameInput.value);
  });
  panel.querySelector('#primary')!.addEventListener('click', () => {
    hideOverlay();
    onPrimary();
  });
  panel.querySelector('#menu')!.addEventListener('click', onMenu);
  panel.querySelector('#share')!.addEventListener('click', () => void doShare({ ...entry, name: loadName() || entry.name }));
}

export { addScore };

/**
 * Shown the first time the Sugar Rush meter fills. Kept to one idea (3 pops instead of 4) and one action,
 * and it drifts in gently, a line at a time. The game is paused meanwhile.
 */
export function showRushIntro(onGotIt: () => void, onUseNow: () => void, touch: boolean): void {
  const j = (c: string) => `<span class="ri-j" style="--c:${c}"></span>`;
  show(`
    <h1 class="rush-title ri-in" style="--d:0">Sugar Rush!</h1>
    <p class="rush-lead ri-in" style="--d:1">Instead of 4, you only need <b>3</b> to pop the blobs.</p>
    <div class="rush-demo ri-in" style="--d:2">
      <div class="ri-row hot">${j('#ff2a55').repeat(3)}<span class="ri-pop">pop!</span></div>
    </div>
    <p class="rush-sub ri-in" style="--d:3">It lasts 30 seconds. ${touch ? 'Tap' : 'Click (or press <b>R</b>)'} the pink candy button at the top left whenever you're ready.</p>
    <div class="ri-in" style="--d:4">
      <button class="btn primary" id="rush-now">Rush now!</button>
      <button class="btn" id="rush-later">Save it for later</button>
    </div>
  `);
  overlay.classList.add('soft');
  panel.querySelector('#rush-now')!.addEventListener('click', () => {
    hideOverlay();
    onUseNow();
  });
  panel.querySelector('#rush-later')!.addEventListener('click', () => {
    hideOverlay();
    onGotIt();
  });
}

/** First time on Level 5: meet the three Toon Blobs. `img` holds a picture of each. */
export function showToonIntro(img: Record<'boom' | 'zap' | 'slick', string>, onGo: () => void): void {
  const card = (k: 'boom' | 'zap' | 'slick', name: string, what: string, i: number) =>
    `<div class="toon-card ri-in" style="--d:${2 + i}"><img src="${img[k]}" alt="" class="toon-pic" style="--i:${i}" /><div><b>${name}</b><span>${what}</span></div></div>`;
  show(`
    <h1 class="toon-title ri-in" style="--d:0">Meet the Toon Blobs!</h1>
    <p class="rush-lead ri-in" style="--d:1">Land a <b>chain</b> to earn a Toon Blob, up to two per level, never the same one twice in a row. It counts as <b>any color</b>: get <b>2 of a color</b> in a line with it and it makes 3 to set it off!</p>
    <div class="toon-cards">
      ${card('boom', 'Boom-Boom', 'Blasts everything in the 3×3 around it.', 0)}
      ${card('zap', 'Zap-Zany', 'Zaps its whole row and its whole column in a lightning cross.', 1)}
      ${card('slick', 'Slick-O', 'Magics away up to 4 Jellies of the color that set it off, lowest first.', 2)}
    </div>
    <div class="ri-in" style="--d:5"><button class="btn primary" id="toon-go">Let's pop!</button></div>
  `);
  overlay.classList.add('soft');
  panel.querySelector('#toon-go')!.addEventListener('click', () => {
    hideOverlay();
    onGo();
  });
}

export function showPause(settings: Settings, onResume: () => void, onMenu: () => void, onChange: (s: Settings) => void): void {
  show(`
    <h1>Paused</h1>
    <p>&nbsp;</p>
    ${togglesHtml(settings)}
    <button class="btn primary" id="resume">Resume</button>
    <button class="btn" id="menu">End run</button>
    <p class="note">Ending the run saves your score. The next run starts at Level 1.</p>
  `);
  bindToggles(settings, onChange);
  panel.querySelector('#resume')!.addEventListener('click', () => {
    hideOverlay();
    onResume();
  });
  // two taps, so a stray tap can't end the run
  const end = panel.querySelector<HTMLButtonElement>('#menu')!;
  end.addEventListener('click', () => {
    if (end.dataset.armed) return onMenu();
    end.dataset.armed = '1';
    end.classList.add('danger');
    end.textContent = 'Tap again to end your run';
  });
}
