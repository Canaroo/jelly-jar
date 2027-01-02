import { bindHowTo, howToHtml } from './howto';
import { POINTS_SEEN, pointsHtml, type PointsInfo } from './points';
import { boingLetter, hideHomeHint, homeHint, menuBackdrop } from './menubg';
import { ALL_STAGES, JOURNEY, KITCHEN, SHAKE_MIN_POPS, stageLabelOf, type SpeedSetting, type ToonKind } from '@jelly/core';
import { stageInfo } from './stages';
import { APP_VERSION } from '../update';
import { reducedMotion } from '../tuning';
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
  checkpoints,
  journeyStars,
  kitchenStars,
  nextKitchen,
  loadJourney,
  nextStage,
  type RunSave,
  type ScoreEntry,
} from './profile';

/** The checkpoint last picked to start Endless from (this session). */
let lastStart = 0;
import { toast } from './toast';
import { celebrate, podiumHtml, type Place } from './podium';
import { badgeChip, championShown, rainbowEarned, type ChampKind } from './champion';
import { beatenAlerts, endlessAlertFor, endlessKey, stageRank, takeRevenge } from '../net/beaten';
import { flushPosts, flushStageBests, leaderboardOn, placeOf, renamePost, stageBoard, topScores, type Period, type StageRow, type WorldRow } from '../net/leaderboard';
import { C } from '../tokens';
import { icon, jelly, jellySwitch, speedJelly, WEAR, type IconName } from './icons';
import { stageLabel } from './awayCard';
import { mountInstall } from './install';


const overlay = document.getElementById('overlay')!;
export const panel = document.getElementById('panel')!;

export interface Settings {
  level: number;
  speed: SpeedSetting;
  music: boolean;
  sound: boolean;
  /** The Jellies' and Toon Blobs' little voices (part of Sound; this turns just the voices off). */
  voices: boolean;
  haptics: boolean;
  ghost: boolean;
  /** On-screen controller buttons instead of finger-follow gestures. */
  buttons: boolean;
  /** 3.32+: the Sugar Rush and Drop buttons in a tray under the jar (the jar is drawn a bit smaller), not its top corners. */
  dock: boolean;
  /** Finger-follow: holding a finger still makes the Drop fall fast (soft drop). Off by default. */
  holdDrop: boolean;
  /** Finger-follow: a quick flick straight down, as its own stroke, drops the Drop (2.6+). On by default. */
  flickDrop: boolean;
  /** Music style: false = Original (default), true = Fever. */
  fever: boolean;
  /** Post finished runs to the world leaderboard (when the game has one). */
  worldScores: boolean;
  /** 3.33+: the Rainbow Legend's jar, its rim shifting through the rainbow (only once that title is earned). */
  rainbowJar: boolean;
}

type Toggle = 'music' | 'sound' | 'voices' | 'haptics' | 'ghost' | 'holdDrop' | 'flickDrop' | 'buttons' | 'dock' | 'fever' | 'worldScores' | 'rainbowJar';
/**
 * Every on/off option, defined once (2.9+): Settings lists them all with their hints; the pause screen shows the
 * ones you'd change mid-game (`pause`) as chips, under the same names.
 */
const OPTIONS: { key: Toggle; label: string; hint: string; pause: boolean; ic: IconName; c: string }[] = [
  { key: 'music', label: 'Music', hint: '', pause: true, ic: 'note', c: C.pink },
  { key: 'fever', label: 'Fever music', hint: 'Faster and wilder', pause: true, ic: 'flame', c: C.orange66 },
  { key: 'sound', label: 'Sound effects', hint: '', pause: true, ic: 'speaker', c: C.mint },
  { key: 'voices', label: 'Voices', hint: 'Squeaks and cheers', pause: true, ic: 'voice', c: C.gold },
  { key: 'haptics', label: 'Vibration', hint: 'Phones only', pause: true, ic: 'buzz', c: C.blue },
  { key: 'ghost', label: 'Landing preview', hint: 'See where it lands', pause: true, ic: 'ghost', c: C.red },
  { key: 'flickDrop', label: 'Flick to drop', hint: 'Lift, then flick straight down', pause: true, ic: 'flick', c: C.red },
  { key: 'holdDrop', label: 'Hold to drop', hint: 'Hold still: it drops to your finger', pause: true, ic: 'hold', c: C.blue77 },
  { key: 'buttons', label: 'On-screen buttons', hint: 'A d-pad instead of dragging', pause: true, ic: 'pad', c: C.plum80 },
  { key: 'dock', label: 'Buttons under the jar', hint: 'Rush and Drop in thumb reach; the jar shrinks a little', pause: true, ic: 'hand', c: C.pink },
  { key: 'rainbowJar', label: 'Rainbow jar', hint: 'Your Rainbow Legend prize', pause: false, ic: 'rainbow', c: C.pink },
  { key: 'worldScores', label: 'World scores', hint: 'Put your runs on the world boards', pause: false, ic: 'globe', c: C.blue },
];
const TOGGLES = OPTIONS.filter((o) => o.pause);

const KEY = 'jellyjar.settings';
const DEFAULTS: Settings = { level: 0, speed: 'med', music: true, sound: true, voices: true, haptics: true, ghost: false, buttons: false, dock: false, holdDrop: false, flickDrop: true, fever: false, worldScores: true, rainbowJar: true };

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

/** The overlay's exit (3.9+): it fades and shrinks away for this long before it's gone, instead of vanishing. */
export const OVERLAY_CLOSE_MS = 160;
let closing: number | null = null;

export function hideOverlay(): void {
  if (overlay.classList.contains('hidden') || closing !== null) return;
  if (reducedMotion?.matches) {
    overlay.classList.add('hidden');
    return;
  }
  // taps go straight through while it fades (style.css: .closing), so the game is live from the first frame
  overlay.classList.add('closing');
  closing = window.setTimeout(() => {
    closing = null;
    overlay.classList.remove('closing');
    overlay.classList.add('hidden');
  }, OVERLAY_CLOSE_MS);
}

/** A menu or card is up (one that is fading out doesn't count). */
export function overlayUp(): boolean {
  return !overlay.classList.contains('hidden') && closing === null;
}

/** A card that slides up from the bottom on phones (3.0): menus and pause. */
export function showSheet(html: string): void {
  show(html);
  overlay.classList.add('sheet');
}

export function show(html: string): void {
  if (closing !== null) {
    // a new card while the last one is still fading out: it takes over at once
    clearTimeout(closing);
    closing = null;
  }
  overlay.classList.remove('soft', 'menu', 'sheet', 'closing');
  panel.classList.remove('home-panel');
  panel.innerHTML = html;
  overlay.classList.remove('hidden');
}

/**
 * The logo (1.30): crisp, chunky cartoon letters, each its own jelly. Ink outline, a drop shadow, a gloss on
 * top, a cheeky tilt and a drip or two, in the three Jelly colors. Every letter is its own element, so it
 * can drop in on load, squash and spring when tapped, and get knocked about by falling Drops.
 */
const LOGO: [string, string, number, boolean][] = [
  // letter, color, tilt (deg), drip
  ['J', C.red, -6, false],
  ['e', C.yellow, 4, true],
  ['l', C.blue, -3, false],
  ['l', C.red, 5, false],
  ['y', C.yellow, -4, false],
  ['J', C.blue, 5, false],
  ['a', C.red, -5, true],
  ['r', C.yellow, 6, false],
];
function logoHtml(): string {
  const lt = ([ch, c, r, drip]: (typeof LOGO)[number], i: number) =>
    `<span class="lt" style="--c:${c};--r:${r}deg;--i:${i}"><span class="lt-in" data-l="${ch}">${ch}</span>${drip ? '<i class="lt-drip"></i>' : ''}</span>`;
  return `<h1 class="logo jj2" aria-label="Jelly Jar"><span class="lw" aria-hidden="true">${LOGO.slice(0, 5).map(lt).join('')}</span><span class="lw" aria-hidden="true">${LOGO.slice(5).map((l, i) => lt(l, i + 5)).join('')}</span></h1>`;
}
export const TITLE = logoHtml();
/** The letters drop in only the first time home shows. */
let logoIntroDone = false;

function togglesHtml(s: Settings): string {
  return `<div class="toggles">${TOGGLES.map(
    (t) => `<button data-t="${t.key}" class="tg ${s[t.key] ? 'on' : ''}" aria-pressed="${s[t.key]}">${icon(t.ic)}<span class="tg-name">${t.label}</span>${jellySwitch(t.c)}</button>`,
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
  /** A new Endless run, from Level 1 or a checkpoint (0-based start level). */
  onNewGame: (s: Settings, start?: number) => void;
  onChange: (s: Settings) => void;
  onVersus?: () => void;
  /** Open the Journey map (2.0+: the main Play button). */
  onJourney?: () => void;
  /** The Candy Kitchen Journey's map (4.4+). */
  onKitchen?: () => void;
  /** Its stages someone passed you on. */
  beatenKitchen?: () => number;
  /** Play a short sample of a music style (null: stop the sample). */
  onPreview?: (style: 'original' | 'fever' | null) => void;
  /** A Drop in the menu backdrop was tapped and popped. */
  onPop?: () => void;
  /** A Drop bounced off a title letter. */
  onBump?: () => void;
  /** Every 10th popped Drop. */
  onParty?: () => void;
  /** A title letter was tapped. */
  onBoing?: () => void;
  /** Journey stages where someone passed your best (2.7+): a ☠ badge on the Journey button. */
  beaten?: () => number;
  /** Endless boards where you were pushed down from the top 10 (2.8+): a ☠ badge on the Endless button. */
  beatenEndless?: () => number;
  /** Open a Journey stage's sheet on the map (3.1+: from the Scores hub). */
  onStage?: (index: number) => void;
  /** Open the Practice Jar (3.17+), from Settings or How to play (leaving it comes back there). */
  onPractice?: (from: 'settings' | 'help') => void;
}

type View = 'home' | 'modes' | 'new' | 'settings' | 'scores' | 'help';
type Track = 'original' | 'fever' | 'off';

const SPEED_NAME = { low: 'Slow', med: 'Medium', hi: 'Fast' } as const;
const esc = (t: string) => t.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const ICON = {
  trophy: '<svg viewBox="0 0 24 24"><path d="M7 4h10v3a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 12v4M8 20h8M9 20l1-4h4l1 4"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  help: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.5M12 17h.01"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};


/** A sheet's title: a sticker tab on its top edge (3.0). Closing is the big button at the bottom. */
/** The way into the Practice Jar (3.17+): a card in Settings (under the controls) and on How to play. */
function practiceCard(title: string, sub: string): string {
  return `<button class="practice-card" id="go-practice">${icon('hand')}<span class="sw-text"><b>${title}</b><small>${sub}</small></span><span class="pc-go" aria-hidden="true">›</span></button>`;
}

function sheetHead(title: string): string {
  return `<h1 class="tab">${title}</h1>`;
}

const SWITCHES = () => OPTIONS.filter((o) => (o.key !== 'worldScores' || leaderboardOn()) && (o.key !== 'rainbowJar' || rainbowEarned()));

function scoreRow(e: ScoreEntry, i: number): string {
  const d = new Date(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `<li><span class="rk">${i + 1}</span><span class="who"><b>${esc(displayName(e.name))}</b><small><span>Level ${e.level + 1}${e.start ? ` (from ${e.start + 1})` : ''}</span><span>${SPEED_NAME[e.speed]}</span><span>${d}</span></small></span><span class="pts">${e.score.toLocaleString()}</span><button class="icon-btn" data-share="${i}" aria-label="Share this score">${icon('share')}</button></li>`;
}

async function doShare(e: ScoreEntry): Promise<void> {
  const r = await shareScore(e);
  if (r === 'copied') toast('Score copied: paste it anywhere to share', 3);
  else if (r === 'failed') toast("Couldn't share from here", 2.5);
}

let scoresTab: 'world' | 'mine' = 'world';
/** The Scores hub's mode (3.1+): Journey first, since it's the main mode. */
let scoresMode: 'journey' | 'kitchen' | 'endless' = 'journey';

/**
 * The Scores hub's Journey tab (3.1+): your stars, then every stage you've cleared with its stars, your best and
 * your world place (as last read). Stages someone passed you on come first, each one tap from its stage sheet.
 */
function journeyPane(stages = JOURNEY, where = 'Journey'): string {
  const jp = loadJourney();
  const played = stages.filter((st) => jp[st.id]);
  if (!played.length) return `<p class="note empty">Clear your first ${where} stage and it lands here.</p>`;
  const beaten = new Map(beatenAlerts().map((a) => [a.stage, a]));
  const stars = played.reduce((n, st) => n + jp[st.id].stars, 0);
  const order = [...played.filter((st) => beaten.has(st.id)), ...played.filter((st) => !beaten.has(st.id))];
  const rows = order
    .map((st) => {
      const b = jp[st.id];
      const a = beaten.get(st.id);
      const rank = a ? a.after : leaderboardOn() ? stageRank(st.id) : null;
      const st3 = [0, 1, 2].map((i) => `<span class="${i < b.stars ? 'on' : ''}">${icon('star')}</span>`).join('');
      const where = a
        ? `<small class="js-beat">${esc(a.rival)} passed you${a.crown ? ' for #1' : ''}</small>`
        : `<small>${stageLabel(st.id).name}</small>`;
      return `<li class="${a ? 'beat' : ''}"><button data-stage="${st.index}" aria-label="Stage ${st.label}: open it on the map">${a ? jelly(C.red, 'patch', '', 'js-bj') : `<span class="js-id">${st.label}</span>`}<span class="who"><b>${a ? `Stage ${st.label}` : fmtN(b.score)}</b>${where}</span><span class="js-stars">${st3}</span><span class="js-rank">${rank ? `${icon('globe')}#${rank}` : ''}</span></button></li>`;
    })
    .join('');
  return `<div class="js-sum"><span class="ic-stars">${icon('star')}</span><b>${stars}</b> of ${stages.length * 3} stars<span class="js-dot"></span><b>${played.length}</b> of ${stages.length} stages</div><ol class="scores jscores">${rows}</ol><p class="note">Tap a stage to play it. World places are from your last look at each board.</p>`;
}
const board: { period: Period; speed: SpeedSetting | null } = { period: 'week', speed: null };

function worldRow(r: WorldRow, i: number): string {
  return `<li class="${r.mine ? 'me' : ''}"><span class="rk">${i + 1}</span><span class="who"><b>${esc(r.name)}${r.mine ? ' <i class="you">you</i>' : ''}</b><small>Level ${r.level + 1}${r.start ? ` (from ${r.start + 1})` : ''}</small></span><span class="pts">${r.score.toLocaleString()}</span></li>`;
}

/** Above a world board you were pushed down on (2.8+): who did it and what wins your place back. */
function beatenNote(speed: SpeedSetting, period: Period): string {
  const a = endlessAlertFor(speed, period);
  if (!a) return '';
  const goal = a.crown ? 'take back #1' : `get back to #${a.before}`;
  return `<div class="sb-beaten">${jelly(C.red, 'patch', '', 'jb-skull')}<span><b>${esc(a.rival)}</b> passed your ${a.my.toLocaleString()} with <b>${a.rivalScore.toLocaleString()}</b>${a.more ? ` (+${a.more} more)` : ''}.<br>Score <b>${(a.rivalScore + 1).toLocaleString()}</b> to ${goal}!</span></div>`;
}

/** The World tab: this week / all time, one board per speed (opens on the speed you play). */
function worldPane(pane: HTMLElement, mySpeed: SpeedSetting): void {
  board.speed ??= mySpeed;
  const speed = board.speed;
  pane.innerHTML = `
    <div class="board-filters">
      <div class="seg seg2 board-period">${(['week', 'all'] as const).map((p) => `<button data-period="${p}" class="${board.period === p ? 'on' : ''}">${p === 'week' ? 'This week' : 'All time'}</button>`).join('')}</div>
      <div class="seg board-speed">${(['low', 'med', 'hi'] as const).map((sp) => `<button data-speed="${sp}" class="${speed === sp ? 'on' : ''}" aria-label="${SPEED_NAME[sp]}">${speedJelly(sp)}<small>${SPEED_NAME[sp]}</small></button>`).join('')}</div>
    </div>
    <div class="board-beaten">${beatenNote(speed, board.period)}</div>
    <div class="board-list"><p class="note">Loading…</p></div>`;
  pane.querySelectorAll<HTMLButtonElement>('[data-period]').forEach((b) => b.addEventListener('click', () => ((board.period = b.dataset.period as Period), worldPane(pane, mySpeed))));
  pane.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.addEventListener('click', () => ((board.speed = b.dataset.speed as SpeedSetting), worldPane(pane, mySpeed))));
  const listEl = pane.querySelector<HTMLElement>('.board-list')!;
  const want = `${board.period}/${speed}`;
  void flushPosts()
    .catch(() => [])
    .then(() => topScores(speed, board.period))
    .then((rows) => {
      if (!listEl.isConnected || want !== `${board.period}/${board.speed}`) return;
      pane.querySelector('.board-beaten')!.innerHTML = beatenNote(speed, board.period); // the read may have changed it
      listEl.innerHTML = (rows.length
        ? `${podiumHtml(rows.slice(0, 3))}${rows.length > 3 ? `<ol class="scores world" start="4">${rows.slice(3).map((r, i) => worldRow(r, i + 3)).join('')}</ol>` : ''}<p class="note">${board.period === 'week' ? `This week’s top 50 at ${SPEED_NAME[speed]} speed. Fresh every Monday!` : `The all-time top 50 at ${SPEED_NAME[speed]} speed.`}</p>`
        : `<p class="note empty">No ${SPEED_NAME[speed]} scores ${board.period === 'week' ? 'this week ' : ''}yet. Finish a run to be the first!</p>`);
    })
    .catch(() => {
      if (listEl.isConnected) listEl.innerHTML = '<p class="note empty">Can\u2019t reach the world scores. Online again soon?</p>';
    });
}

export function showMenu(settings: Settings, run: RunSave | null, h: MenuHandlers, start: View = 'home'): void {
  const s = settings;
  let previewing = false;
  const render = (view: View) => {
    if (previewing) {
      h.onPreview?.(null);
      previewing = false;
    }
    if (view === 'home') {
      const name = loadName();
      const best = bestScore();
      // 3.17+: Play opens the mode picker, so its badge counts both modes' beaten boards
      const go = h.onJourney
        ? `<span class="b-main">Play</span><span class="b-sub">Journey, Kitchen or Endless</span>`
        : run
          ? `<span class="b-main">Continue</span><span class="b-sub">Level ${run.level + 1}, ${stageInfo(run.level).theme.name}</span>`
          : `<span class="b-main">Play</span><span class="b-sub">Pick your speed and music</span>`;
      const nBeaten = h.onJourney ? (h.beaten?.() ?? 0) + (h.beatenKitchen?.() ?? 0) + (h.beatenEndless?.() ?? 0) : 0;
      show(`
        <div class="home">
          <button class="me-chip" data-go="settings">
            <span class="avatar"></span>
            <span class="pname">${name ? `Hi, ${esc(name)}` : 'Add your name'}</span>${badgeChip()}
            ${best ? `<span class="pbest">Best ${best.toLocaleString()}</span>` : ''}
          </button>
          <div class="home-hero">
            ${TITLE}
            <p class="tagline">Match 4 to pop every Jelly.</p>
          </div>
          <div class="home-actions">
            <button class="btn primary big" id="go">${go}${nBeaten ? `<span class="aw-badge" aria-label="${nBeaten} beaten scores">${jelly(C.red, 'patch', '', 'aw-bj')}${nBeaten}</span>` : ''}</button>
            ${h.onVersus ? '<button class="btn versus big2" id="versus"><span class="b-main">Versus</span><span class="b-sub">Race up to 3 friends</span></button>' : ''}
          </div>
          <div class="install-slot" id="install-slot" hidden></div>
          <nav class="iconbar">
            <button data-go="scores">${ICON.trophy}<span>Scores</span></button>
            <button data-go="settings">${ICON.gear}<span>Settings</span></button>
            <button data-go="help">${ICON.help}<span>How to play</span></button>
          </nav>
        </div>
      `);
      const endlessGo = () => {
        if (!(run && h.onContinue)) return render('new'); // a new run always starts by picking speed and music
        saveSettings(s);
        hideOverlay();
        h.onContinue();
      };
      panel.querySelector('#go')!.addEventListener('click', () => (h.onJourney ? render('modes') : endlessGo()));
      mountInstall(panel.querySelector<HTMLElement>('#install-slot')!);
      // the title is a toy: tap a letter and it boings; the first time, the letters drop in
      const logo = panel.querySelector<HTMLElement>('.jj2')!;
      if (!logoIntroDone) {
        logoIntroDone = true;
        logo.classList.add('intro');
        setTimeout(() => logo.classList.remove('intro'), 1600);
      }
      logo.querySelectorAll('.lt').forEach((el) =>
        el.addEventListener('pointerdown', () => {
          boingLetter(el, true);
          h.onBoing?.();
        }),
      );
      panel.querySelector('#versus')?.addEventListener('click', () => {
        saveSettings(s);
        h.onVersus?.();
      });
    } else if (view === 'modes') {
      // 3.17: Play asks which way to play, and says what each one is (Endless used to look like a side button)
      const jp = loadJourney();
      const started = JOURNEY.some((st) => jp[st.id]);
      const cooking = KITCHEN.some((st) => jp[st.id]);
      const kStars = kitchenStars(jp);
      const kSub = `${cooking ? `Next up: stage ${ALL_STAGES[nextKitchen(jp)].label}` : 'New! Start at stage K1-1'}${kStars ? ` · ${icon('star', 'b-star')}${kStars}/${KITCHEN.length * 3}` : ''}`;
      const js = ALL_STAGES[nextStage(jp)];
      const jStars = journeyStars(jp);
      const best = bestScore();
      const badge = (n: number, what: string) =>
        n ? `<span class="aw-badge" aria-label="${n} ${what}">${jelly(C.red, 'patch', '', 'aw-bj')}${n}</span>` : '';
      const jSub = `${started ? `Next up: stage ${js.label}` : 'Start at stage 1-1'}${jStars ? ` · ${icon('star', 'b-star')}${jStars}/${JOURNEY.length * 3}` : ''}`;
      const eSub = run
        ? `Carry on: Level ${run.level + 1}, ${stageInfo(run.level).theme.name}${runPoints(run) ? ` · ${runPoints(run).toLocaleString()}` : ''}`
        : best
          ? `Your best: ${best.toLocaleString()}`
          : 'Pick your speed and music';
      show(`
        ${sheetHead('Pick a mode')}
        <div class="mode-pick">
          <button class="mode-big mb-j" id="mb-j">
            ${!started && !cooking && !run && !best ? '<span class="mb-tag">Start here</span>' : ''}
            <span class="mb-top"><span class="mb-ico">${icon('map')}</span><span><b>Journey${badge(h.beaten?.() ?? 0, 'beaten stages')}</b><small>${jSub}</small></span></span>
            <span class="mb-what">${JOURNEY.length} hand-made stages. Each one has a goal and a Drop par. Clear it to earn up to 3 stars and unlock the next.</span>
            <span class="mb-chips"><i>Puzzles</i><i>Stars</i><i>Play at your pace</i></span>
          </button>
          <button class="mode-big mb-k" id="mb-k">
            <span class="mb-top"><span class="mb-ico">${icon('chef')}</span><span><b>Candy Kitchen Journey${badge(h.beatenKitchen?.() ?? 0, 'beaten stages')}</b><small>${kSub}</small></span></span>
            <span class="mb-what">${KITCHEN.length} stages of cooking. Match to make candy, merge it bigger, and let it gobble up the Jellies.</span>
            <span class="mb-chips"><i>Merge</i><i>Roll</i><i>Shake</i></span>
          </button>
          <button class="mode-big mb-e" id="mb-e">
            <span class="mb-top"><span class="mb-ico">${icon('flame')}</span><span><b>Endless${badge(h.beatenEndless?.() ?? 0, 'beaten boards')}</b><small>${eSub}</small></span></span>
            <span class="mb-what">One long run, jar after jar. It keeps getting faster until your jar fills up. Score big for the world leaderboard.</span>
            <span class="mb-chips"><i>High score</i><i>World ranks</i><i>Save &amp; resume</i></span>
          </button>
          ${run ? '<button class="linkbtn" data-go="new">Start a new Endless run</button>' : ''}
        </div>
        <button class="btn" data-go="home">Back</button>
      `);
      panel.querySelector('#mb-j')!.addEventListener('click', () => {
        saveSettings(s);
        h.onJourney?.();
      });
      panel.querySelector('#mb-k')!.addEventListener('click', () => {
        saveSettings(s);
        h.onKitchen?.();
      });
      panel.querySelector('#mb-e')!.addEventListener('click', () => {
        if (!(run && h.onContinue)) return render('new'); // a new run always starts by picking speed and music
        saveSettings(s);
        hideOverlay();
        h.onContinue();
      });
    } else if (view === 'new') {
      // what's chosen here: the current speed, and the music (Original, Fever or Off)
      let music: Track = !s.music ? 'off' : s.fever ? 'fever' : 'original';
      // Endless checkpoints: Level 1 (the default: the full run scores the most), or the first level of any lap reached
      const starts = checkpoints();
      let startAt = starts.includes(lastStart) ? lastStart : 0;
      const startSub = () => (startAt ? `Level ${startAt + 1}, lap ${stageInfo(startAt).lap}` : `Level 1, ${stageInfo(0).theme.name}`);
      const pickBtn = (group: string, v: string, on: boolean, icon: string, label: string, sub: string) =>
        `<button class="pick${on ? ' on' : ''}" data-g="${group}" data-v="${v}" aria-pressed="${on}"><span class="pk-ico">${icon}</span><b>${label}</b><small>${sub}</small></button>`;
      show(`
        ${sheetHead('Get ready!')}
        <div class="setup">
          <h3>Speed</h3>
          <div class="picks">
            ${pickBtn('speed', 'low', s.speed === 'low', speedJelly('low'), 'Slow', 'Easy does it')}
            ${pickBtn('speed', 'med', s.speed === 'med', speedJelly('med'), 'Medium', 'Just right')}
            ${pickBtn('speed', 'hi', s.speed === 'hi', speedJelly('hi'), 'Fast', 'Hold on!')}
          </div>
          <h3>Music <span class="hint">tap to hear it</span></h3>
          <div class="picks">
            ${pickBtn('music', 'original', music === 'original', jelly(C.pink, 'awake', WEAR.phones), 'Original', 'Bouncy &amp; chill')}
            ${pickBtn('music', 'fever', music === 'fever', icon('flame'), 'Fever', 'Fast &amp; wild')}
            ${pickBtn('music', 'off', music === 'off', icon('mute'), 'Off', 'Just sounds')}
          </div>
          ${
            starts.length > 1
              ? `<h3>Start at <span class="hint">skipped levels score 0</span></h3>
          <div class="picks starts">${starts.map((l) => pickBtn('start', String(l), l === startAt, icon(l ? 'flag' : 'start'), `Level ${l + 1}`, l ? `Lap ${stageInfo(l).lap}` : 'From the top')).join('')}</div>`
              : ''
          }
        </div>
        ${run ? `<p class="note" id="replace-note">This replaces your saved run (Level ${run.level + 1}).</p>` : ''}
        <button class="btn primary big" id="start"><span class="b-main">Let's go!</span><span class="b-sub" id="start-sub">${startSub()}</span></button>
        <button class="btn" data-go="${h.onJourney ? 'modes' : 'home'}">Back</button>
      `);
      panel.querySelectorAll<HTMLButtonElement>('.pick').forEach((b) =>
        b.addEventListener('click', () => {
          const g = b.dataset.g!;
          panel.querySelectorAll<HTMLButtonElement>(`.pick[data-g="${g}"]`).forEach((o) => {
            o.classList.toggle('on', o === b);
            o.setAttribute('aria-pressed', String(o === b));
          });
          if (g === 'speed') s.speed = b.dataset.v as SpeedSetting;
          else if (g === 'start') {
            startAt = Number(b.dataset.v);
            lastStart = startAt;
            panel.querySelector('#start-sub')!.textContent = startSub();
          } else {
            music = b.dataset.v as Track;
            h.onPreview?.(music === 'off' ? null : music);
            previewing = music !== 'off';
          }
          b.classList.remove('flip');
          void b.offsetWidth;
          b.classList.add('flip');
        }),
      );
      panel.querySelector('#start')!.addEventListener('click', () => {
        s.music = music !== 'off';
        if (music !== 'off') s.fever = music === 'fever';
        if (previewing) h.onPreview?.(null);
        previewing = false;
        saveSettings(s);
        hideOverlay();
        h.onNewGame(s, startAt);
      });
    } else if (view === 'settings') {
      show(`
        ${sheetHead('Settings')}
        <div class="field">
          <label for="pname"><span>Your name</span><span class="hint">On your scores</span></label>
          <input id="pname" class="text" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" placeholder="Player" value="${esc(loadName())}" />
        </div>
        <div class="switches">
          ${SWITCHES().map(
            (t) =>
              `<button class="switch-row ${s[t.key] ? 'on' : ''}" data-t="${t.key}" role="switch" aria-checked="${s[t.key]}">${icon(t.ic)}<span class="sw-text"><b>${t.label}</b>${t.hint ? `<small>${t.hint}</small>` : ''}</span>${jellySwitch(t.c)}</button>` +
              // 3.17+: right under the controls, a way to feel them before a real game
              (t.key === 'buttons' && h.onPractice ? practiceCard('Try these in the Practice Jar', 'No score, no game over. Flip them and feel the difference.') : ''),
          ).join('')}
        </div>
        <button class="btn primary" data-go="home">Done</button>
        <div class="version">Jelly Jar version ${APP_VERSION}</div>
      `);
      panel.querySelector('#go-practice')?.addEventListener('click', () => {
        saveSettings(s);
        hideOverlay();
        h.onPractice?.('settings');
      });
      const input = panel.querySelector<HTMLInputElement>('#pname')!;
      input.addEventListener('input', () => saveName(input.value));
      input.addEventListener('change', () => (input.value = cleanName(input.value)));
      panel.querySelectorAll<HTMLButtonElement>('.switch-row').forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.t as Toggle;
          s[k] = !s[k];
          b.setAttribute('aria-checked', String(s[k]));
          b.classList.toggle('on', s[k]);
          b.classList.remove('flip');
          void b.offsetWidth; // restart the wake-up wobble
          b.classList.add('flip');
          saveSettings(s);
          h.onChange(s);
        }),
      );
    } else if (view === 'scores') {
      // 3.1+: a hub, Journey and Endless (it used to be Endless only, and didn't say so)
      const list = loadScores();
      const local = list.length
        ? `<ol class="scores">${list.map(scoreRow).join('')}</ol><p class="note">Kept on this phone. Tap ${icon('share')} to show off.</p>`
        : '<p class="note empty">Nothing here yet. Finish an Endless run and it lands here!</p>';
      const hasJ = !!h.onJourney;
      if (!hasJ) scoresMode = 'endless';
      const nBeat = h.beaten?.() ?? 0;
      const nBeatK = h.beatenKitchen?.() ?? 0;
      const nBeatE = h.beatenEndless?.() ?? 0;
      const badge = (n: number) => (n ? `<span class="seg-badge" aria-label="${n} beaten">${jelly(C.red, 'patch', '', 'seg-bj')}${n}</span>` : '');
      show(`
        ${sheetHead('Scores')}
        ${hasJ ? `<div class="seg seg3 tabs modes"><button data-mode="journey">Journey${badge(nBeat)}</button><button data-mode="kitchen">Kitchen${badge(nBeatK)}</button><button data-mode="endless">Endless${badge(nBeatE)}</button></div>` : ''}
        <div id="mode-pane" class="scores-hub"></div>
        <button class="btn" data-go="home">Back</button>
      `);
      const modePane = panel.querySelector<HTMLElement>('#mode-pane')!;
      const bindShare = (el: HTMLElement) => el.querySelectorAll<HTMLButtonElement>('[data-share]').forEach((b) => b.addEventListener('click', () => void doShare(list[Number(b.dataset.share)])));
      const showMode = () => {
        panel.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === scoresMode));
        if (scoresMode !== 'endless') {
          modePane.innerHTML = scoresMode === 'kitchen' ? journeyPane(KITCHEN, 'Candy Kitchen') : journeyPane();
          modePane.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((b) =>
            b.addEventListener('click', () => {
              saveSettings(s);
              h.onStage?.(Number(b.dataset.stage));
            }),
          );
          return;
        }
        if (!leaderboardOn()) {
          modePane.innerHTML = local;
          return bindShare(modePane);
        }
        modePane.innerHTML = `<div class="seg seg2 tabs sub"><button data-tab="world">World</button><button data-tab="mine">This phone</button></div><div id="board-pane"></div>`;
        const pane = modePane.querySelector<HTMLElement>('#board-pane')!;
        const tabs = modePane.querySelectorAll<HTMLButtonElement>('[data-tab]');
        const showTab = () => {
          tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === scoresTab));
          if (scoresTab === 'mine') {
            pane.innerHTML = local;
            bindShare(pane);
          } else worldPane(pane, s.speed);
        };
        tabs.forEach((b) =>
          b.addEventListener('click', () => {
            scoresTab = b.dataset.tab as 'world' | 'mine';
            showTab();
          }),
        );
        showTab();
      };
      panel.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) =>
        b.addEventListener('click', () => {
          scoresMode = b.dataset.mode as typeof scoresMode;
          showMode();
        }),
      );
      showMode();
    } else {
      show(`
        ${sheetHead('How to play')}
        ${howToHtml(matchMedia('(pointer: coarse)').matches)}
        <button class="btn" id="cx-done">Back</button>
        ${h.onPractice ? practiceCard('Practice Jar', 'Try sliding, turning and every way to drop. No score, no game over.') : ''}
        <h2 class="pt-head">How points work</h2>
        ${pointsHtml({ mult: null, par: null, toons: true })}
      `);
      panel.querySelector('#go-practice')?.addEventListener('click', () => {
        saveSettings(s);
        hideOverlay();
        h.onPractice?.('help');
      });
      // Skip goes back home; on the last panel the button is "Let's play!" and starts the game like Play does
      bindHowTo(panel, panel.querySelector<HTMLButtonElement>('#cx-done')!, () => render('home'), () => {
        saveSettings(s);
        hideOverlay();
        if (run && h.onContinue) h.onContinue();
        else h.onNewGame(s);
      });
    }
    // every menu view sits on the full-screen candy backdrop; home has no card at all
    overlay.classList.add('menu');
    overlay.classList.toggle('sheet', view !== 'home');
    overlay.scrollTop = 0; // 3.19: a scrolled-down How to play used to leave home shifted up (home can't scroll back)
    const bg = menuBackdrop({ pop: h.onPop, bump: h.onBump, party: h.onParty });
    if (bg.parentElement !== overlay) overlay.prepend(bg);
    panel.classList.toggle('home-panel', view === 'home');
    if (view === 'home') homeHint();
    else hideHomeHint();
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
  /** Finished runs going on the world leaderboard: the post's id. */
  postId?: string | null;
  /** A cleared level's efficiency bonus (2.0+). */
  bonus?: LevelBonus | null;
  /** On an overflow: how many of the level's Jellies were popped (3.1+). */
  popped?: Popped | null;
  /** The first clear ever (3.1+): offer How points work here, once, now there's a score to wonder about. */
  points?: PointsInfo | null;
}

/** The one-time "How points work" link on the first cleared result card; marks it offered. */
function pointsLink(p: PointsInfo | null | undefined): string {
  if (!p) return '';
  try {
    localStorage.setItem(POINTS_SEEN, '1');
  } catch {
    /* fine */
  }
  return `<button class="linkbtn rpoints" id="rpoints">${icon('book')}How points work</button>`;
}

/** How far a lost level got: `n` of its `of` Jellies popped. */
export interface Popped {
  n: number;
  of: number;
}
/** "Nearly": one Jelly left, or at most an eighth of them (4 of 32). */
const nearly = (p: Popped) => p.of - p.n <= Math.max(1, Math.round(p.of / 8));
/**
 * A loss shows real progress (3.1+): "You popped 18 of 32 Jellies" with a little bar, and "So close!" only when
 * it was. Seeing how far you got is what makes Retry tempting.
 */
function poppedHtml(p: Popped | null | undefined): string {
  if (!p || p.of <= 0) return '';
  const k = Math.max(0, Math.min(1, p.n / p.of));
  return `<div class="rpopped${nearly(p) ? ' near' : ''}"><span>You popped <b>${fmtN(p.n)} of ${fmtN(p.of)}</b> Jellies</span><i class="rp-bar"><i style="width:${(k * 100).toFixed(1)}%"></i></i></div>`;
}
/** The line under a lost level's progress. */
function lossLine(p: Popped | null | undefined): string {
  if (!p || p.of <= 0) return 'Same jar, same Drops. Have another go!';
  if (nearly(p)) return `<b>So close!</b> ${p.of - p.n === 1 ? 'One Jelly' : `${p.of - p.n} Jellies`} to go. Same jar, same Drops.`;
  if (p.n * 2 >= p.of) return 'Over halfway! Same jar, same Drops. Have another go!';
  return 'Same jar, same Drops. Have another go!';
}

/** The efficiency bonus of a cleared level: Drops under par, and a clean jar. */
export interface LevelBonus {
  speedBonus: number;
  cleanBonus: number;
  under: number;
  /** The level's par, the Drops used, and what each Drop under par was worth (2.5+: shown on the card). */
  par?: number;
  drops?: number;
  per?: number;
  /** 3.5+: this level's Rush ×2 extra and Sugar Crash total (with its pops and Rushes), and a full meter left unused
   * ('saved' in Endless, where it carries over; 'unused' in Journey). */
  rushExtra?: number;
  crashBonus?: number;
  crashPops?: number;
  crashes?: number;
  rushLeft?: 'saved' | 'unused';
}

/** "Jellies 8,400 · 12 under par +480 · Clean jar +500", under a cleared level's score. */
/**
 * The result card tallies itself (2.3+): each line counts up in turn (popping, under par, clean jar), the big
 * number climbs with them, and anything waiting (the stars) comes after. A tap on the card finishes it at once.
 */
interface TallyRow {
  label: string;
  value: number;
  cls?: string;
  /** A small line under the label (the par sum). */
  sub?: string;
}
const fmtN = (v: number) => v.toLocaleString('en-US');
/** A row of little drawn stars (3.0), e.g. for "41 more for ★★". */
const starIcons = (n: number) => `<span class="ic-stars">${icon('star').repeat(n)}</span>`;
/** A result star: drawn, and filled in by CSS when won. */
const STAR = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2.5 L17.3 10 L25 10.6 L19 15.6 L21 23.5 L14 19 L7 23.5 L9 15.6 L3 10.6 L10.7 10Z"/></svg>';
function tallyRows(score: number, b: LevelBonus | null | undefined): TallyRow[] {
  if (!b || (!b.speedBonus && !b.cleanBonus && !b.par && !b.rushExtra && !b.crashBonus)) return [];
  const rush = b.rushExtra ?? 0;
  const crash = b.crashBonus ?? 0;
  const rows: TallyRow[] = [{ label: 'Popping', value: score - b.speedBonus - b.cleanBonus - rush - crash }];
  // 3.5+: what the Rush and its Crash were worth this level, so players can see whether they timed it well
  if (rush) rows.push({ label: 'Sugar Rush ×2', value: rush, cls: 'rush' });
  if (crash) {
    const pops = `${fmtN(b.crashPops ?? 0)} ${b.crashPops === 1 ? 'pop' : 'pops'}`;
    rows.push({ label: 'Sugar Crash', value: crash, cls: 'crash', sub: (b.crashes ?? 1) > 1 ? `${b.crashes} Rushes, ${pops}` : pops });
  }
  if (!rush && !crash && b.rushLeft)
    rows.push({ label: 'Sugar Rush', value: 0, cls: 'rush idle', sub: b.rushLeft === 'saved' ? 'Ready, saved for the next level' : 'Ready, not used' });
  if (b.par) {
    // the par sum, spelled out: the number to beat, the Drops used, and what the gap was worth
    const drops = b.drops ?? b.par - b.under;
    const sum = `Par <i>${fmtN(b.par)}</i>, you used <i>${fmtN(drops)}</i>`;
    if (b.under > 0) {
      const capped = b.per && b.speedBonus < b.under * b.per;
      rows.push({ label: `${fmtN(b.under)} ${b.under === 1 ? 'Drop' : 'Drops'} to spare`, value: b.speedBonus, cls: 'par', sub: `${sum}${b.per ? `, ${fmtN(b.per)} each${capped ? ' (max)' : ''}` : ''}` });
    } else rows.push({ label: b.under === 0 ? 'Right on par' : `${fmtN(-b.under)} over par`, value: 0, cls: 'par over', sub: `${sum}, no bonus` });
  }
  if (b.cleanBonus) rows.push({ label: 'Clean jar', value: b.cleanBonus, cls: 'clean' });
  return rows;
}
const tallyHtml = (rows: TallyRow[]) =>
  rows.length
    ? `<div class="rtally">${rows.map((r) => `<div class="trow ${r.cls ?? ''}"><span>${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</span><b>+0</b></div>`).join('')}</div>`
    : '';
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs the tally; returns when (in seconds from now) it's done. `onTick` for the tick sound, `onLine` as a line lands. */
function runTally(rows: TallyRow[], total: HTMLElement, from: number, to: number, onTick?: (k: number) => void, onLine?: (i: number) => void): number {
  const els = [...panel.querySelectorAll<HTMLElement>('.rtally .trow')];
  const PER = 0.5;
  const GAP = 0.12;
  const START = 0.25;
  const dur = rows.length ? START + rows.length * (PER + GAP) : 0.7;
  const fmt = (v: number) => v.toLocaleString();
  const finish = () => {
    els.forEach((el, i) => {
      el.classList.add('in', 'done');
      el.querySelector('b')!.textContent = `+${fmt(rows[i].value)}`;
    });
    total.textContent = fmt(to);
    total.classList.add('landed');
  };
  if (reduceMotion()) {
    finish();
    return 0;
  }
  total.textContent = fmt(from);
  const t0 = performance.now();
  let stopped = false;
  let lastTick = -1;
  const landed = new Set<number>();
  const frame = () => {
    if (stopped || !total.isConnected) return;
    const t = (performance.now() - t0) / 1000;
    if (t >= dur) {
      finish();
      return;
    }
    const k = Math.min(1, t / dur);
    total.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - k) ** 2)));
    els.forEach((el, i) => {
      const a = (t - START - i * (PER + GAP)) / PER;
      if (a <= 0) return;
      el.classList.add('in');
      const v = Math.round(rows[i].value * Math.min(1, 1 - (1 - Math.min(1, a)) ** 3));
      el.querySelector('b')!.textContent = `+${fmt(v)}`;
      if (a >= 1 && !landed.has(i)) {
        landed.add(i);
        el.classList.add('done');
        onLine?.(i);
      }
    });
    const tick = Math.floor(t / 0.1);
    if (tick !== lastTick) {
      lastTick = tick;
      onTick?.(k);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // a tap anywhere on the card: the whole tally at once
  panel.addEventListener(
    'pointerdown',
    () => {
      if (stopped) return;
      stopped = true;
      finish();
    },
    { once: true },
  );
  return dur;
}

export function showResult(r: RunResult, onPrimary: () => void, onMenu: () => void, onPrize?: (place: Place) => void, onTally?: { tick: (k: number) => void; line: (i: number) => void }, onRevenge?: () => void): void {
  const finished = r.rank !== undefined;
  const needName = finished && !loadName();
  show(`
    <h1 class="tab ${r.won ? 'win' : 'loss'}">${r.won ? 'Jar cleared!' : r.quit ? 'Run over' : 'Overflow!'}</h1>
    <div class="result-score"><small>${r.won ? 'Run total' : 'Final score'}</small><b>${r.total.toLocaleString()}</b></div>
    ${r.won ? tallyHtml(tallyRows(r.levelScore, r.bonus)) + pointsLink(r.points) : r.quit ? '' : poppedHtml(r.popped)}
    <p>${r.won ? `This level: ${r.levelScore.toLocaleString()}` : `You reached Level ${r.entry.level + 1}.${r.rank ? (r.rank === 1 ? ' <b>A new best on this phone!</b>' : ` That’s #${r.rank} on your scores.`) : ''}`}${r.next ? `<br><span class="next-up">Next up: ${r.next}</span>` : ''}</p>
    ${needName ? `<div class="field"><label for="rname"><span>Your name, for the scores</span></label><input id="rname" class="text" type="text" maxlength="${NAME_MAX}" placeholder="Player" autocomplete="nickname" /></div>` : ''}
    ${r.postId ? `<p class="world-note" id="world-note">${needName ? 'Add a name and it goes on the world scores.' : 'Off to the world scores…'}</p>` : ''}
    <button class="btn primary" id="primary">${icon('play')}${r.won ? 'Next level' : 'New run'}</button>
    <div class="row2">
      <button class="btn" id="menu">Menu</button>
      <button class="btn" id="share">${icon('share')}Share</button>
    </div>
  `);
  {
    // the big number climbs: a cleared level's points pile onto the run so far; a finished run counts up whole
    const rows = r.won ? tallyRows(r.levelScore, r.bonus) : [];
    runTally(rows, panel.querySelector<HTMLElement>('.result-score b')!, r.won ? r.total - r.levelScore : 0, r.total, onTally?.tick, onTally?.line);
  }
  const entry = r.entry;
  const nameInput = panel.querySelector<HTMLInputElement>('#rname');
  nameInput?.addEventListener('input', () => {
    saveName(nameInput.value);
    entry.name = cleanName(nameInput.value);
    if (finished) renameScore(entry.date, nameInput.value);
    if (r.postId) renamePost(r.postId, entry.name);
  });
  // world scores: with a name already, post now and say where it landed; otherwise when the name's been typed
  const postId = r.postId;
  if (postId && !needName) {
    const note = panel.querySelector<HTMLElement>('#world-note')!;
    void flushPosts()
      .then((ids) => (ids.includes(postId) ? placeOf(postId, entry.speed) : null))
      .then((p) => {
        if (!note.isConnected) return;
        // reading the boards (placeOf) checked the beaten-score alerts: a place won back gets its cheer (2.8+)
        const rvAll = takeRevenge(endlessKey(entry.speed, 'all'));
        const rvWeek = takeRevenge(endlessKey(entry.speed, 'week'));
        const rv = rvAll ?? rvWeek;
        if (rv) {
          note.insertAdjacentHTML('beforebegin', `<div class="rr-revenge">${jelly(C.red, 'patch', '', 'rr-bj')}<span>Revenge! You took back ${rv.crown ? '#1' : 'your spot'} from ${esc(rv.rival)}${rvAll ? '' : ' this week'}</span></div>`);
          onRevenge?.();
        }
        const sp = SPEED_NAME[entry.speed];
        // a top-3 finish (this week or all time) gets its prize: the best of the two, all time if they tie
        const best = p && ([p.all, p.week].filter((n) => n >= 1 && n <= 3).sort((a, b) => a - b)[0] as Place | undefined);
        if (p && best) {
          const allTime = p.all === best;
          celebrate(note, best, `#${best} ${allTime ? 'of all time' : 'in the world this week'} on ${sp}${allTime && p.week && p.week !== best ? `, #${p.week} this week` : !allTime && p.all ? `, #${p.all} all time` : ''}`);
          onPrize?.(best);
          return;
        }
        note.textContent = !p
          ? 'Not posted yet. It\u2019ll try again later.'
          : p.week
            ? `#${p.week} in the world this week on ${sp}${p.all ? `, #${p.all} all time` : ''}!`
            : `On the world scores (${sp}).`;
        note.classList.toggle('top', !!p?.week);
      })
      .catch(() => note.isConnected && (note.textContent = 'Not posted yet. It\u2019ll try again later.'));
  }
  const leave = () => {
    if (postId && needName) void flushPosts();
  };
  panel.querySelector('#primary')!.addEventListener('click', () => {
    leave();
    hideOverlay();
    onPrimary();
  });
  panel.querySelector('#rpoints')?.addEventListener('click', () => showPoints(r.points!, () => showResult({ ...r, points: null }, onPrimary, onMenu, onPrize, onTally, onRevenge), 'Back', 'Your first clear'));
  panel.querySelector('#menu')!.addEventListener('click', () => {
    leave();
    onMenu();
  });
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
    <h1 class="tab rush-title ri-in" style="--d:0">Sugar Rush!</h1>
    <p class="rush-lead ri-in" style="--d:1">Instead of 4, you only need <b>3</b> to pop the blobs.</p>
    <div class="rush-demo ri-in" style="--d:2">
      <div class="ri-row hot">${j(C.red).repeat(3)}<span class="ri-pop">pop!</span></div>
    </div>
    <p class="rush-sub ri-in" style="--d:3">It lasts 30 seconds of play: the clock waits while things pop. When it ends, you get a <b>Sugar Crash</b> bonus that grows fast with everything it popped, so it’s worth most when the jar is crowded. ${touch ? 'Tap' : 'Click (or press <b>R</b>)'} the pink candy, ${document.body.classList.contains('dock') ? 'bottom' : 'top'} left, when you’re ready.</p>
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

/**
 * Shown the first time a Sugar Shake is earned (3.4+): what it does, with a before/after of a little jar. Before this
 * the only explanation was the badge's hover label, which phones never show. The game is paused meanwhile.
 */
export function showShakeIntro(onGotIt: () => void): void {
  const hue: Record<string, string> = { r: C.red, b: C.blue, y: C.yellow };
  // rows top to bottom; lower case a loose half, upper case a Jelly, '.' empty. The first two rows are the top half.
  const jar = (rows: string[], cls: string) =>
    `<div class="sk-jar ${cls}">${rows
      .map((r) =>
        [...r]
          .map((ch) =>
            ch === '.'
              ? '<span class="sk-c"></span>'
              : `<span class="sk-c ri-j${ch === ch.toUpperCase() ? ' sk-jl' : ''}" style="--c:${hue[ch.toLowerCase()]}"></span>`,
          )
          .join(''),
      )
      .join('')}</div>`;
  show(`
    <h1 class="tab shake-title ri-in" style="--d:0">Sugar Shake!</h1>
    <p class="rush-lead ri-in" style="--d:1">That Rush popped ${SHAKE_MIN_POPS}+, so you’ve earned a <b>Sugar Shake</b>.</p>
    <div class="sk-demo ri-in" style="--d:2" aria-hidden="true">
      <figure>${jar(['b.yr', 'rB.y', 'yrby', 'RbYr'], 'full')}<figcaption>Jar overflows…</figcaption></figure>
      <span class="sk-arrow">→</span>
      <figure>${jar(['....', '.B..', 'yrby', 'RbYr'], 'shaken')}<figcaption>Shake! Saved.</figcaption></figure>
    </div>
    <p class="rush-sub ri-in" style="--d:3">If your jar ever overflows, it melts the loose halves in the <b>top half</b> of the jar and saves your run. Jellies and Toon Blobs stay put. It rides on the lollipop from level to level. <b>One a run.</b></p>
    <div class="ri-in" style="--d:4"><button class="btn primary" id="shake-ok">Sweet!</button></div>
  `);
  overlay.classList.add('soft');
  panel.querySelector('#shake-ok')!.addEventListener('click', () => {
    hideOverlay();
    onGotIt();
  });
}

/** The lineup: each blob, its placard hint (a tease, never instructions) and its pose while it waits. */
const SUSPECTS: { k: ToonKind; name: string; hint: string }[] = [
  { k: 'boom', name: 'Boom-Boom', hint: 'Anger issues. Big ones.' },
  { k: 'zap', name: 'Zap-Zany', hint: 'Wanted in four directions.' },
  { k: 'slick', name: 'Ka-Poof', hint: 'Now you see \u2019em\u2026' },
  { k: 'squish', name: 'Squish-O', hint: 'No respect for personal space.' },
  { k: 'tick', name: 'Dizzy-Tick', hint: 'Always late. Somehow makes you early.' },
  { k: 'copy', name: 'Copy-Cat', hint: 'Identity theft is not a joke. It\u2019s a hobby.' },
];

/**
 * First time on Level 5: "Toons of Interest", a police lineup of all six blobs against a height chart. Each holds a
 * numbered placard and strikes its own pose; tapping one steps it forward under a flash bulb and reads its hint.
 * It teases rather than explains: players find out what each one does by setting it off.
 */
export function showToonIntro(img: Record<ToonKind, string>, onGo: () => void, onSnap?: () => void): void {
  const suspect = ({ k, name }: (typeof SUSPECTS)[number], i: number) =>
    `<button class="suspect ri-in s-${k}" data-i="${i}" style="--d:${1.4 + i * 0.45}" aria-label="${i + 1}: ${name}">
      <img src="${img[k]}" alt="" class="suspect-pic" />
      <span class="placard">${i + 1}</span>
    </button>`;
  show(`
    <h1 class="tab toon-title ri-in" style="--d:0">Toons of Interest</h1>
    <p class="rush-lead ri-in" style="--d:1">These six were last seen near your jar. Chains attract them.<br />Whatever you do, <b>don\u2019t line up 2 Jellies with them.</b></p>
    <div class="lineup">${SUSPECTS.map(suspect).join('')}</div>
    <div class="lineup-cap" aria-live="polite"><b>Tap a suspect.</b><span>&nbsp;</span></div>
    <div class="ri-in" style="--d:5"><button class="btn primary" id="toon-go">I didn\u2019t see nothin\u2019.</button></div>
  `);
  overlay.classList.add('soft');
  const lineup = panel.querySelector<HTMLElement>('.lineup')!;
  const cap = panel.querySelector<HTMLElement>('.lineup-cap')!;
  lineup.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLElement>('.suspect');
    if (!btn) return;
    const s = SUSPECTS[Number(btn.dataset.i)];
    for (const o of lineup.querySelectorAll('.suspect')) o.classList.toggle('picked', o === btn);
    cap.innerHTML = `<b>No. ${Number(btn.dataset.i) + 1}: ${s.name}</b><span>\u201c${s.hint}\u201d</span>`;
    lineup.classList.remove('flash');
    void lineup.offsetWidth; // restart the flash
    lineup.classList.add('flash');
    onSnap?.();
  });
  panel.querySelector('#toon-go')!.addEventListener('click', () => {
    hideOverlay();
    onGo();
  });
}

/** A saved run's score so far: banked levels plus the level saved mid-play. */
const runPoints = (run: RunSave) => run.banked + (run.game && typeof run.game.fields.score === 'number' ? run.game.fields.score : 0);

export function showPause(
  settings: Settings,
  onResume: () => void,
  onMenu: () => void,
  onChange: (s: Settings) => void,
  onSave?: () => void,
  points?: PointsInfo,
): void {
  show(`
    <h1 class="tab">Paused</h1>
    ${togglesHtml(settings)}
    <button class="btn primary" id="resume">${icon('play')}Resume</button>
    <div class="row2">${onSave ? `<button class="btn" id="save">${icon('save')}Save &amp; exit</button>` : ''}<button class="btn" id="menu">${icon('stop')}End run</button></div>
    ${points ? `<button class="btn pt-btn" id="ppoints">${icon('book')}How points work</button>` : ''}
    <p class="note">${onSave ? 'Save &amp; exit picks up right here next time. ' : ''}End run banks your score.</p>
  `);
  overlay.classList.add('sheet');
  bindToggles(settings, onChange);
  panel.querySelector('#ppoints')?.addEventListener('click', () => showPoints(points!, () => showPause(settings, onResume, onMenu, onChange, onSave, points), 'Back'));
  panel.querySelector('#save')?.addEventListener('click', () => onSave?.());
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
    end.textContent = 'Tap again to end it';
  });
}

// ------------------------------------------------------------------------------------------------ Journey

export interface StageResult {
  id: string;
  won: boolean;
  /** The player left from the pause screen. */
  quit?: boolean;
  /** Rainbow Ribbon's Drop Budget ran out (the jar didn't overflow). */
  outOfDrops?: boolean;
  score: number;
  stars: number;
  /** Stars this stage had before (0: first clear). */
  oldStars: number;
  newBest: boolean;
  best: number;
  targets: readonly [number, number];
  /** The stage after it, if it's open now ("4-1"), else null. */
  next: string | null;
  /** The best went on its way to the stage's world top 50. */
  posted: boolean;
  bonus?: LevelBonus | null;
  /** On an overflow: how many of the stage's Jellies were popped (3.1+). */
  popped?: Popped | null;
  points?: PointsInfo | null;
  /** This clear finished the Journey (or made it perfect): its party is due (3.24+). */
  champ?: ChampKind | null;
  /** Duet Hall (4.3+): which jar this was (0-based) of how many, and the jars before it. */
  duet?: { jar: number; of: number; before: number[] } | null;
  /** A Candy Kitchen stage (4.4+): how many of its orders were filled. */
  orders?: { done: number; of: number } | null;
  /** A Candy Kitchen stage: its par, and the Drops this run took (★★★ needs its score within par, 4.7+). */
  within?: { par: number; drops: number } | null;
  /** Offer the best-run outline (4.7+), and whether it's on. */
  bestRun?: boolean | null;
}

/**
 * Under a cleared stage's score, when it didn't earn all 3 stars (3.22+): both score targets, ★★ and ★★★, each with
 * how far this run's score got (a bar) and how many more points it needed, so the gap to each star is plain.
 * Before, only the next star's gap was shown, in one line.
 */
export function starGoalsHtml(score: number, targets: readonly [number, number], delay: number, par?: { par: number; drops: number } | null): string {
  const over = par ? Math.max(0, par.drops - par.par) : 0; // ★★★ in the Candy Kitchen takes its score within par (4.7+)
  const row = (stars: number, target: number, i: number) => {
    const late = stars === 3 && over > 0;
    const got = score >= target && !late;
    const pct = Math.min(100, Math.round((score / target) * 100));
    return `<div class="rg${got ? ' got' : ''}" style="--d:${(delay + i * 0.12).toFixed(2)}s">
      <span class="rg-k">${starIcons(stars)}</span><b>${target.toLocaleString()}</b>${stars === 3 && par ? `<span class="rg-par${late ? ' late' : ''}">in ${par.par} Drops: ${late ? `you took ${par.drops}` : `you took ${par.drops}, nice!`}</span>` : ''}
      <span class="rg-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
      <small>${got ? 'Got it!' : score >= target ? 'Score: got it!' : `${(target - score).toLocaleString()} more`}</small></div>`;
  };
  return `<div class="rgoals" aria-label="Score targets: ${targets[0].toLocaleString()} for 2 stars, ${targets[1].toLocaleString()} for 3 stars">${row(2, targets[0], 0)}${row(3, targets[1], 1)}</div>`;
}

/**
 * The result card for a Journey stage. On a loss Retry is the main button, one tap (fail fast, retry fast);
 * on a clear the next stage is, with Retry beside it for more stars.
 */
export function showStageResult(r: StageResult, h: { onNext: () => void; onRetry: () => void; onMap: () => void; onName?: (name: string) => void; onStar?: (i: number) => void; onTick?: (k: number) => void; onLine?: (i: number) => void; onRevenge?: () => void; onChamp?: () => void; onRedo?: (jar: number) => void; onBestRun?: (on: boolean) => void }): void {
  const needName = r.posted && !loadName();
  const du = r.duet;
  const J = 'ABC';
  // a Duet's score is all its jars: the ones before get a line each, then this one's own
  const before = du?.before.reduce((a, v) => a + v, 0) ?? 0;
  const rows = r.won ? [...(du?.before.map((v, i) => ({ label: `Jar ${J[i]}`, value: v, cls: 'djar' })) ?? []), ...tallyRows(r.score - before, r.bonus).map((x) => (r.orders && x.label === 'Popping' ? { ...x, label: 'Candy' } : x))] : [];
  // the stars stamp in once the score has counted up
  const tallyLen = reduceMotion() ? 0 : rows.length ? 0.25 + rows.length * 0.62 : 0.7;
  const starAt = (i: number) => tallyLen + 0.15 + i * 0.35;
  const starsHtml = [0, 1, 2].map((i) => `<span class="rstar${i < r.stars ? ' on' : ''}${i < r.stars && i >= r.oldStars ? ' new' : ''}" style="--d:${starAt(i)}s">${STAR}</span>`).join('');
  show(`
    <h1 class="tab ${r.won ? 'win' : 'loss'}">${r.won ? `Stage ${stageLabelOf(r.id)} cleared!` : r.quit ? `Stage ${stageLabelOf(r.id)}` : r.outOfDrops ? 'Out of Drops!' : du ? `Jar ${J[du.jar]} overflowed!` : 'Overflow!'}</h1>
    ${r.won ? `<div class="rstars" aria-label="${r.stars} of 3 stars">${starsHtml}</div>` : ''}
    <div class="result-score"><small>${r.won ? 'Score' : 'This try'}</small><b>${r.score.toLocaleString()}</b></div>
    ${r.won ? tallyHtml(rows) + pointsLink(r.points) : r.quit ? '' : poppedHtml(r.popped)}
    ${r.won && r.orders ? `<p>Bonus orders filled: <b>${r.orders.done} of ${r.orders.of}</b></p>` : ''}
    ${r.won && r.stars < 3 ? starGoalsHtml(r.score, r.targets, starAt(r.stars) + 0.2, r.within) : ''}
    <p>${r.won ? (r.newBest && r.oldStars ? '<b>New best on this stage!</b>' : r.oldStars ? `Your best: ${r.best.toLocaleString()}` : '<b>First clear!</b>') : r.quit ? 'Your stars are safe.' : r.outOfDrops ? `The Drop Budget ran out. ${lossLine(r.popped)}` : lossLine(r.popped)}</p>
    ${r.won && leaderboardOn() ? `<div class="rrank"><div class="rr-wait">${icon('globe')}Checking the world board…</div></div>` : ''}
    ${needName ? `<div class="field"><label for="rname"><span>Your name, for the world top 50</span></label><input id="rname" class="text" type="text" maxlength="${NAME_MAX}" placeholder="Player" autocomplete="nickname" /></div>` : ''}
    ${r.won && r.champ ? `<button class="btn next champ" id="rchamp">${icon('crown')}${{ champ: 'You finished the Journey!', gold: 'Perfect! Claim your gold badge', legend: 'Rainbow Legend! Claim your badge', prism: 'Every Rainbow star! Claim it', mirror: 'Mirror Master! Claim your badge', monarch: 'Every Mirror star! Claim it', duo: 'Dynamic Duo! Claim your badge', harmony: 'Every Duet star! Claim it', chef: 'Candy Chef! Claim your badge', maestro: 'Every Kitchen star! Claim it' }[r.champ]}</button>` : ''}
    ${typeof r.bestRun === 'boolean' ? `<button class="switch-row brun ${r.bestRun ? 'on' : ''}" id="rbrun" role="switch" aria-checked="${r.bestRun}">${icon('ghost')}<span class="sw-text"><b>Show my best run</b><small>An outline of where each Drop went</small></span>${jellySwitch(C.mint)}</button>` : ''}
    ${r.won && r.next ? `<button class="btn next" id="rnext">${icon('play')}Next: ${r.next}</button><div class="row2"><button class="btn" id="rretry">${icon('retry')}${du ? `Redo ${J[du.jar]}` : 'Retry'}</button><button class="btn" id="rmap">${icon('map')}Map</button></div>` : `<button class="btn primary" id="rretry">${icon('retry')}Retry ${du ? `Jar ${J[du.jar]}` : stageLabelOf(r.id)}</button><button class="btn" id="rmap">${icon('map')}Map</button>`}
    ${du && du.jar > 0 ? `<div class="row2">${Array.from({ length: du.jar }, (_, i) => `<button class="btn dredo-b" data-jar="${i}">${icon('gift')}Redo Jar ${J[i]}</button>`).join('')}</div><p class="note">Better gifts, or a better ${J[du.jar]}? Your best total is safe either way.</p>` : ''}
  `);
  panel.querySelectorAll<HTMLElement>('.dredo-b').forEach((b) =>
    b.addEventListener('click', () => {
      hideOverlay();
      h.onRedo?.(Number(b.dataset.jar));
    }),
  );
  const brun = panel.querySelector<HTMLElement>('#rbrun');
  brun?.addEventListener('click', () => {
    const on = brun.classList.toggle('on');
    brun.classList.remove('flip');
    void brun.offsetWidth; // restart the wobble
    brun.classList.add('flip');
    brun.setAttribute('aria-checked', String(on));
    h.onBestRun?.(on);
  });
  const nameInput = panel.querySelector<HTMLInputElement>('#rname');
  nameInput?.addEventListener('input', () => {
    saveName(nameInput.value);
    h.onName?.(cleanName(nameInput.value));
  });
  runTally(rows, panel.querySelector<HTMLElement>('.result-score b')!, 0, r.score, h.onTick, h.onLine);
  const rankEl = panel.querySelector<HTMLElement>('.rrank');
  if (rankEl) {
    // the new best goes up first (when it can), so the board read back is the one with this run on it
    // (a best still waiting for the player's name stays put: it goes up once they type one)
    (needName ? Promise.resolve([]) : flushStageBests())
      .catch(() => [])
      .then(() => stageBoard(r.id))
      .then((rows) => {
        if (!rankEl.isConnected) return;
        const rv = takeRevenge(r.id);
        rankEl.innerHTML = (rv ? `<div class="rr-revenge">${jelly(C.red, 'patch', '', 'rr-bj')}<span>Revenge! You took back ${rv.crown ? '#1' : 'your spot'} from ${esc(rv.rival)}</span></div>` : '') + rankHtml(r.score, rows);
        if (rv) h.onRevenge?.();
      })
      .catch(() => rankEl.isConnected && (rankEl.innerHTML = '<div class="rr-wait">Can’t reach the world board right now.</div>'));
  }
  if (r.won) for (let i = 0; i < r.stars; i++) setTimeout(() => panel.querySelector('.rstars') && h.onStar?.(i), starAt(i) * 1000 + 200);
  const champBtn = panel.querySelector<HTMLElement>('#rchamp');
  if (champBtn) {
    champBtn.addEventListener('click', () => h.onChamp?.());
    // the party starts by itself once the stars have stamped in (the button stays, to watch it again)
    setTimeout(() => champBtn.isConnected && !championShown() && h.onChamp?.(), (starAt(Math.max(0, r.stars - 1)) + 1.3) * 1000);
  }
  panel.querySelector('#rnext')?.addEventListener('click', () => {
    hideOverlay();
    h.onNext();
  });
  panel.querySelector('#rretry')!.addEventListener('click', () => {
    hideOverlay();
    h.onRetry();
  });
  panel.querySelector('#rpoints')?.addEventListener('click', () => showPoints(r.points!, () => showStageResult({ ...r, points: null }, h), 'Back', 'Your first clear'));
  panel.querySelector('#rmap')!.addEventListener('click', () => {
    hideOverlay();
    h.onMap();
  });
}

/**
 * Where this run lands on the stage's world board (2.5+): its place among everyone else's bests, the player just
 * above (and how far) and the one just below. Ranked against other players only, so a run that isn't your best
 * still gets its own place.
 */
export function rankHtml(score: number, rows: StageRow[]): string {
  const others = rows.filter((x) => !x.mine);
  if (!others.length) return `<div class="rr-head"><span class="rr-k">${icon('globe')}World</span><b>#1</b></div><div class="rr-solo">First on this stage’s world board!</div>`;
  const full = rows.length >= 50;
  const place = others.filter((x) => x.score > score).length + 1;
  const above = place > 1 ? others[place - 2] : null;
  const below = others[place - 1] ?? null;
  const stars = (n: number) => '★'.repeat(Math.max(1, Math.min(3, n)));
  const row = (x: StageRow, cls: string, note: string) =>
    `<div class="rr-row ${cls}"><span class="rr-arrow">${cls === 'up' ? '▲' : '▼'}</span><span class="rr-name">${esc(x.name)}</span><em>${stars(x.stars)}</em><i>${fmtN(x.score)}</i><small>${note}</small></div>`;
  if (full && place > 50) {
    const last = others[others.length - 1];
    return `<div class="rr-head"><span class="rr-k">${icon('globe')}World top 50</span><b>not yet</b></div><div class="rr-solo">${fmtN(last.score - score + 1)} more gets you on the board.</div>`;
  }
  const head = place === 1 ? `<b class="crown">${icon('crown')}#1</b>` : `<b>#${place}</b>`;
  const of = full ? 'in the top 50' : `of ${others.length + 1}`;
  return `<div class="rr-head"><span class="rr-k">${icon('globe')}World rank</span>${head}<span class="rr-of">${of}</span></div>
    ${above ? row(above, 'up', `${fmtN(above.score - score + 1)} to pass`) : '<div class="rr-solo top">You’re on top of the world!</div>'}
    ${below ? row(below, 'down', below.score === score ? 'tied with you' : `${fmtN(score - below.score)} behind`) : ''}`;
}

/** Pause, in a Journey stage: resume, start the stage over, or go back to the map. */
/** Paused in the Practice Jar (3.17+): the controls, a fresh jar, or leave. Nothing to lose here. */
export function showPracticePause(settings: Settings, onResume: () => void, onFresh: () => void, onLeave: () => void, onChange: (s: Settings) => void): void {
  show(`
    <h1 class="tab">Paused</h1>
    <p class="note">Practice Jar: nothing here counts.</p>
    ${togglesHtml(settings)}
    <button class="btn primary" id="resume">${icon('play')}Resume</button>
    <div class="row2"><button class="btn" id="pfresh">${icon('retry')}Fresh jar</button><button class="btn" id="pleave">${icon('stop')}Leave</button></div>
  `);
  overlay.classList.add('sheet');
  bindToggles(settings, onChange);
  panel.querySelector('#resume')!.addEventListener('click', () => {
    hideOverlay();
    onResume();
  });
  panel.querySelector('#pfresh')!.addEventListener('click', () => {
    hideOverlay();
    onFresh();
  });
  panel.querySelector('#pleave')!.addEventListener('click', () => {
    hideOverlay();
    onLeave();
  });
}

export function showStagePause(settings: Settings, id: string, onResume: () => void, onRetry: () => void, onMap: () => void, onChange: (s: Settings) => void, points?: PointsInfo, onGuide?: () => void): void {
  const st = ALL_STAGES.find((x) => x.id === id);
  show(`
    <h1 class="tab">Paused</h1>
    <div class="stage-id"><span class="sid-no">${stageLabelOf(id)}</span><span class="sid-text"><b>${stageLabel(id).name}</b>${st?.duet ? `<small>${st.duet.jars.length > 2 ? 'Trio' : 'Duet'}</small>` : st?.rainbow ? `<small>Rainbow stage</small>` : st?.mirrorOf !== undefined ? `<small>Mirror ${st.world + 1}</small>` : st?.kitchen ? `<small>Candy Kitchen</small>` : st?.twist ? `<small>Special stage</small>` : `<small>World ${st ? st.world + 1 : ''}</small>`}</span></div>
    ${togglesHtml(settings)}
    <button class="btn primary" id="resume">${icon('play')}Resume</button>
    <div class="row2"><button class="btn" id="pretry">${icon('retry')}Restart</button><button class="btn" id="pmap">${icon('map')}Map</button></div>
    ${points ? `<button class="btn pt-btn" id="ppoints">${icon('book')}How points work</button>` : onGuide ? `<button class="btn pt-btn" id="pguide">${icon('book')}How the Kitchen works</button>` : ''}
    <p class="note">Your stars are safe if you leave.</p>
  `);
  overlay.classList.add('sheet');
  bindToggles(settings, onChange);
  panel.querySelector('#pguide')?.addEventListener('click', () => onGuide!());
  panel.querySelector('#ppoints')?.addEventListener('click', () => showPoints(points!, () => showStagePause(settings, id, onResume, onRetry, onMap, onChange, points), 'Back'));
  panel.querySelector('#resume')!.addEventListener('click', () => {
    hideOverlay();
    onResume();
  });
  panel.querySelector('#pretry')!.addEventListener('click', () => {
    hideOverlay();
    onRetry();
  });
  panel.querySelector('#pmap')!.addEventListener('click', () => {
    hideOverlay();
    onMap();
  });
}

/** How points work, as its own card: from the pause screen ("Back"), from the stage card, or before a first level. */
export function showPoints(p: PointsInfo, onDone: () => void, label = 'Got it!', kicker = ''): void {
  show(`
    ${kicker ? `<p class="pt-kicker">${kicker}</p>` : ''}
    <h1 class="tab">How points work</h1>
    ${pointsHtml(p)}
    <button class="btn primary" id="ptok">${label}</button>
  `);
  panel.querySelector('#ptok')!.addEventListener('click', () => onDone());
}
