import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import '@fontsource/permanent-marker/latin-400.css';
import { Application, Graphics, Rectangle } from 'pixi.js';
import { CRASH_MAX_POPS, sugarCrashBase, DANGER_ROW, FINALE_FRAMES, PAR_CAP, PAR_POINTS, SPEEDS, FPS, Game, ALL_STAGES, duetOptions, jarName, journeyOptions, starsFor, RUSH_COOLDOWN_DROPS, RUSH_FRAMES, Rng, SHAKE_MIN_POPS, TOON_KINDS, TOON_MIN_LEVEL, VISIBLE_H, W, dropCells, toonBag, type ActiveDrop, type Cmd, type Color, type GameEvent, type JourneyStage, type SpeedSetting, type ToonKind } from '@jelly/core';
import { feast, kitchenOptions } from '@jelly/core';
import { PREVIEW } from './preview';
import { drawCandy, drawGrand } from './render/candy';
import { Tape, bestRunOn, hasBestRun, keepBestRun, loadBestRun, setBestRunOn, type BestRun } from './ui/bestRun';
import { SHAKE_JAR, ordersHtml, showKitchenGuide } from './ui/kitchen';
import { drawToon } from './render/toon';
import { ROUND_BREAK_MS, encodeBoard, winsNeeded, type RoomState, type ServerMsg } from '@jelly/protocol';
import { NATIVE, Net, hostedRelay, serverLabel, warmRelay } from './net/net';
import { reloadIfStale, reloading, startUpdateChecks } from './update';
import { hideTip, placeTip, tip } from './ui/tip';
import { toast } from './ui/toast';
import { flushPosts, flushStageBests, queuePost, queueStageBest, renameStageBests } from './net/leaderboard';
import { App as NativeApp } from '@capacitor/app';
import { FIRST_FLY, JarView } from './render/jar';
import { noteFrame, renderRes, resetFrames, watchResolution } from './render/resolution';
import { Keyboard } from './input/keyboard';
import { Touch } from './input/touch';
import { Buttons } from './input/buttons';
import { audio } from './audio/audio';
import { haptic, hapticChain, setHaptics } from './haptics';
import { installTunePanel } from './dev/tunePanel';
import { STAGES } from './dev/stages';
import { onTune } from './tuning';
import { showTheme } from './ui/backdrop';
import { hideStageCard, hurrySpecial, leaveStageCard, onPointsTap, showJourneyCard, showRoundCard, showSpecialCard, showStageCard, specialLeft } from './ui/stageCard';
import { COLOR_NAME, giftsFrom, loadDuet, noteTake, takesTotal, useBest, type Take } from './ui/duetStore';
import { showBetween } from './ui/duet';
import { hideJourney, playReveal, journeyShown, showJourney, stageAfter } from './ui/journey';
import { checkChampion, closeChampion, rainbowEarned, showChampion, type ChampKind } from './ui/champion';
import { beatenAlerts, checkBeaten, devAlert, endlessAlerts, markSeen, setBests, setEndlessSpeeds, unseen } from './net/beaten';
import { awayShown, hideAway, showAway } from './ui/awayCard';
import { lobbyClosed, rulesOf, rulesText, setLobbyError, showLeaveConfirm, showMatchOver, showRoom, showRoundOver, showVersusHome, updateNearby, type CardOptions } from './ui/lobby';
import { DUET_NAME, DUET_THEME, RAINBOW_THEME, THEMES, hexNum, stageInfo, stageTheme, stageThemeIndex } from './ui/stages';
import { hideOverlay, overlayUp, loadSettings, saveSettings, showMenu, showPause, showPoints, showPracticePause, showResult, showRushIntro, showShakeIntro, showStagePause, showStageResult, showToonIntro, type Settings } from './ui/screens';
import { POINTS_SEEN, pointsInfo, type PointsInfo } from './ui/points';
import { PLAYED_KEY, teach } from './ui/tipBudget';
import { PracticeBar, drillsFor, type Drill, type PracticeAct } from './ui/practice';
import { keepAwake } from './wakeLock';
import { SEASON, addScore, askToKeepData, checkpoints, displayName, loadName, loadRun, loadJourney, loadScores, noteReached, noteStage, saveRun, type RunSave, type ScoreEntry } from './ui/profile';

const STEP_MS = 1000 / FPS;
/** Endless: past the GDD's 20 levels the themes keep cycling and difficulty keeps (gently) rising. */
const LAST_LEVEL = 98;
/** Minimum intro, so the stage card can be read. */
const CARD_HOLD = 2.6;
/** A special stage's party card comes first (2.2+), this long unless tapped away. */
const SPECIAL_HOLD = 2.5; // 1.9 before 2.1: a little longer, so its "How points work" chip can be tapped

const arena = document.getElementById('arena')!;
const appEl = document.getElementById('app')!;
/**
 * The Practice Jar (3.17) in progress (null: not practicing): where it was opened from (leaving goes back there),
 * the drills this device gets, the drill on now (-1: free play) and how far along its goals are, and its speed.
 */
let practice: { from: 'settings' | 'help'; drills: Drill[]; drill: number; counts: number[]; speed: SpeedSetting; cheering: boolean; handGone: boolean } | null = null;
/** The control settings in force: a drill plays with its own (Flick off for the button drill, Hold on for the hold one…). */
function eff(): Settings {
  const f = practice && practice.drill >= 0 ? practice.drills[practice.drill].force : null;
  return f ? { ...settings, ...f } : settings;
}
const hud = {
  level: document.getElementById('hud-level')!,
  score: document.getElementById('hud-score')!,
  jellies: document.getElementById('hud-jellies')!,
};

// the display font is drawn into the canvas too (NEXT, word popups): have it ready first, but never wait long
await Promise.race([Promise.all(['400 16px Fredoka', '600 16px Fredoka', '700 16px Fredoka'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
if (PREVIEW) {
  // @ts-expect-error pixi ships no types for this entry
  await import('pixi.js/unsafe-eval'); // its page doesn't allow eval
}
const app = new Application();
await app.init({
  resizeTo: arena,
  backgroundAlpha: 0,
  antialias: true,
  resolution: renderRes(), // 3.31+: up to 3×, stepping back to 2× if it costs too much (render/resolution.ts)
  autoDensity: true,
});
arena.appendChild(app.canvas);
// 3.8+: phones drop the graphics context under memory pressure (often while the game is in the background).
// Pixi reloads what it owns when the context comes back, but the jar's baked glass (a cached texture) came back
// empty: the jar body vanished and the Jellies floated on the backdrop. Redraw the layout once it's back.
app.canvas.addEventListener('webglcontextrestored', () => requestAnimationFrame(() => relayout(true)));

const jar = new JarView();
app.stage.addChild(jar);
const hudEl = document.getElementById('hud')!;
/**
 * The par meter (2.5+): how the level's under-par bonus is doing, live. It starts full ("Bonus +1,880, −20 a Drop";
 * 3.1+ says what it is, a shrinking bonus, instead of golf's "94 under par") and melts a little with every Drop,
 * so you can tell at a glance whether to hurry; once par is reached it turns red: "Par reached: no bonus".
 * 3.15+: it leads with the count players go by, "9 Drops to par", big, then the bonus; and it gives a little
 * bounce as the stage card leaves, so the eye goes from the card's "Par 12" to the meter counting it down.
 */
const parEl = document.createElement('div');
parEl.id = 'parbar';
parEl.className = 'hidden';
parEl.innerHTML = '<i class="pb-fill"></i><span class="pb-txt"><b class="pb-left"></b><span class="pb-w">Drops to par</span><b class="pb-pts">+0</b><span class="pb-b">bonus</span></span>';
document.getElementById('app')!.appendChild(parEl);
/** Portrait phones: the score bar folds into the jar's top strip so the jar gets that height (and so width). */
const portrait = matchMedia('(max-aspect-ratio: 4/5)');
/** The last size laid out: a resize event that changes nothing skips the (costly) jar redraw. */
let laidOut = '';
const relayout = (force = false) => {
  const key = `${arena.clientWidth}x${arena.clientHeight}:${portrait.matches}`;
  if (!force && key === laidOut) {
    // 3.7+: Android fires resize events mid-gesture (the Back swipe's preview, the bars) with the same size;
    // redrawing the jar each time made play hitch. Only re-place the overlays, in case the canvas moved.
    placeOverlays();
    return;
  }
  laidOut = key;
  // Pixi only follows *window* resizes: when the arena itself changes size (the Buttons row
  // appearing), resize the canvas now, or the old, taller canvas covers the controller
  app.resize();
  jar.layout(arena.clientWidth, arena.clientHeight, portrait.matches);
};
/**
 * Puts the DOM overlays on the jar. Runs after *every* jar layout (window resize, theme change,
 * entering or leaving versus, which resizes the stats box), so level/score can't be left behind.
 */
/** The button dock ("Buttons under the jar", 3.32+): its height (px) and the buttons in it (Hoober: ~12 mm at the bottom). */
const DOCK_H = 52;
const DOCK_BTN = 46;
/** The gap between the top strip and the jar, where the collar is (jar.ts BAR_GAP, in cells). */
const BAR_GAP_PX = (cell: number) => cell * 0.85;
/** Space kept between the corner buttons and the screen's sides (edge swipes start there). */
const EDGE_GAP = 40;
const placeOverlays = () => {
  // measure where the canvas really is on screen (not offsetTop): entering full screen moves the
  // safe-area padding and the bars without always resizing the arena, which left the score behind
  const appEl = document.getElementById('app')!;
  const cr = app.canvas.getBoundingClientRect();
  const ar = appEl.getBoundingClientRect();
  const ox = cr.left - ar.left;
  const oy = cr.top - ar.top;
  const r = jar.statsRect;
  document.body.classList.toggle('topbar', !!r);
  if (r) {
    hudEl.style.left = `${ox + jar.x + r.x}px`;
    hudEl.style.top = `${oy + jar.y + r.y}px`;
    hudEl.style.width = `${r.w}px`;
    hudEl.style.height = `${r.h}px`;
    fitHud();
  } else hudEl.removeAttribute('style');
  // the par meter: along the bottom of the Jelly counts card (or under it, beside the jar)
  const pr = jar.parRect;
  parEl.classList.toggle('hidden', !pr);
  if (pr) {
    parEl.style.left = `${ox + jar.x + pr.x}px`;
    parEl.style.top = `${oy + jar.y + pr.y}px`;
    parEl.style.width = `${pr.w}px`;
    parEl.style.height = `${pr.h}px`;
    parEl.classList.toggle('side', !r);
    fitPar();
  }
  // The corner buttons keep at least EDGE_GAP px from the screen's sides (since 1.45): phones start the
  // back / app-switch swipe from there, and a thumb aimed at a button that close can set it off instead.
  const scrL = -ar.left;
  const scrR = window.innerWidth - ar.left;
  let dropInset = 6;
  let rushInset = 6;
  // 3.32+ "Buttons under the jar": Rush on the left, Drop on the right, in a tray under the jar, in the thumb's
  // reach and never over the stack. Otherwise they keep the jar's top corners.
  const dock = jar.dock;
  document.body.classList.toggle('dock', !!dock);
  const dockEl = document.getElementById('dock')!;
  if (dock) {
    const { w, h } = jar.jarSize;
    const top = oy + jar.y + jar.dockTop;
    dockEl.style.left = `${ox + jar.x - 4}px`;
    dockEl.style.top = `${top}px`;
    dockEl.style.width = `${w + 8}px`;
    dockEl.style.height = `${dock}px`;
    const size = Math.min(DOCK_BTN, dock - 4);
    const by = top + (dock - size) / 2;
    const db = document.getElementById('dropbtn')!;
    db.style.width = db.style.height = `${size}px`;
    db.style.left = `${Math.min(ox + jar.x + w - size - 12, scrR - EDGE_GAP - size)}px`;
    db.style.top = `${by}px`;
    const rb = document.getElementById('rushbtn')!;
    rb.style.width = rb.style.height = `${size}px`;
    rb.style.left = `${Math.max(ox + jar.x + 12, scrL + EDGE_GAP)}px`;
    rb.style.top = `${by}px`;
    // the middle of the tray, between the two buttons (the Rush clock and pop count go there), from the lollipop's left
    rb.style.setProperty('--dock-mid', `${(parseFloat(rb.style.left) + size + parseFloat(db.style.left)) / 2 - parseFloat(rb.style.left)}px`);
    placeTip(ox + jar.x + 10, oy + jar.y - 4, w - 20, true);
    jarBox = { x: ox + jar.x, y: oy + jar.y, w, h };
    placePracticeHand();
    return;
  }
  dockEl.removeAttribute('style');
  // floating Drop button: the jar's top-right corner, opposite the Rush button, clear of the spawn columns
  const btn = document.getElementById('dropbtn');
  if (btn) {
    const { w } = jar.jarSize;
    const size = Math.round(Math.min(56, Math.max(44, jar.cell * 1.2)));
    const left = Math.min(ox + jar.x + w - size - 6, scrR - EDGE_GAP - size);
    dropInset = ox + jar.x + w - left;
    btn.style.width = btn.style.height = `${size}px`;
    btn.style.left = `${left}px`;
    btn.style.top = `${oy + jar.y + 8}px`;
  }
  // who-sent-it shooting stars: across the top of the jar
  const bl = document.getElementById('blame');
  if (bl) {
    bl.style.left = `${ox + jar.x}px`;
    bl.style.top = `${oy + jar.y}px`;
    bl.style.width = `${jar.jarSize.w}px`;
  }
  // in-game tips: portrait (3.33+), over the top strip, ending just above the jar, never over the play area; landscape,
  // inside the jar below the corner buttons, where the stack rarely reaches early on
  if (document.body.classList.contains('topbar')) placeTip(ox + jar.x + 10, oy + jar.y - (jar.guideOnLid ? jar.cell * 0.95 : 4), jar.jarSize.w - 20, true);
  else placeTip(ox + jar.x + 10, oy + jar.y + Math.max(64, jar.cell * 2.2), jar.jarSize.w - 20);
  // Sugar Rush button: the jar's top-left corner, clear of the spawn columns and the stack
  const rb = document.getElementById('rushbtn');
  if (rb) {
    const rs = Math.round(Math.min(52, Math.max(44, jar.cell * 1.1)));
    const left = Math.max(ox + jar.x + 6, scrL + EDGE_GAP);
    rushInset = left - ox - jar.x + rs;
    rb.style.width = rb.style.height = `${rs}px`;
    rb.style.left = `${left}px`;
    rb.style.top = `${oy + jar.y + 6}px`;
    // 3.32+: the Rush clock and pop count sit on the jar's collar, above the play area, not hanging over the stack
    rb.style.setProperty('--collar-x', `${ox + jar.x + jar.jarSize.w / 2 - left}px`);
    rb.style.setProperty('--collar-y', `${-6 - BAR_GAP_PX(jar.cell) / 2}px`);
    // 3.33+: the Rush labels start at the lip's left end, just inside the jar's edge
    rb.style.setProperty('--lip-x', `${ox + jar.x - left}px`);
  }
  cornerSpan = { cols: Math.ceil(Math.max(dropInset, rushInset, 62) / jar.cell), rows: Math.ceil((8 + 56) / jar.cell) };
  jarBox = { x: ox + jar.x, y: oy + jar.y, w: jar.jarSize.w, h: jar.jarSize.h };
  placePracticeHand();
};
/** Where the jar is in the app, in CSS px (for the Practice Jar's hint finger). */
let jarBox = { x: 0, y: 0, w: 0, h: 0 };
/** How many columns/rows (from each top corner) the corner buttons sit over. */
let cornerSpan = { cols: 2, rows: 2 };
/** Shrinks the strip's level/score text until it fits its box (long scores, big phone font settings). */
function fitHud(): void {
  if (!document.body.classList.contains('topbar')) return;
  // room for the numbers: the box minus its left padding and the ❚❚ corner
  const room = hudEl.clientWidth - 10 - 34;
  const tooBig = () =>
    hud.level.scrollWidth > room || hud.score.scrollWidth > room || hudEl.scrollHeight > hudEl.clientHeight + 1;
  let size = 14;
  hudEl.style.setProperty('--hud-fs', `${size}px`);
  while (size > 8 && tooBig()) {
    size -= 1;
    hudEl.style.setProperty('--hud-fs', `${size}px`);
  }
}
jar.onLayout = placeOverlays;
new ResizeObserver(() => relayout()).observe(arena);
portrait.addEventListener('change', () => relayout());
// full screen, the phone's bars sliding away, rotating: lay out now and again once they settle
const settle = () => {
  relayout();
  setTimeout(relayout, 250);
  setTimeout(relayout, 700);
};
document.addEventListener('fullscreenchange', settle);
addEventListener('resize', settle);
visualViewport?.addEventListener('resize', settle);
relayout();
// 3.31+: when the sharpness steps down (slipping frames, low battery), redraw the canvas and the baked jar glass
watchResolution(() => {
  app.renderer.resize(arena.clientWidth, arena.clientHeight, renderRes());
  relayout(true);
});

let settings: Settings = loadSettings();
/** Input wanted on (a round is live); the touch objects exist once `inputReady`. */
let inputOn = false;
let inputReady = false;
/** A round is on screen (solo level or versus match), not the menus: the back-swipe guard is on. */
let roundOnScreen = false;
let game: Game | null = null;
let paused = true;
let acc = 0;
let time = 0;
const debugRng = new Rng(Date.now() >>> 0);
/** Commands injected by the tuning panel (e.g. auto hard drop after staging). */
let injected: Cmd[] = [];
/** Simulation is held until this time while the level intro plays. */
let introUntil = 0;
let introPending = false;
/** 4.2+: a Journey stage's card is up and the round waits for a tap; since when (`time`), else null. */
let startWait: number | null = null;
/** The card's first moments ignore taps, so a double tap on Next stage can't send it off unread. */
const START_GUARD = 0.5;
/** Tips that wait for the stage card to go (2.9+: they used to be drawn on top of it). Cleared with each new round. */
let afterIntro: (() => void)[] = [];
/** Run `fn` once the stage card has gone and the first Drop is in (`delay` seconds later), if it's still this round. */
function whenPlaying(fn: () => void, delay = 0.4): void {
  const g = game;
  afterIntro.push(() => setTimeout(() => game === g && !paused && fn(), delay * 1000));
}
/** The first Drop is hopping in from the Next box; once it lands it pauses this many frames before falling. */
let firstLanding = false;
const FIRST_PAUSE_FRAMES = 30;
let wasDanger = false;

function applySettings(s: Settings): void {
  settings = s;
  audio.setMusicOn(s.music);
  audio.setSfxOn(s.sound);
  audio.setVoicesOn(s.voices);
  audio.setStyle(s.fever ? 'fever' : 'original');
  setHaptics(s.haptics);
  // "Buttons" brings back the controller strip under the jar; otherwise the jar takes that room
  const buttonsOn = eff().buttons;
  // "Buttons under the jar": the dock (not with the controller strip, which has its own Drop button)
  jar.setDockRoom(eff().dock && !buttonsOn ? DOCK_H : 0);
  // the Rainbow Legend's prize (3.33+): a jar whose rim shifts through the rainbow
  jar.rainbowRim = s.rainbowJar && rainbowEarned();
  if (document.body.classList.contains('buttons') !== buttonsOn) {
    document.body.classList.toggle('buttons', buttonsOn);
    relayout(true);
  }
  if (inputReady) setInputEnabled(inputOn);
}
applySettings(settings);
onTune(() => audio.applyVolumes());

// Audio can only start from a user gesture.
addEventListener('pointerdown', () => audio.unlock(), { once: true });
addEventListener('keydown', () => audio.unlock(), { once: true });

const keyboard = new Keyboard((code) => {
  if (code === 'KeyP' || code === 'Escape') togglePause();
  if (code === 'KeyG') sendTestGarbage();
});

/** A shooting star tows the sender's name across the top of your jar: "from Dad". */
const blameEl = document.getElementById('blame')!;
function blame(name: string): void {
  const lanes = new Set([...blameEl.children].map((c) => Number((c as HTMLElement).dataset.lane)));
  const lane = [0, 1, 2].find((l) => !lanes.has(l));
  if (lane === undefined) return; // three already in the air: the telegraph still shows the drop
  const el = document.createElement('div');
  el.className = 'star-flight';
  el.dataset.lane = String(lane);
  el.style.setProperty('--lane', String(lane));
  el.style.setProperty('--w', `${blameEl.clientWidth}px`);
  el.innerHTML = '<span class="sf-trail"></span><span class="sf-tag"><small>from</small><b></b></span><span class="sf-star"></span>';
  el.querySelector('b')!.textContent = displayName(name);
  el.addEventListener('animationend', (e) => {
    if (e.target === el) el.remove();
  });
  blameEl.appendChild(el);
  audio.shootingStar();
}

/** Debug: simulate an incoming 2–4 segment attack to see/hear the telegraph and landing. */
function sendTestGarbage(): void {
  if (!game || paused) return;
  const n = 2 + debugRng.int(3);
  const cols = [...Array(W).keys()].sort(() => debugRng.next() - 0.5).slice(0, n).sort((a, b) => a - b);
  game.receiveGarbage({ colors: cols.map(() => debugRng.int(3) as Color), columns: cols });
  blame(['Dad', 'Nicole', 'Grandma Jo'][debugRng.int(3)]);
  audio.garbageWarn();
  haptic('garbageWarn');
}

/**
 * How heated the round is, 0→1, for the music: the higher of how full the jar is (from row 7 up to
 * the danger rows) and how few Jellies are left.
 */
function tensionOf(g: Game): number {
  let top = -1;
  for (let y = VISIBLE_H - 1; y >= 0 && top < 0; y--)
    for (let x = 0; x < W; x++)
      if (g.board.get(x, y)) {
        top = y;
        break;
      }
  const full = Math.max(0, Math.min(1, (top - 6) / (DANGER_ROW - 1 - 6)));
  const left = g.jellies <= 3 ? 0.5 + (3 - g.jellies) * 0.15 : Math.max(0, 1 - g.jellies / Math.max(1, g.startJellies)) * 0.5;
  // the music keeps step with the drops: each "Speed up!" lifts it one notch (+5 BPM), up to six
  const pace = Math.min(1, g.speedStep / 6);
  return Math.max(full, left, pace);
}

/** Backdrop, jar accent and music key for a level. Returns whether the theme changed. */
function applyTheme(level: number, animate = true): boolean {
  const info = stageInfo(level);
  jar.mirrorRim = false;
  jar.setAccent(hexNum(info.theme.accent), hexNum(info.theme.bottom), { n: info.themeIndex + 1, name: info.theme.name });
  audio.setKey(info.theme.key);
  audio.setStage(info.themeIndex, info.lap);
  return showTheme(info.themeIndex, animate);
}
applyTheme(settings.level, false);

/**
 * A Journey stage's look (world n wears theme n; 10 is Rainbow Ribbon, which isn't one of Endless's ten; Mirror
 * Manor's stages, 4.0+, wear their world's theme seen in the mirror, with a silver jar).
 */
function applyStageLook(st: JourneyStage): boolean {
  jar.mirrorRim = st.mirrorOf !== undefined;
  if (st.mirrorOf !== undefined) {
    const t = stageTheme(st);
    jar.setAccent(hexNum(t.accent), hexNum(t.top), { n: `M${st.world + 1}`, name: t.name });
    audio.setKey(t.key);
    audio.setStage(st.world, 2); // the world's own tune, a lap up
    return showTheme(stageThemeIndex(st), true);
  }
  if (st.kitchen) {
    const t = stageTheme(st);
    jar.setAccent(hexNum(t.accent), hexNum(t.bottom), { n: `K${st.world + 1}`, name: t.name });
    audio.setKey(t.key);
    audio.setStage(st.world, 1); // the Journey world's tune, in the kitchen's own key
    return showTheme(stageThemeIndex(st), true);
  }
  if (st.duet) {
    jar.setAccent(hexNum(DUET_THEME.accent), hexNum(DUET_THEME.bottom), { n: `D${st.stage + 1}`, name: DUET_NAME });
    audio.setKey(DUET_THEME.key);
    audio.setStage(6, 2); // Cotton Candy's tune, a lap up: the sweetest one to dance to
    return showTheme(stageThemeIndex(st), true);
  }
  const world = st.world;
  if (world < THEMES.length) return applyTheme(world);
  jar.setAccent(hexNum(RAINBOW_THEME.accent), hexNum(RAINBOW_THEME.bottom), { n: 'R', name: RAINBOW_THEME.name });
  audio.setKey(RAINBOW_THEME.key);
  audio.setStage(THEMES.length - 1, 2); // Sprinkle Galaxy's tune, a lap up
  return showTheme(world, true);
}

/** Replace the current round with a hand-built board from the tuning panel. */
/** A dev test stage is on screen (not a real run). */
let staged = false;

function stage(id: string): void {
  const s = STAGES[id];
  if (!s) return;
  staged = true;
  audio.unlock();
  hideOverlay();
  game = new Game({ level: s.toon ? Math.max(4, settings.level) : settings.level, speed: settings.speed, seed: 1, board: s.board(), toon: s.toon, finale: true, ...s.opts });
  game.step(); // resolve → spawn
  if (game.active) game.active = { ...s.active };
  s.setup?.(game);
  game.version++;
  jar.reset(game, false);
  hideStageCard();
  introUntil = 0;
  introPending = false;
  startWait = null;
  firstLanding = false;
  setMood(null);
  shown.score = shown.jellies = -1;
  updateHud(false);
  paused = false;
  acc = 0;
  injected = [];
  setInputEnabled(true);
  audio.resume();
  audio.startMusic();
  if (s.autoDrop) setTimeout(() => injected.push('hard'), 450);
}

// internal testing only: never part of a production build
if (import.meta.env.DEV) installTunePanel({ stage, garbage: sendTestGarbage, nextTheme: () => startLevel(Math.min(LAST_LEVEL, (game?.level ?? settings.level - 1) + 1)) });
/** Gestures steer by the column under the finger: where the jar's columns are on screen right now. */
const touch = new Touch(appEl, () => {
  const width = jar.cell * jar.stretch;
  const box = arena.getBoundingClientRect();
  // hold to guide: the jar floor on screen and one row's height (rows aren't stretched)
  return { left: box.left + jar.x, width, floor: box.top + jar.y + VISIBLE_H * jar.cell, rowH: jar.cell };
});
const buttons = new Buttons(document.getElementById('touchzone')!);
// a light tick when your finger grips the Drop: you can feel that you're holding it
touch.onGrip = () => haptic('move');
touch.holdDrop = () => eff().holdDrop;
touch.onHold = () => haptic('move');
touch.flickDrop = () => eff().flickDrop;
touch.onFlick = () => {
  haptic('lock');
  // the Drop button flashes too, so the flick and the button read as the same move
  dropBtn.classList.remove('fired');
  void dropBtn.offsetWidth;
  dropBtn.classList.add('fired');
  seen(FLICK_SEEN); // they found it on their own: no need for the tip
  practiceAct('flick');
};

// floating Drop button (finger-follow mode): press and HOLD; a ring fills, then the piece drops.
// A brush or an accidental tap never drops anything.
const DROP_HOLD = 0.25; // seconds of holding before the drop fires
const dropBtn = document.getElementById('dropbtn')!;
let charge: { id: number; start: number } | null = null;
let dropFill = 0;
dropBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (charge || dropBtn.classList.contains('hidden')) return;
  charge = { id: e.pointerId, start: time };
  dropBtn.classList.add('down');
});
const endCharge = (e?: PointerEvent) => {
  if (!charge || (e && e.pointerId !== charge.id)) return;
  charge = null;
  dropBtn.classList.remove('down');
};
// let go or slide off before the ring is full: nothing happens
for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) dropBtn.addEventListener(ev, endCharge);
dropBtn.addEventListener('contextmenu', (e) => e.preventDefault());
/** Touch screens only (a phone, or a laptop that has been touched): mouse and keyboard players have Space. */
let touchSeen = matchMedia('(pointer: coarse)').matches;
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') touchSeen = true;
});
let dropShown = false;
let dropIdleSince = 0;
function updateDropButton(inIntro: boolean): void {
  const live = touchSeen && touch.enabled && !paused && !inIntro && !!game && game.phase !== 'won' && game.phase !== 'lost';
  const falling = live && !!game?.active && game.phase === 'falling';
  // between Drops (a lock, a clear) it stays up briefly, so it doesn't blink on every piece
  if (falling || !dropShown) dropIdleSince = time;
  const show = falling || (live && dropShown && time - dropIdleSince < 0.6);
  // hold-to-drop: fill while held; fire when full; cancel if this Drop locks on its own meanwhile
  if (charge && !falling) endCharge();
  if (charge) {
    dropFill = Math.min(1, (time - charge.start) / DROP_HOLD);
    if (dropFill >= 1) {
      touch.drop();
      endCharge();
      dropBtn.classList.remove('fired');
      void dropBtn.offsetWidth; // restart the flash
      dropBtn.classList.add('fired');
    }
  } else dropFill = Math.max(0, dropFill - (1 / 0.15) * (1 / 60)); // drains quickly after letting go
  dropBtn.style.setProperty('--fill', dropFill.toFixed(3));
  if (show === dropShown) return;
  dropShown = show;
  dropBtn.classList.toggle('hidden', !show);
}
inputReady = true;
setInputEnabled(false);

/** First round on a touchscreen with gestures: say how they work, once. */
/** Returns whether it showed (so other tips can wait their turn). */
function controlsHint(): boolean {
  if (settings.buttons || !matchMedia('(pointer: coarse)').matches) return false;
  if (!teach('jellyjar.hint.follow4')) return false;
  seen(FLICK_SEEN); // this first hint already covers the flick
  whenPlaying(() => tip(settings.flickDrop ? 'Drag to move · tap to rotate · flick down or hold ⤓ to drop' : 'Touch and drag to move · tap to rotate · hold ⤓ to drop', 8));
  return true;
}

/** Flick to drop (2.6+): players who already know the controls hear about it once. */
const FLICK_SEEN = 'jellyjar.hint.flick';
function flickHint(after: number): boolean {
  if (settings.buttons || !settings.flickDrop || !matchMedia('(pointer: coarse)').matches || !teach(FLICK_SEEN)) return false;
  whenPlaying(() => tip('New: flick straight down to drop! Lift first, so sideways swipes never drop it', 7), after);
  return true;
}

/** Pictures of the Toon Blobs for the lineup (drawn once with the game's own renderer). */
let toonPics: Promise<Record<ToonKind, string>> | null = null;
function toonPictures(): Promise<Record<ToonKind, string>> {
  return (toonPics ??= (async () => {
    const out = {} as Record<ToonKind, string>;
    const c = 96;
    for (const k of TOON_KINDS) {
      const g = new Graphics();
      drawToon(g, k, c, { t: 0.4, fire: 0, look: { x: 0.35, y: 0.2 } });
      out[k] = await app.renderer.extract.base64({ target: g, frame: new Rectangle(-c * 0.3, -c * 0.45, c * 1.6, c * 1.6) });
      g.destroy();
    }
    return out;
  })());
}

/** The six-blob lineup has its own key, so players who met the first three on the old card see it once too. */
const TOON_LINEUP_SEEN = 'jellyjar.seen.toons6';

/** First time on Level 5+: stop for a moment and line up the Toon Blobs. */
function toonIntro(): void {
  try {
    if (localStorage.getItem(TOON_LINEUP_SEEN)) return;
  } catch {
    return;
  }
  const shownFor = game;
  void toonPictures().then((img) =>
    setTimeout(() => {
      if (game !== shownFor || paused || seen(TOON_LINEUP_SEEN)) return;
      paused = true;
      setInputEnabled(false);
      hideTip();
      showToonIntro(
        img,
        () => {
          audio.ui();
          resume();
        },
        () => audio.snap(),
      );
    }, 900),
  );
}

/** Once: tell the player there's a second soundtrack and where to switch it. */
function musicHint(after: number): void {
  if (!teach('jellyjar.hint.fever')) return;
  whenPlaying(() => tip('New: Fever music! Switch it on in Settings, or on the pause screen', 7), after);
}

function setInputEnabled(on: boolean): void {
  inputOn = on;
  keyboard.enabled = on;
  // one touch scheme at a time: the on-screen buttons, or finger-follow gestures anywhere
  touch.enabled = on && !eff().buttons;
  buttons.enabled = on && eff().buttons;
}

/**
 * The solo run in progress (saved on this device, so Continue works after the app is closed).
 * Runs are endurance: every run starts at Level 1, and an overflow ends it for good.
 * (A saved run past Level 1 with nothing banked is a leftover from before 1.12, when an overflow
 * kept the run at the level it died on: it no longer counts.)
 */
let run: RunSave | null = ((r) => (r && r.level > (r.start ?? 0) && r.banked <= 0 ? null : r))(loadRun());
if (!run && settings.level !== 0) {
  settings.level = 0;
  saveSettings(settings);
}

/** A new Endless run, at Level 1 or a checkpoint (nothing banked: skipping levels gives up their points). */
function newRun(s: Settings, start = 0): void {
  const from = checkpoints().includes(start) ? start : 0;
  run = { level: from, speed: s.speed, banked: 0, start: from, season: SEASON };
  startLevel(from);
}

function continueRun(): void {
  if (!run) return newRun(settings);
  settings.speed = run.speed;
  // a level saved mid-play picks up exactly where it was (and the save is used up: startLevel saves the run without it)
  const saved = run.game ? Game.restore(run.game) : null;
  if (saved) saved.finale = true; // saves from before 1.41 didn't have the final bow
  startLevel(saved?.level ?? run.level, saved);
}

/**
 * Freeze the level in play into the saved run, so Continue picks up right there after the app is closed.
 * Solo only, and only a level still being played (not one that's over, or was quit).
 */
function saveMidLevel(): 'saved' | 'failed' | false {
  const g = game;
  if (practice || mode !== 'solo' || journeyIdx !== null || !run || !g || g === abandoned || g.phase === 'won' || g.phase === 'lost') return false;
  run.game = g.snapshot();
  return saveRun(run) ? 'saved' : 'failed';
}

const runTotal = () => (mode === 'solo' && run && journeyIdx === null && !practice ? run.banked : 0) + (journeyIdx !== null && duet ? takesTotal(duet.before) : 0) + (game?.score ?? 0);

function startLevel(level: number, saved: Game | null = null): void {
  audio.unlock();
  journeyIdx = null;
  endDuet();
  setHudLabel('Level');
  settings.level = level;
  staged = false;
  // keep everything the run carries (Rush recharge, Sugar Shake, checkpoint, season…): only the level, speed and save change
  run = { ...run, banked: run?.banked ?? 0, level, speed: settings.speed, rush: run?.rush ?? 0, start: run?.start ?? 0, season: SEASON, game: undefined };
  noteReached(level);
  // Level 5+: this level's Toon Blobs, dealt from a shuffled bag so you meet all six in turn. A level can earn as many
  // as you combo for (3.24+): the dealt six repeat. None repeats the one before it: the first differs from the last
  // blob earned, each later one from the one before (and the game drops a last one that matches the first).
  let toon: ToonKind[] | null = null;
  if (level >= TOON_MIN_LEVEL && !saved) {
    let bag = run.toonBag?.length ? [...run.toonBag] : [];
    toon = [];
    for (let n = 0; n < TOON_KINDS.length; n++) {
      const avoid = toon[toon.length - 1] ?? run.toonLast;
      if (!bag.some((k) => k !== avoid)) bag = [...bag, ...toonBag(new Rng((Math.random() * 2 ** 32) >>> 0), avoid)];
      toon.push(bag.splice(bag.findIndex((k) => k !== avoid), 1)[0]);
    }
    run.toonBag = bag;
  }
  saveRun(run);
  roundOnScreen = true;
  saveSettings(settings); // progress survives the app being closed: the menu reopens at this level
  if (saved) game = saved; // the Toon Blobs it can earn were dealt when the level first started
  else {
    game = new Game({ level, speed: settings.speed, seed: (Math.random() * 2 ** 32) >>> 0, rush: true, rushMeter: run.rush, rushCooldown: run.rushCooldown, shake: true, shakeHeld: run.shakeHeld, shakeUsed: run.shakeUsed, toon, finale: true, mercy: true, par: true });
    game.step(); // resolve the opening board → first Drop spawns (sim then holds for the intro)
    if (isDecember()) putOnSantaHats(game);
  }
  hideOverlay();
  const changed = applyTheme(level);
  const hold = jar.reset(game, true, CARD_HOLD);
  introUntil = time + hold;
  startWait = null;
  showStageCard(stageInfo(level), hold, game.par);
  beginRound(changed, !!toon);
}

/** The shared start of a solo level or Journey stage, once the game, theme and stage card are set up. */
function beginRound(changed: boolean, toon: boolean): void {
  jar.rainbowRim = settings.rainbowJar && rainbowEarned(); // a title earned since the last round
  if (changed) {
    audio.stageIn();
    jar.jiggle(0.08);
  }
  introPending = true;
  readyUntil = 0;
  firstLanding = false;
  setMood(null);
  afterIntro = [];
  try {
    localStorage.setItem(PLAYED_KEY, '1');
  } catch {
    /* fine */
  }
  // one tip a session (3.1+), after the stage card, each after the stage card: controls (8 s), or the flick news (7 s), then the Fever news
  const ctlHint = controlsHint();
  const flHint = !ctlHint && flickHint(0.8);
  musicHint(ctlHint ? 9 : flHint ? 8.5 : 0.8);
  if (toon) toonIntro();
  paused = false;
  acc = 0;
  setInputEnabled(true);
  audio.resume();
  audio.stopMusic();
  audio.startMusic();
  starSetup();
  bestSetup();
  parSetup();
  updateHud(false);
}

/** How points work for the level being played: its speed's multiplier, its par, Toon Blobs if it has them. */
function curPoints(): PointsInfo | undefined {
  return game && !game.kitchen ? pointsInfo(game.speed, game.par, game.level >= TOON_MIN_LEVEL, game.shakeEnabled) : undefined;
}

/**
 * How points work over a level (2.0+): before the first level a player ever starts, or tapped on the stage card.
 * The level waits underneath; the stage card's intro is over when it closes, so the first Drop comes straight in.
 */
function openPoints(kicker = '', label = 'Got it!'): void {
  const p = curPoints();
  if (!p || paused || mode !== 'solo') return;
  const shownFor = game;
  paused = true;
  setInputEnabled(false);
  hideTip();
  showPoints(
    p,
    () => {
      hideOverlay();
      audio.ui();
      if (game !== shownFor) return;
      if (introPending && startWait === null && time < introUntil) {
        introUntil = time;
        hideStageCard();
        jar.skipIntro();
      }
      resume();
    },
    label,
    kicker,
  );
}
onPointsTap(() => openPoints());

// ------------------------------------------------------------------ Practice Jar (3.17)

const practiceBar = new PracticeBar(appEl);
/** The drills have been done (or skipped) once on this device: the Practice Jar opens on free play after that. */
const PRACTICE_SEEN = 'jellyjar.practice.drills';
const touchy = () => touchSeen || matchMedia('(pointer: coarse)').matches;

/** Open the Practice Jar: the drills the first time, free play after that. */
function startPractice(from: 'settings' | 'help'): void {
  let again = false;
  try {
    again = !!localStorage.getItem(PRACTICE_SEEN);
  } catch {
    /* storage blocked: drills every time */
  }
  practice = { from, drills: drillsFor(touchy()), drill: again ? -1 : 0, counts: [], speed: settings.speed, cheering: false, handGone: false };
  document.body.classList.add('practice');
  hideOverlay();
  showPracticeStep();
  practiceJar();
}

/** A fresh practice jar: Level 1's kind of board at the practice speed. No stage card, no par, no Rush, nothing saved. */
function practiceJar(): void {
  if (!practice) return;
  audio.unlock();
  hideAway();
  hideTip();
  journeyIdx = null;
  staged = false;
  abandoned = null;
  roundOnScreen = true;
  if (pendingResult) {
    clearTimeout(pendingResult.timer);
    pendingResult = null;
  }
  game = new Game({ level: 0, speed: practice.speed, seed: (Math.random() * 2 ** 32) >>> 0, mercy: true });
  game.step(); // resolve the opening board → first Drop spawns
  if (isDecember()) putOnSantaHats(game);
  hideOverlay();
  applyTheme(0, false);
  jar.reset(game, false);
  hideStageCard();
  introUntil = 0;
  introPending = false;
  startWait = null;
  firstLanding = false;
  afterIntro = [];
  setMood(null);
  shown.score = shown.jellies = -1;
  starSetup();
  bestSetup();
  parSetup(); // no par here: the jar drops the meter's room…
  placeOverlays(); // …so the overlays follow the jar
  updateHud(false);
  paused = false;
  acc = 0;
  injected = [];
  setInputEnabled(true);
  audio.resume();
  audio.stopMusic();
  audio.startMusic();
}

/** Show the drill on now (or free play) in the bar under the jar, with the controls it plays with. */
function showPracticeStep(): void {
  const p = practice;
  if (!p) return;
  if (p.drill >= 0) {
    p.handGone = false;
    practiceBar.drill(p.drill, p.drills, p.counts, touchy());
  } else practiceBar.free(settings, p.speed, touchy());
  applySettings(settings); // the drill's own controls (or the player's again)
  relayout();
  placePracticeHand();
}

/** The hint finger acts the drill out until the player has done it once. */
function placePracticeHand(): void {
  const p = practice;
  if (!p) return; // (also runs from the first layouts, before the bar exists)
  if (p.drill < 0 || p.handGone || p.cheering || !touchy()) return practiceBar.showHand(null);
  const kind = p.drills[p.drill].hand;
  const b = jarBox;
  if (kind === 'button') {
    const r = dropBtn.getBoundingClientRect();
    const a = appEl.getBoundingClientRect();
    if (r.width) return practiceBar.showHand(kind, r.left - a.left + r.width / 2, r.top - a.top + r.height / 2);
    return practiceBar.showHand(kind, b.x + b.w - 40, b.y + 40);
  }
  practiceBar.showHand(kind, b.x + b.w / 2, b.y + b.h * (kind === 'flick' ? 0.38 : 0.55));
}

/** Something a drill listens for happened: count it, and move on once every goal is met. */
function practiceAct(act: PracticeAct): void {
  const p = practice;
  if (!p || p.drill < 0 || p.cheering) return;
  const d = p.drills[p.drill];
  let hit = false;
  d.goals.forEach((g, k) => {
    if (g.act !== act) return;
    p.counts[k] = (p.counts[k] ?? 0) + 1;
    hit = true;
  });
  if (!hit) return;
  if (!p.handGone) {
    p.handGone = true;
    practiceBar.showHand(null);
  }
  practiceBar.progress(p.drills, p.drill, p.counts);
  if (!d.goals.every((g, k) => (p.counts[k] ?? 0) >= g.need)) return;
  p.cheering = true;
  const last = p.drill === p.drills.length - 1;
  practiceBar.cheer(last);
  audio.toonEarned();
  haptic('chain');
  setTimeout(() => {
    if (practice !== p) return;
    p.cheering = false;
    if (last) return practiceFree();
    p.drill++;
    p.counts = [];
    showPracticeStep();
  }, last ? 1500 : 1100);
}

/** On to free play (the drills are done, or skipped): from now on the Practice Jar opens here. */
function practiceFree(): void {
  const p = practice;
  if (!p) return;
  p.drill = -1;
  p.cheering = false;
  try {
    localStorage.setItem(PRACTICE_SEEN, '1');
  } catch {
    /* fine */
  }
  seen(FLICK_SEEN); // the flick's been shown: no need for its tip in a real game
  audio.ui();
  showPracticeStep();
}

practiceBar.bind({
  onSkip: practiceFree,
  onToggle: () => {
    saveSettings(settings);
    applySettings(settings);
    audio.ui();
    haptic('move');
  },
  onSpeed: (v) => {
    if (!practice) return;
    practice.speed = v;
    audio.ui();
    practiceJar();
  },
  onDrills: () => {
    if (!practice) return;
    practice.drill = 0;
    practice.counts = [];
    audio.ui();
    showPracticeStep();
  },
  onDone: leavePractice,
});

/** Leave the Practice Jar, back to where it was opened from. The settings stay as they were left. */
function leavePractice(): void {
  const from = practice?.from ?? 'home';
  audio.ui();
  toMenu(from);
}

/** Take the Practice Jar off the screen (toMenu does this, whatever the way out). */
function closePractice(): void {
  if (!practice) return;
  practice = null;
  if (game) abandoned = game;
  practiceBar.hide();
  document.body.classList.remove('practice');
  applySettings(settings); // the player's own controls again
  relayout();
}

/** Once, a few Journey stages in, on a touchscreen: point out the Practice Jar (if they haven't found it). */
function practiceNudge(): void {
  if (!matchMedia('(pointer: coarse)').matches) return;
  try {
    if (localStorage.getItem(PRACTICE_SEEN)) return;
  } catch {
    return;
  }
  if (!teach('jellyjar.hint.practice')) return;
  whenPlaying(() => tip('Want to try Flick and Hold to drop without the pressure? Open the Practice Jar in Settings', 7), 0.8);
}

// ------------------------------------------------------------------ Journey (2.0+)

/** The Journey stage being played (null: Endless, versus or a dev stage). */
let journeyIdx: number | null = null;
/** Duet Hall (4.3+): the jar being played (0-based), the ones cleared before it, and this one's film so far. */
let duet: { jar: number; before: Take[]; film: string[]; sent: number } | null = null;
function endDuet(): void {
  duet = null;
  jar.setEcho(0);
}
/** The settled jar, as the little replay beside the next one shows it after this many Drops. */
function filmJar(g: Game): void {
  if (!duet) return;
  duet.film[g.drops] = encodeBoard((x, y) => {
    const c = g.board.get(x, y);
    return c && !c.toon ? { kind: c.kind, color: c.color } : null;
  });
}
/** Keep the replays in step with this jar's Drops, and say so when a chain has sent a gift on. */
function duetTick(g: Game): void {
  if (!duet) return;
  jar.echo.boards = duet.before.map((t, i) => ({ name: jarName(i), board: t.film[Math.min(g.drops, t.film.length - 1)] ?? '' }));
  const jars = ALL_STAGES[journeyIdx!].duet!.jars.length;
  if (g.giftsMade.length > duet.sent && g.phase === 'falling') {
    duet.sent = g.giftsMade.length;
    if (duet.jar === jars - 1) return;
    const made = g.giftsMade[duet.sent - 1];
    jar.celebrate(`${COLOR_NAME[made.color]} gift for Jar ${jarName(duet.jar + 1)}!`, [0xffe27a, 0xffffff]);
    audio.plip(6, 8);
  }
}
const MAP_MUSIC_KEY = 'jellyjar.mapMusic';
const mapMusicOn = () => {
  try {
    return localStorage.getItem(MAP_MUSIC_KEY) !== 'off';
  } catch {
    return true;
  }
};

function setHudLabel(text: string): void {
  const el = hudEl.querySelector('.stat .label');
  if (el) el.textContent = text;
}

/** The Journey map, over everything; `focus` scrolls to a stage, `card` opens its card. */
function openJourney(opts: { focus?: number; card?: number; kitchen?: boolean } = {}): void {
  hideTip();
  roundOnScreen = false;
  journeyIdx = null;
  endDuet();
  clearBeaten();
  paused = true;
  setInputEnabled(false);
  audio.stopMusic();
  hideStageCard();
  hideOverlay();
  setMood(null);
  audio.mapMode(true);
  audio.menuMode(mapMusicOn() && settings.music);
  void flushStageBests();
  const due = checkChampion(); // also crowns anyone who finished before 3.24, the first time they open the map
  showJourney(
    {
      onChamp: (kind) => openChampion(kind),
      onGuide: () => {
        hideJourney();
        kitchenGuide(() => openJourney({ kitchen: true }));
      },
      orders: (st) => ordersHtml(candyPic, st.kitchen!.rules.orders),
      onPlay: (i, jarNo) => {
        hideJourney();
        audio.mapMode(false);
        // the Candy Kitchen plays by its own rules: the picture guide comes first, once
        if (ALL_STAGES[i].kitchen && !localSeen('jellyjar.seen.kitchen')) return kitchenGuide(() => startStage(i), 'Start cooking!');
        startStage(i, jarNo);
      },
      onBack: () => {
        hideJourney();
        audio.mapMode(false);
        toMenu();
      },
      onYank: () => {
        audio.yank();
        haptic('lock');
      },
      onReveal: () => {
        audio.toonEarned();
        setTimeout(() => audio.shootingStar(), 500);
        haptic('chain');
      },
      onMusic: () => {
        const on = !mapMusicOn();
        try {
          localStorage.setItem(MAP_MUSIC_KEY, on ? 'on' : 'off');
        } catch {
          /* storage blocked */
        }
        audio.unlock();
        audio.menuMode(on && settings.music);
        return on;
      },
      musicOn: () => mapMusicOn() && settings.music,
      onUi: () => {
        audio.unlock();
        audio.ui();
      },
    },
    { ...opts, holdReveal: !!due },
  );
  if (due) openChampion(due, playReveal); // the result card was left before the party could start (Rainbow Ribbon's reveal waits for it)
}

/** The run being written down, and the best one to show beside it (4.7+; see ui/bestRun.ts). */
let tape: { game: Game; tape: Tape; best: BestRun | null } | null = null;

/** Play a Journey stage: the same jar and Drops for everyone, at the stage's own speed. */
function startStage(index: number, jarNo = 0): void {
  const st = ALL_STAGES[index];
  closeChampion();
  audio.unlock();
  hideAway();
  journeyIdx = index;
  staged = false;
  abandoned = null;
  roundOnScreen = true;
  endDuet();
  if (st.duet) {
    const before = loadDuet(st.id, st.duet.jars.length).takes.slice(0, jarNo);
    duet = { jar: before.length, before, film: [], sent: 0 };
    setHudLabel(st.label);
    game = new Game(duetOptions(st, duet.jar, giftsFrom(before)));
    jar.setEcho(before.filter((t) => t.film.length).length === before.length ? before.length : 0);
  } else {
    setHudLabel('Stage');
    game = new Game(st.kitchen ? kitchenOptions(st) : journeyOptions(st));
    if (hasBestRun(st)) tape = { game, tape: new Tape(), best: bestRunOn() ? loadBestRun(st) : null };
  }
  game.step(); // resolve the opening board → first Drop spawns (sim then holds for the intro)
  filmJar(game);
  duetTick(game);
  if (isDecember()) putOnSantaHats(game);
  hideOverlay();
  const changed = applyStageLook(st); // world n wears theme n
  const g = game;
  jar.reset(game, true);
  startWait = null;
  introUntil = Infinity; // until the card's Start (4.2+; it left on its own after CARD_HOLD before)
  const goalsCard = () => {
    showJourneyCard(st, g.jellies, g.par, loadJourney()[st.id], duet ? { jar: duet.jar, banked: takesTotal(duet.before), gifts: g.gifts.length } : undefined, st.kitchen ? ordersHtml(candyPic, st.kitchen.rules.orders) : '');
    startWait = time;
  };
  if (st.twist && !duet?.jar) {
    // the special stage's party card first, then the stage card
    audio.toonEarned();
    showSpecialCard(st, SPECIAL_HOLD, () => game === g && goalsCard());
  } else goalsCard();
  beginRound(changed, !!st.toon);
  if (index >= 3 && !st.rainbow && st.mirrorOf === undefined && !st.duet && !st.kitchen) practiceNudge(); // stage 1-4 on (not in the secret world: they know)
  shown.score = -1;
  updateHud(false);
}

/** A stage is over: stars, best and its world top 50, then the result card. */
function stageOver(g: Game, won: boolean, quit = false): void {
  const st = ALL_STAGES[journeyIdx!];
  const du = duet;
  const jars = st.duet?.jars.length ?? 1;
  if (du && won) {
    const saved = noteTake(st.id, jars, du.before, { score: g.score, drops: g.drops, gifts: g.giftsMade, film: du.jar < jars - 1 ? Array.from(du.film, (f) => f ?? '') : [] });
    if (du.jar < jars - 1) {
      const on = du.jar + 1;
      const between = (d = saved) =>
        showBetween(d, {
          onNext: () => startStage(st.index, on),
          onRedo: (j) => startStage(st.index, j),
          onBest: () => between(useBest(st.id, jars, on)),
          onMap: () => openJourney({ focus: st.index }),
        });
      return between();
    }
  }
  const score = g.score + (du ? takesTotal(du.before) : 0);
  const stars = starsFor(st, won, score, g.drops);
  if (won && tape?.game === g) keepBestRun(st, { seed: st.seed, score, stars, drops: tape.tape.drops });
  let oldStars = 0;
  let newBest = false;
  let posted = false;
  if (won) {
    ({ oldStars, newBest } = noteStage(st.id, score, stars));
    if (newBest && settings.worldScores) {
      posted = queueStageBest(st.id, displayName(loadName()), score, Math.max(stars, oldStars));
      if (posted && loadName()) void flushStageBests();
    }
  }
  const after = won ? stageAfter(st.index) : null;
  const best = won ? Math.max(score, loadJourney()[st.id]?.score ?? 0) : 0;
  const champ = won ? checkChampion() : null; // the Journey's last stage, or every stage at 3 stars (3.24+)
  askToKeepData(); // 3.30+: once, on the first result card
  showStageResult(
    { within: st.kitchen ? { par: st.par, drops: g.drops } : null, bestRun: won && hasBestRun(st) ? bestRunOn() : null, orders: g.kitchen ? { done: g.orders.reduce((n, o) => n + o.done, 0), of: g.orders.reduce((n, o) => n + o.need, 0) } : null, id: st.id, won, quit, outOfDrops: !won && g.outOfDrops, score: won ? score : g.score, duet: du ? { jar: du.jar, of: jars, before: du.before.map((t) => t.score) } : null, stars, oldStars, newBest, best, targets: st.targets, next: after?.label ?? null, posted, bonus: won ? bonusOf(g) : null, popped: won ? null : poppedOf(g), points: won && !st.kitchen ? firstClearPoints() : null, champ },
    {
      onChamp: () => openChampion(champ),
      onNext: () => (after ? startStage(after.index) : openJourney({ focus: st.index })),
      onRetry: () => startStage(st.index, du?.jar),
      onRedo: (j) => startStage(st.index, j),
      onBestRun: (on) => {
        setBestRunOn(on);
        audio.ui();
      },
      onMap: () => openJourney({ focus: after?.index ?? st.index }),
      onName: (name) => renameStageBests(name),
      onTick: (k) => audio.tally(k),
      onLine: (i) => audio.plip(3 + i * 2, 8),
      onStar: (i) => {
        audio.plip(i * 2, 6); // each star a step higher
        if (i === 2) audio.shootingStar();
        haptic(i === 2 ? 'chain' : 'lock');
      },
      onRevenge: () => {
        audio.toonEarned();
        haptic('chain');
      },
    },
  );
}

/** The Journey Champion party (3.24+): fireworks, the podium and the badge, over whatever is on screen. */
function openChampion(kind?: ChampKind | null, onClose?: () => void): void {
  showChampion(
    {
      onClose,
      onBoom: (big) => {
        audio.firework(big);
        if (big) haptic('lock');
      },
      onCheer: () => {
        audio.prize(1);
        haptic('chain');
      },
      onUi: () => audio.ui(),
    },
    kind ?? undefined,
  );
}

/** The first clear ever (3.1+): How points work is offered on its result card (no longer before the first level). */
const firstClearPoints = (): PointsInfo | null => {
  try {
    return localStorage.getItem(POINTS_SEEN) ? null : curPoints() ?? null;
  } catch {
    return null;
  }
};
/** How far a lost level got, for the loss card. */
const poppedOf = (g: Game) => ({ n: Math.max(0, g.startJellies - g.jellies), of: g.startJellies });

/** The result card's count-up sounds. */
const tallySounds = { tick: (k: number) => audio.tally(k), line: (i: number) => audio.plip(3 + i * 2, 8) };

/** A candy's picture for the Candy Kitchen's guide and cards, drawn by the jar's own art. */
const candyPics = new Map<string, string>();
function candyPic(size: 1 | 2 | 3 | 4, color: Color): string {
  const key = `${size}${color}`;
  let url = candyPics.get(key);
  if (!url) {
    const g = new Graphics();
    if (size === 4) drawGrand(g, 80, 80, 70, 0);
    else drawCandy(g, size, color, 80, 80, 150, { t: 0 });
    const canvas = app.renderer.extract.canvas({ target: g, resolution: 1, antialias: true }) as HTMLCanvasElement;
    url = canvas.toDataURL();
    g.destroy();
    candyPics.set(key, url);
  }
  return url;
}

/** The Candy Kitchen's picture guide (4.4+), over the map or a paused stage; `after` runs when it's closed. */
function kitchenGuide(after: () => void, label = 'Back'): void {
  seen('jellyjar.seen.kitchen');
  showKitchenGuide(candyPic, () => {
    audio.ui();
    after();
  }, label);
}

function toMenu(view: 'home' | 'new' | 'settings' | 'help' = 'home'): void {
  closePractice();
  closeChampion();
  reloadIfStale(); // a file failed to load because the site moved on to a newer build: back on the menu is a safe moment
  hideTip();
  roundOnScreen = false;
  clearBeaten();
  paused = true;
  setInputEnabled(false);
  audio.stopMusic();
  hideStageCard();
  applyTheme(settings.level);
  audio.menuMode(true); // calm, bubbly menu music (from the first touch: browsers wait for one)
  warmRelay(); // the hosted room server sleeps when idle: start waking it now, in case Versus is next
  showMenu(settings, run, {
    onContinue: () => {
      audio.ui();
      continueRun();
    },
    onNewGame: (s, start) => {
      applySettings(s);
      audio.ui();
      newRun(s, start);
    },
    onChange: applySettings,
    onPractice: (from) => {
      audio.ui();
      startPractice(from);
    },
    onVersus: enterVersus,
    onJourney: () => {
      audio.ui();
      hideAway();
      openJourney();
    },
    onKitchen: () => {
      audio.ui();
      hideAway();
      openJourney({ kitchen: true });
    },
    onStage: (index) => {
      audio.ui();
      hideAway();
      openJourney({ focus: index, card: index });
    },
    beaten: () => beatenAlerts().filter((a) => !inKitchen(a.stage)).length,
    beatenKitchen: () => beatenAlerts().filter((a) => inKitchen(a.stage)).length,
    beatenEndless: () => endlessAlerts().length,
    onPreview: previewMusic,
    onPop: () => {
      audio.unlock();
      audio.pop(1);
      haptic('lock');
    },
    onBump: () => {
      const t = performance.now();
      if (t - lastBump < 120) return; // a flurry of bumps shouldn't machine-gun
      lastBump = t;
      audio.squeak(Math.random() < 0.5 ? 1 : -1);
    },
    onParty: () => {
      audio.toonEarned();
      haptic('chain');
    },
    onBoing: () => {
      audio.unlock();
      audio.boing(0.06);
      haptic('lock');
    },
  }, view);
  if (awayPending) maybeShowAway();
}

/* ---- 2.7: "While you were away…" — someone passed your best on a Journey stage (net/beaten.ts) ---- */
setBests(() => Object.fromEntries(Object.entries(loadJourney()).map(([id, b]) => [id, b.score])));
setEndlessSpeeds(() => [...new Set(loadScores().map((e) => e.speed))]);
/** Took an Endless place back (2.8+): the result card's cheer. */
const onEndlessRevenge = () => {
  audio.toonEarned();
  haptic('chain');
};
let awayPending = false;
const onHome = () => mode === 'solo' && !roundOnScreen && !journeyShown() && !!document.querySelector('.home-panel');
/** Show the unseen alerts now if the home screen's up; otherwise the next time it is. */
function maybeShowAway(): void {
  const list = unseen();
  if (!list.length) return void (awayPending = false);
  if (!onHome() || awayShown()) return void (awayPending = true);
  awayPending = false;
  showAway(list, {
    onPlay: (index) => {
      markSeen();
      audio.ui();
      startStage(index);
    },
    onEndless: (speed) => {
      markSeen();
      audio.ui();
      // a saved run at that speed carries on; otherwise Get ready opens on that speed (nothing's thrown away)
      if (run && run.speed === speed) {
        hideOverlay();
        continueRun();
      } else {
        settings.speed = speed;
        saveSettings(settings);
        toMenu('new');
      }
    },
    onLater: () => {
      markSeen();
      audio.ui();
    },
  });
  audio.unlock();
  audio.dunDun();
  haptic('garbageWarn');
}
/** Look for passes (throttled inside), and show any new ones. */
function lookForBeaten(force = false): void {
  void checkBeaten(force).then((has) => has && maybeShowAway());
}

let previewTimer: number | undefined;
let lastBump = 0;
/** The Get ready card's music sample: the chosen style plays for a few seconds, then stops (null stops it now). */
function previewMusic(style: 'original' | 'fever' | null): void {
  window.clearTimeout(previewTimer);
  audio.stopMusic();
  audio.setMusicOn(settings.music);
  audio.setStyle(settings.fever ? 'fever' : 'original');
  if (!style) return audio.menuMode(true); // the sample's over: back to the menu music
  audio.unlock();
  audio.resume();
  audio.setMusicOn(true); // a sample plays even if music is switched off, so you can hear what you'd get
  audio.setStyle(style);
  audio.startMusic();
  previewTimer = window.setTimeout(() => previewMusic(null), 8000);
}

function togglePause(): void {
  if (mode === 'versus') return versusMenu();
  if (!game || game === abandoned || game.phase === 'won' || game.phase === 'lost') return;
  if (practice) {
    if (paused) {
      hideOverlay();
      resume();
      return;
    }
    paused = true;
    setInputEnabled(false);
    audio.suspend();
    hideTip();
    showPracticePause(settings, resume, () => {
      resume();
      practiceJar();
    }, leavePractice, (s) => {
      applySettings(s);
      if (practice?.drill === -1) showPracticeStep();
    });
    return;
  }
  if (paused) {
    hideOverlay();
    resume();
  } else {
    paused = true;
    setInputEnabled(false);
    audio.suspend();
    hideTip();
    if (journeyIdx !== null) {
      const i = journeyIdx;
      const jarNo = duet?.jar;
      const card = () => showStagePause(settings, ALL_STAGES[i].id, resume, () => leaveStage(() => startStage(i, jarNo)), () => leaveStage(() => openJourney({ focus: i })), applySettings, curPoints(), ALL_STAGES[i].kitchen ? () => kitchenGuide(card) : undefined);
      card();
    } else showPause(settings, resume, quitLevel, applySettings, saveAndExit, curPoints());
  }
}

/** A solo game ended by quitting: it can never be resumed. */
let abandoned: Game | null = null;

/**
 * Put the run on the score board and clear it: the next run starts over at Level 1.
 * Used for an overflow and for quitting mid-level (so quitting can't dodge an overflow).
 */
function endRun(g: Game): { entry: ScoreEntry; rank: number; total: number; postId: string | null } {
  const total = runTotal();
  const entry: ScoreEntry = { name: loadName(), score: total, level: g.level, speed: g.speed, date: Date.now(), ...(run?.start ? { start: run.start } : {}) };
  const rank = addScore(entry);
  const postId = settings.worldScores ? queuePost(entry) : null; // the world leaderboard, if the game has one
  run = null;
  saveRun(null);
  settings.level = 0;
  saveSettings(settings);
  return { entry, rank, total, postId };
}

/** A world top-3 finish: fanfare, the Jellies cheer, and a happy buzz. */
function onPrize(place: 1 | 2 | 3): void {
  audio.prize(place);
  haptic('chain');
}

/** End run from the pause screen: the level wasn't passed, so it gets the sad sting, and the run is over. */
function quitLevel(): void {
  const g = game;
  if (!g || mode !== 'solo' || g.phase === 'won' || g.phase === 'lost') return toMenu();
  audio.lose();
  abandoned = g;
  roundOnScreen = false;
  audio.stopMusic();
  const { entry, rank, total, postId } = endRun(g);
  askToKeepData(); // 3.30+: once, on the first result card
  showResult({ won: false, quit: true, levelScore: g.score, total, next: null, entry, rank, postId }, () => newRun(settings), () => toMenu(), onPrize, tallySounds, onEndlessRevenge);
}

/** Leave a Journey stage from the pause screen (restart, or back to the map): nothing is lost or kept. */
function leaveStage(then: () => void): void {
  if (game) abandoned = game;
  audio.stopMusic();
  then();
}

/** Pause → Save & exit: the level is kept exactly as it is, and the menu's Continue picks it up. */
function saveAndExit(): void {
  const saved = saveMidLevel();
  if (!saved) return toMenu();
  audio.ui();
  // 3.30+: storage full or blocked: say so and stay on the pause card, rather than claim it saved and lose the run
  if (saved === 'failed') return toast("Couldn't save: this browser's storage is full or blocked", 5);
  toast('Run saved. Continue picks up right here.');
  toMenu();
}

/**
 * After a pause the Drop holds still this long (3.30+), with "Ready…" then "Go!", so the thumb can get from the
 * Resume button back to the jar. Before 3.30 gravity started on the very frame the pause card closed.
 */
const READY_S = 0.6;
/** When the after-pause hold ends (`time`); 0: none. */
let readyUntil = 0;

function resume(): void {
  paused = false;
  setInputEnabled(true);
  audio.resume();
  if (game && game.active && !introPending && game.phase !== 'won' && game.phase !== 'lost') {
    readyUntil = time + READY_S;
    jar.ready(false);
  }
}

document.getElementById('pause-btn')!.addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !paused && mode === 'solo') togglePause();
  if (!document.hidden) lookForBeaten(); // back from the background: anyone pass you meanwhile?
  // the phone may close the app while it's in the background: keep the level so Continue can pick it up
  if (document.hidden && roundOnScreen) saveMidLevel();
});
// Sound can only start after the player's first touch (browser rule): that first touch, anywhere, wakes
// the audio, and the menu music fades in. The installed app may start it at once.
for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) document.addEventListener(ev, () => audio.unlock(), { capture: true, once: true });
if (NATIVE) audio.unlock();
// 3.8+: every later touch (and coming back into view) restarts sound the system stopped behind the game's back
for (const ev of ['pointerdown', 'keydown'] as const) document.addEventListener(ev, () => audio.wake(), { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) audio.wake();
});

// world scores that couldn't go up when the run ended (offline) go now, or when the phone's back online
void flushPosts();
window.addEventListener('online', () => void flushPosts());
window.addEventListener('pagehide', () => {
  if (roundOnScreen) saveMidLevel();
});


const shown = { score: -1, jellies: -1 };

// ------------------------------------------------------------------ score juice (2.3+)

/** The number in the top bar: it rolls toward the score, less whatever is still flying in. */
let scoreRoll = 0;
const hudScoreStat = hud.score.closest('.stat') as HTMLElement;
function setScoreShown(v: number): void {
  scoreRoll = v;
  if (v === shown.score) return;
  const grew = v.toLocaleString().length !== hud.score.textContent?.length;
  hud.score.textContent = v.toLocaleString();
  if (grew) fitHud();
  shown.score = v;
  starBar(v);
  bestCheck(v);
}
// ------------------------------------------------------------------ par meter
const parLeft = parEl.querySelector<HTMLElement>('.pb-left')!;
const parW = parEl.querySelector<HTMLElement>('.pb-w')!;
const parPts = parEl.querySelector<HTMLElement>('.pb-pts')!;
const parFill = parEl.querySelector<HTMLElement>('.pb-fill')!;
let parFor: Game | null = null;
let parDrops = -1;
let parState = '';
let parShown = 0;
/** What the under-par bonus is worth right now, as the game will work it out at the end. */
const parBonus = (g: Game) => Math.min(PAR_CAP, Math.max(0, g.par - g.drops) * PAR_POINTS) * SPEEDS[g.speed].scoreMult;
function parSetup(): void {
  const on = mode === 'solo' && !!game && game.par > 0;
  jar.setParRoom(on);
  parFor = null;
  parDrops = -1;
  parTick();
}
/** The meter's words, long and short ("Drops to par", "to par"): `fitPar` picks what fits. */
let parWords: [string, string] = ['Drops to par', 'to par'];
/**
 * Small phones give the meter as little as 130 px (and the landscape side meter is a small box): drop words until it fits. Steps: the whole line,
 * then without the "bonus" word, then "12 to par +240", then just "12 to par" (the count matters most).
 */
function fitPar(): void {
  if (parEl.classList.contains('hidden')) return;
  const txt = parEl.querySelector<HTMLElement>('.pb-txt')!;
  const room = parEl.clientWidth - 10;
  const side = parEl.classList.contains('side');
  for (let step = 0; step < 4; step++) {
    parEl.dataset.fit = String(step);
    parW.textContent = parWords[step >= 2 ? 1 : 0];
    // the side meter (landscape) may wrap to two lines: there it's the height that has to fit
    if (side ? txt.offsetHeight <= parEl.clientHeight : txt.scrollWidth <= room) return;
  }
}
/** The stage card just left: the par meter bounces and glows once, so the eye lands on it (3.15+). */
function parSpotlight(): void {
  if (mode !== 'solo' || !game?.par || parEl.classList.contains('hidden')) return;
  parEl.classList.remove('spot');
  void parEl.offsetWidth;
  parEl.classList.add('spot');
}
function parTick(): void {
  const g = game;
  if (!g || mode !== 'solo' || !g.par) return;
  if (g === parFor && g.drops === parDrops) return;
  const first = g !== parFor;
  parFor = g;
  parDrops = g.drops;
  const left = g.par - g.drops;
  const bonus = parBonus(g);
  const k = Math.max(0, left) / g.par;
  const state = left < 0 ? 'over' : left === 0 ? 'par' : k < 0.2 ? 'hurry' : k < 0.5 ? 'ok' : 'good';
  // "9 Drops to par +180"; then "Par reached: no bonus", "3 over par: no bonus"
  parLeft.textContent = left !== 0 ? Math.abs(left).toLocaleString('en-US') : '';
  parWords = left > 0 ? [left === 1 ? 'Drop to par' : 'Drops to par', 'to par'] : left === 0 ? ['Par reached:', 'Par reached'] : ['over par:', 'over par'];
  // Rainbow Ribbon's Drop Budget: par is the limit, so the meter counts the Drops left
  if (g.dropLimit && left > 0) parWords = [left === 1 ? 'Drop left' : 'Drops left', 'left'];
  parPts.textContent = left > 0 ? `+${bonus.toLocaleString('en-US')}` : 'no bonus';
  parEl.classList.toggle('nob', left <= 0);
  fitPar();
  parFill.style.width = `${(k * 100).toFixed(1)}%`;
  if (state !== parState) {
    parEl.classList.remove('good', 'ok', 'hurry', 'par', 'over');
    parEl.classList.add(state);
    // crossing into a worse band: a little wobble so the eye catches it
    if (!first && parState) {
      parEl.classList.remove('shift');
      void parEl.offsetWidth;
      parEl.classList.add('shift');
      if (state === 'over') audio.ui();
    }
    parState = state;
  }
  if (!first && left >= 0) {
    // the bonus melts a drip: the number squishes and a "−20" drips off it (not while it's still over the cap)
    parEl.classList.remove('melt');
    void parEl.offsetWidth;
    parEl.classList.add('melt');
    if (bonus < parShown) {
      const d = document.createElement('em');
      d.className = 'pb-drip';
      d.textContent = `−${(parShown - bonus).toLocaleString('en-US')}`;
      parEl.appendChild(d);
      setTimeout(() => d.remove(), 900);
    }
  }
  parShown = bonus;
}

function rollScore(dt: number): void {
  if (!game || mode !== 'solo') return;
  const goal = runTotal() - jar.fx.inFlight();
  if (goal < scoreRoll) return setScoreShown(goal);
  if (goal === scoreRoll) return;
  // quick at first, easing in, never slower than a few points a frame
  const step = Math.max(Math.ceil((goal - scoreRoll) * Math.min(1, dt * 9)), Math.ceil(dt * 60));
  setScoreShown(Math.min(goal, scoreRoll + step));
}
jar.fx.scoreTarget = () => {
  if (mode !== 'solo' || !roundOnScreen) return null;
  const r = hud.score.getBoundingClientRect();
  if (!r.width) return null;
  const cr = app.canvas.getBoundingClientRect();
  return { x: r.left + Math.min(r.width, 44) / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
};
jar.fx.onScoreArrive = (_value, tier) => {
  hudScoreStat.classList.remove('gain', 'gain1', 'gain2', 'gain3');
  void hudScoreStat.offsetWidth;
  hudScoreStat.classList.add('gain', `gain${tier}`);
  if (tier >= 1) audio.plip(2 + tier, 8);
  if (tier >= 2) haptic('lock');
};
jar.fx.onScoreTick = (_tier, k) => audio.plip(Math.round(k * 5), 9);

/** Journey: a thin bar under the score fills toward ★★ and ★★★; each star pops as the score crosses it. */
const starEl = document.createElement('div');
starEl.id = 'hud-stars';
starEl.className = 'hidden';
starEl.innerHTML = '<i></i><b class="s2" title="★★">★</b><b class="s3" title="★★★">★</b>';
hudEl.appendChild(starEl);
const starFill = starEl.querySelector('i')!;
let starGot = 0;
function starSetup(): void {
  starGot = 0;
  const st = journeyIdx !== null ? ALL_STAGES[journeyIdx] : null;
  starEl.classList.toggle('hidden', !st);
  if (!st) return;
  const top = st.targets[1] * 1.08;
  starEl.style.setProperty('--s2', `${(st.targets[0] / top) * 100}%`);
  starEl.style.setProperty('--s3', `${(st.targets[1] / top) * 100}%`);
  for (const b of starEl.querySelectorAll('b')) b.classList.remove('got', 'pop', 'late');
  starFill.style.width = '0%';
}
function starBar(v: number): void {
  if (journeyIdx === null || mode !== 'solo') return;
  const st = ALL_STAGES[journeyIdx];
  starFill.style.width = `${Math.min(100, (v / (st.targets[1] * 1.08)) * 100)}%`;
  // in the Candy Kitchen ★★★ takes its score within par: past it the star fades out (4.7+)
  const late = !!st.kitchen && !!game && game.drops > st.par;
  starEl.querySelector('.s3')!.classList.toggle('late', late);
  if (late) starEl.querySelector('.s3')!.classList.remove('got', 'pop');
  const got = v >= st.targets[1] && !late ? 2 : v >= st.targets[0] ? 1 : 0;
  while (starGot < got) {
    starGot++;
    const b = starEl.querySelector<HTMLElement>(starGot === 1 ? '.s2' : '.s3')!;
    b.classList.add('got', 'pop');
    audio.plip(starGot * 3, 6);
    if (starGot === 2) audio.shootingStar();
    haptic('chain');
    jar.celebrate(starGot === 1 ? '★★ reached!' : st.kitchen ? '★★★ score!' : '★★★ reached!', [0xffd34d, 0xffffff]);
  }
}

/** New personal best during play: Endless runs a ribbon across the jar; Journey a smaller cheer. */
let bestMark = 0;
let bestFired = true;
function bestSetup(): void {
  if (journeyIdx !== null) {
    bestMark = loadJourney()[ALL_STAGES[journeyIdx].id]?.score ?? 0;
    bestFired = bestMark <= 0;
    return;
  }
  if (!run?.banked) bestFired = false;
  bestMark = Math.max(0, ...loadScores().map((e) => e.score));
  if (bestMark <= 0 || runTotal() > bestMark) bestFired = true;
}
const ribbon = document.createElement('div');
ribbon.id = 'bestribbon';
ribbon.className = 'hidden';
ribbon.innerHTML = '<span>NEW BEST!</span>';
appEl.appendChild(ribbon);
function bestCheck(v: number): void {
  if (bestFired || practice || mode !== 'solo' || v <= bestMark) return;
  bestFired = true;
  audio.shootingStar();
  haptic('chain');
  if (journeyIdx !== null) {
    jar.celebrate('New best!', [0x9ff3e0, 0xffffff]);
    return;
  }
  jar.celebrate(null, [0xffd34d, 0xffffff], true);
  ribbon.classList.remove('hidden', 'go');
  void ribbon.offsetWidth;
  ribbon.classList.add('go');
  setTimeout(() => ribbon.classList.add('hidden'), 2000);
}

jar.onParty = (level) => {
  const bd = document.getElementById('backdrop')!;
  bd.classList.remove('party');
  void bd.offsetWidth;
  bd.style.setProperty('--party', String(0.12 + level * 0.04));
  bd.classList.add('party');
};
jar.onStreak = (n, broke) => {
  if (n === 3 || n === 5 || n === 10 || (n > 10 && n % 5 === 0)) {
    audio.plip(Math.min(7, 2 + Math.floor(n / 3)), 8);
    if (n >= 5) haptic('lock');
  }
  if (broke >= 3) audio.ui();
};
function bump(el: HTMLElement): void {
  el.classList.remove('bump');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('bump');
}

function updateHud(animate = true): void {
  if (!game) return;
  hud.level.textContent = practice ? '' : duet ? `Jar ${jarName(duet.jar)}` : journeyIdx !== null ? ALL_STAGES[journeyIdx].label : String(game.level + 1);
  // solo: the whole run's score. It rolls up as each pop's points fly in (rollScore, every frame); a new
  // level or run (animate false) snaps straight to it
  if (!animate || mode !== 'solo') setScoreShown(runTotal());
  if (game.jellies !== shown.jellies) {
    hud.jellies.textContent = String(game.jellies);
    if (animate) bump(hud.jellies);
    shown.jellies = game.jellies;
  }
}

function setMood(mood: 'danger' | 'won' | null): void {
  document.body.classList.toggle('danger', mood === 'danger');
  document.body.classList.toggle('won', mood === 'won');
}

jar.onPlip = (i, n) => audio.plip(i, n);
jar.onToonSay = (kind, text, seconds) => audio.toonTalk(kind, text, seconds);
// a blob wears a name tag (what it does) the first time it shows up in a run; on dev test stages, every time
jar.firstMeet = (kind) => {
  if (staged) return true;
  if (journeyIdx !== null) return !seen(`jellyjar.jmet.${kind}`); // Journey: the first time you meet each one there
  if (mode !== 'solo' || !run || run.toonsMet?.includes(kind)) return false;
  run.toonsMet = [...(run.toonsMet ?? []), kind];
  saveRun(run);
  return true;
};
jar.onLastWords = (color, text, seconds) => void audio.jellyTalk(color, text, seconds);
jar.onHi = (color, word) => void audio.jellyTalk(color, word, Math.min(0.5, 0.2 + word.length * 0.035));
jar.onBored = (act, color) => {
  if (act === 'yawn') audio.yawn(color);
  else if (act === 'gum') audio.gumPop();
  else void audio.jellyTalk(color, 'boo!', 0.35);
};
jar.onLand = () => audio.land(game?.active?.a ?? 0);
jar.onSettle = (color, rows, count) => audio.settle(color, rows, count);
jar.onOof = (color) => audio.hmph(color);
jar.onGarbageArmed = () => audio.garbageArm();
let bumpSoundAt = -9;
/** The efficiency bonus of the level just cleared (for the result card's breakdown). */
let lastBonus: (Extract<GameEvent, { type: 'levelBonus' }> & { game: Game }) | null = null;
const bonusOf = (g: Game) =>
  lastBonus?.game === g
    ? {
        speedBonus: lastBonus.speedBonus, cleanBonus: lastBonus.cleanBonus, under: lastBonus.par - lastBonus.drops, par: lastBonus.par, drops: lastBonus.drops, per: PAR_POINTS * SPEEDS[g.speed].scoreMult,
        rushExtra: lastBonus.rushExtra, crashBonus: lastBonus.crashBonus, crashPops: lastBonus.crashPops, crashes: lastBonus.crashes,
        // a full meter left unused: Endless carries it to the next level, Journey doesn't
        rushLeft: lastBonus.rushLeft ? (journeyIdx === null ? ('saved' as const) : ('unused' as const)) : undefined,
      }
    : null;
/** The game whose "one Jelly left" sting has played. */
let lastOneFor: Game | null = null;

/**
 * 3.27+: a Toon Blob plays its short show once its full show has been seen on this device and, in a run, this run
 * has already watched that kind go off. A test stage always plays it in full.
 */
function quickToonShow(kind: ToonKind): boolean {
  if (mode !== 'solo' || staged || !cineSeen(CINE_TOON + kind)) return false;
  return !run || !!run.toonsFired?.includes(kind);
}

function onGameEvents(events: GameEvent[]): void {
  // before the jar and the audio read the show's length
  for (const e of events) if (e.type === 'toonFire' && quickToonShow(e.kind)) game!.quickToonFire();
  const { wiped } = jar.onEvents(events, game!);
  if (wiped.length) setTimeout(() => audio.faint(), 120);
  for (const e of events) {
    if (practice) {
      const act: PracticeAct | null = e.type === 'move' || e.type === 'rotate' ? e.type : e.type === 'hardDrop' ? 'drop' : e.type === 'guideWait' ? 'guide' : null;
      if (act) practiceAct(act);
    }
    switch (e.type) {
      case 'bump':
        // held moves retry every frame against a wall: squeak once, not every frame
        if (time - bumpSoundAt > 0.3) {
          bumpSoundAt = time;
          audio.squeak(e.dir);
          haptic('move');
        }
        break;
      case 'move':
        audio.move(game?.active?.a ?? 0);
        haptic('move');
        break;
      case 'toonMove':
        audio.move(2);
        haptic('move');
        break;
      case 'toonDrop':
        audio.hardDrop(6);
        break;
      case 'rotate':
        audio.rotate(e.quick);
        haptic('rotate');
        break;
      case 'hardDrop':
        audio.hardDrop(e.rows);
        break;
      case 'guideWait':
        // hold to guide: the Drop reached your finger and is waiting there
        haptic('rotate');
        break;
      case 'lock':
        audio.lock();
        haptic('lock');
        break;
      case 'clear':
        if (e.finale) {
          audio.finale(FINALE_FRAMES / FPS);
          haptic('clear');
          break;
        }
        audio.clear(e.chain, e.jellies);
        if (e.chain >= 2) audio.jellyOoh(e.chain);
        if (e.chain >= 2) audio.boing(0.02 + e.chain * 0.012);
        if (e.chain >= 2) hapticChain(e.chain);
        else haptic('clear');
        break;
      case 'pop':
        audio.pop(e.cells.length, e.cells.filter((c) => c.kind === 'jelly').map((c) => c.color));
        if (game && game.jellies === 1 && lastOneFor !== game) {
          lastOneFor = game;
          setTimeout(() => audio.lastOne(), 350);
        }
        if (e.cells.some((c) => c.candy) && !seen('jellyjar.seen.gumpop')) tip('Popped! A Gumdrop matched with its own color clears right out of the way.', 6);
        updateHud();
        break;
      case 'candyMade':
        setTimeout(() => audio.plip(1, 8), 60);
        updateHud();
        break;
      case 'candyMerge': {
        // a run up the scale: longer and higher for bigger candy; a Grand Pop gets the fireworks
        const steps = e.into ? e.into.size + 1 : 7;
        for (let i = 0; i < steps; i++) setTimeout(() => audio.plip(i + (e.into?.size ?? 1), 9), i * 75);
        const f = feast(e);
        // a pop for each Jelly as it goes down, climbing, and a happy boing when it's full
        f.ring.forEach((_, i) => setTimeout(() => audio.plip(i + 2, 11), ((f.first + f.step * i + f.reach) * 1000) / 60));
        setTimeout(() => {
          if (e.into) audio.boing(0.03 * e.into.size + 0.006 * e.jellies);
          else {
            audio.firework(true);
            audio.jellyOoh(4);
          }
          if (e.into?.size === 3 || e.jellies >= 5) audio.jellyOoh(3);
          if (e.into?.size === 3 && !seen('jellyjar.seen.jaw')) tip('A Jawbreaker rolls! Land a piece against one side to send it bowling the other way.', 7);
          haptic(e.into && e.into.size < 3 && e.jellies < 5 ? 'clear' : 'chain');
          updateHud();
        }, e.into ? Math.max(280, (f.done * 1000) / 60) : 720);
        break;
      }
      case 'untied':
        for (let i = 0; i < 3; i++) setTimeout(() => audio.plip(i * 2, 9), i * 60);
        audio.jellyOoh(2);
        haptic('chain');
        break;
      case 'flow':
        audio.boing(0.015);
        break;
      case 'roll':
        audio.boing(0.05);
        haptic('clear');
        break;
      case 'flatten':
        audio.pop(e.cells.length, e.cells.filter((p) => p.kind === 'jelly').map((p) => p.color));
        haptic('clear');
        updateHud();
        break;
      case 'rollEnd':
        audio.hardDrop(6);
        haptic('garbageLand');
        updateHud();
        break;
      case 'orderFilled':
        audio.toonEarned();
        haptic('chain');
        break;
      case 'rattleReady':
        audio.rushReady();
        haptic('clear');
        if (!seen('jellyjar.seen.rattle')) tip('Shake the Jar is ready! Every Jelly comes loose and the whole jar settles.', 7);
        break;
      case 'rattle':
        for (let i = 0; i < 6; i++) setTimeout(() => audio.boing(0.03 + i * 0.008), i * 95);
        audio.jellyOoh(3);
        haptic('chain');
        break;
      case 'attack':
        if (mode === 'versus') {
          net.send({ t: 'attack', colors: [...e.attack.colors], columns: [...e.attack.columns] }); // the referee picks the target
        }
        break;
      case 'squishLand':
        audio.squishLand(e.rows);
        audio.boing(0.05);
        haptic('garbageLand');
        break;
      case 'giftIn':
        if (e.cells.length) audio.toonEarned();
        haptic('garbageLand');
        break;
      case 'garbageIn':
        audio.garbageLand();
        audio.boing(0.045);
        haptic('garbageLand');
        break;
      case 'speedUp':
        audio.speedUp();
        break;
      case 'chameleon':
        // Rainbow Ribbon: the Jellies shift flavor
        [0, 1, 2].forEach((i) => setTimeout(() => audio.plip(2 + i * 2, 7), i * 60));
        haptic('clear');
        break;
      case 'relayJar':
        audio.stageIn();
        audio.rushReady();
        haptic('chain');
        updateHud(false);
        break;
      case 'toonEarned':
        audio.toonEarned();
        if (mode === 'solo' && run) {
          run.toonLast = e.kind; // the next level's first blob won't be this one
          saveRun(run);
        }
        haptic('clear');
        break;
      case 'toonIn':
        audio.toonIn();
        break;
      case 'toonFire':
        // 3.8+: from the second blast of a kind on this device, a tap can cut the hold after it short
        toonHoldSkippable = cineSeen(CINE_TOON + e.kind);
        cineMark(CINE_TOON + e.kind);
        if (mode === 'solo' && run && !run.toonsFired?.includes(e.kind)) {
          run.toonsFired = [...(run.toonsFired ?? []), e.kind];
          saveRun(run);
        }
        audio.toonFire(e.kind, game!.clearFrames / FPS);
        haptic('chain');
        break;
      case 'rushReady':
        audio.rushReady();
        haptic('clear');
        if (!seen('jellyjar.seen.rush')) {
          // first time: stop, let the button light up for a beat, then ease the explainer in
          // (the cascade carries on after)
          paused = true;
          setInputEnabled(false);
          const shownFor = game;
          setTimeout(() => {
            if (game !== shownFor || !paused) return;
            audio.suspend();
            showRushIntro(resume, () => {
              resume();
              rushPending = true;
            }, touchSeen);
          }, 1300); // after the ready chime has rung
        }
        break;
      case 'rushStart':
        audio.rushStart();
        haptic('chain');
        break;
      case 'rushEnd':
        audio.rushEnd();
        rechargeTip();
        break;
      case 'sugarCrash':
        if (e.pops > 0) {
          setTimeout(() => audio.sugarCrash(e.pops), 350);
          haptic('chain');
        }
        break;
      case 'levelBonus':
        lastBonus = { game: game!, ...e };
        if (e.speedBonus > 0) setTimeout(() => [0, 1, 2].forEach((i) => setTimeout(() => audio.plip(i * 3, 9), i * 70)), 500);
        if (e.clean) setTimeout(() => audio.shootingStar(), 950);
        break;
      case 'shakeEarned':
        setTimeout(() => audio.shakeEarned(), 1300);
        {
          // first time (3.4+): once "Sugar Shake earned!" has had its moment, pause and say what it does. The flag is
          // only set when the card shows, so a level that ends (or a pause) in the meantime doesn't use it up.
          const shownFor = game;
          setTimeout(() => {
            if (game !== shownFor || paused || mode !== 'solo' || seen('jellyjar.seen.shake')) return;
            paused = true;
            setInputEnabled(false);
            hideTip();
            audio.suspend();
            showShakeIntro(resume);
          }, 2700);
        }
        break;
      case 'shake':
        audio.sugarShake();
        haptic('lose');
        break;
      case 'won':
      case 'lost': {
        const won = e.type === 'won';
        const g = game!;
        if (practice) {
          // the Practice Jar never ends: an empty jar or a full one, and a fresh jar comes in
          paused = true;
          setInputEnabled(false);
          if (won) {
            audio.win();
            haptic('win');
          } else haptic('lose');
          toast(won ? 'All popped! Here comes a fresh jar.' : 'Full up! Here comes a fresh jar.');
          const p = practice;
          setTimeout(() => practice === p && game === g && practiceJar(), won ? 1700 : 1000);
          break;
        }
        paused = true;
        setInputEnabled(false);
        audio.stopMusic();
        setMood(won ? 'won' : null);
        if (won) {
          audio.win();
          audio.jellyAah();
        }
        else audio.lose();
        haptic(won ? 'win' : 'lose');
        updateHud();
        if (mode === 'versus') {
          net.send({ t: 'result', outcome: won ? 'cleared' : 'toppedOut' });
          break;
        }
        if (journeyIdx !== null) {
          scheduleResult(() => game === g && stageOver(g, won), g.finaleNow ? 2700 : 1900);
          break;
        }
        const next = won ? Math.min(LAST_LEVEL, g.level + 1) : 0;
        const ni = stageInfo(next);
        let total = runTotal();
        let entry: ScoreEntry = { name: loadName(), score: total, level: g.level, speed: g.speed, date: Date.now() };
        let rank: number | undefined;
        let postId: string | null = null;
        if (won) {
          // bank the level and save, so Continue picks up at the next level
          // (the Toon Blob bag and who's been met carry over too: they used to be dropped here, reshuffling the blobs)
          run = { level: next, speed: g.speed, banked: total, rush: g.rushing ? 0 : g.rushMeter, rushCooldown: g.rushing ? RUSH_COOLDOWN_DROPS : g.rushCooldown, shakeHeld: g.shakeHeld, shakeUsed: g.shakeUsed, start: run?.start, season: SEASON, toonBag: run?.toonBag, toonLast: run?.toonLast, toonsMet: run?.toonsMet, toonsFired: run?.toonsFired };
          saveRun(run);
        } else {
          // overflow ends the run for good: onto the score board, and the next run starts over at Level 1
          ({ entry, rank, total, postId } = endRun(g));
        }
        askToKeepData(); // 3.30+: once, before the first result card
        scheduleResult(
          () =>
            showResult(
              { won, levelScore: g.score, total, next: won ? `Level ${ni.display} · ${ni.theme.name}` : null, entry, rank, postId, bonus: won ? bonusOf(g) : null, popped: won ? null : poppedOf(g), points: won ? firstClearPoints() : null },
              () => (won ? startLevel(next) : newRun(settings)),
              () => toMenu(),
              onPrize,
              tallySounds,
              onEndlessRevenge,
            ),
          g.finaleNow ? 2700 : 1900, // after a final bow, let its ghost finish blowing kisses
        );
        break;
      }
    }
  }
}

// ------------------------------------------------------------------ Sugar Rush

/** A Rush was asked for (button tap); sent with the next simulation frame. */
let rushPending = false;
const rushBtn = document.getElementById('rushbtn')!;
const rushTime = rushBtn.querySelector<HTMLElement>('.rush-time')!;
const rushTag = rushBtn.querySelector<HTMLElement>('.rush-tag')!;
let rushPopsShown = -1;

/** One-time flags (hints, explainers) kept on this device. */
const inKitchen = (id: string) => id.startsWith('K');
/** A once-only thing has been shown (this only looks; `seen` marks it). */
const localSeen = (key: string): boolean => {
  try {
    return !!localStorage.getItem(key);
  } catch {
    return false;
  }
};
function seen(key: string): boolean {
  try {
    if (localStorage.getItem(key)) return true;
    localStorage.setItem(key, '1');
  } catch {
    /* storage blocked: show it every time rather than never */
  }
  return false;
}

rushBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (!game || paused || rushBtn.classList.contains('hidden')) return;
  if (game.kitchen) {
    if (game.canRattle) rushPending = true;
    else tip(game.rattleReady ? 'Nothing would fall right now, so save your shake' : 'Merging candy fills Shake the Jar', 3);
    return;
  }
  if (game.rushReady) rushPending = true;
  else if (!game.rushing) tip('Pop Jellies and make chains to fill the Sugar Rush meter', 3);
});
rushBtn.addEventListener('contextmenu', (e) => e.preventDefault());

/** A corner button fades right down when Jellies or Drops are under it, so the stack stays readable. */
function fadeCornerButtons(): void {
  const g = game;
  if (jar.dock) {
    // in the dock, under the jar: nothing is ever under them
    rushBtn.classList.remove('under');
    dropBtn.classList.remove('under');
    return;
  }
  const under = (fromLeft: boolean): boolean => {
    if (!g) return false;
    const { cols, rows } = cornerSpan;
    const x0 = fromLeft ? 0 : W - cols;
    const y0 = VISIBLE_H - rows - 1; // a row of margin below the button
    for (let x = x0; x < x0 + cols; x++) for (let y = y0; y < VISIBLE_H; y++) if (g.board.get(x, y)) return true;
    if (g.active) for (const c of dropCells(g.active)) if (c.y >= y0 && c.y < VISIBLE_H && c.x >= x0 && c.x < x0 + cols) return true;
    return false;
  };
  rushBtn.classList.toggle('under', under(true));
  dropBtn.classList.toggle('under', under(false));
}

/** The first time the meter starts filling, point it out. */
function rushFirstFill(g: Game): void {
  if (g.rushEnabled && g.rushMeter > 0 && !g.rushReady && !rushHinted) {
    rushHinted = true;
    if (teach('jellyjar.hint.rush')) tip(`Your pops are filling the Sugar Rush meter (${jar.dock ? 'bottom' : 'top'} left). Fill it up!`, 5);
  }
}
let rushHinted = false;

/**
 * The first time a Rush ends and its recharge starts (3.23+), say what the grey, dozing lollipop means: players saw
 * "Rush recharged" pop up later with no idea what had been recharging. Once per device. It's about what's happening
 * right then, so (like the first-time Sugar Rush card) it doesn't wait for the session's one tip. It waits for
 * "Rush over" and the Sugar Crash payout, and skips (to come next time) when the Rush ended by clearing the level.
 */
const RECHARGE_TIP_KEY = 'jellyjar.hint.recharge';
const RECHARGE_TIP_MS = 1800;
function rechargeTip(): void {
  const g = game;
  if (!g || g.rushCooldown <= 0) return;
  setTimeout(() => {
    if (game !== g || paused || g.phase === 'won' || g.phase === 'lost' || g.rushing || g.rushCooldown <= 0) return;
    if (seen(RECHARGE_TIP_KEY)) return;
    // the live count, so it matches the number on the lollipop (a Drop or two may land while it waits)
    const n = g.rushCooldown;
    tip(`Sugar Rush is recharging: ${n} ${n === 1 ? 'Drop' : 'Drops'} until it can fill again`, 7);
  }, RECHARGE_TIP_MS);
}

/** What the finger grips: the Drop, or the parachuting Toon Blob as a one-wide piece (it can be steered too, 2.0+). */
function steerable(g: Game): ActiveDrop | null {
  const t = g.toonSteer;
  return g.active ?? (t ? { x: t.x, y: t.y, rot: 1, a: 0, b: 0 } : null);
}

let rushShown = '';
/** When the Rush clock last stopped (0: running), and how long it must stay stopped before the badge says so. */
let rushHeldSince = 0;
const RUSH_HELD_SHOW_MS = 300;
/** The Rush second last shown (the final countdown ticks once per second). */
let rushSecs = -1;
/** The Candy Kitchen's Shake the Jar, in Sugar Rush's place: a little jar with a face. It dozes while it fills, then wakes and rattles. */
let shakeJar: HTMLElement | null = null;
function updateShakeJar(g: Game, inIntro: boolean): void {
  if (!shakeJar) {
    shakeJar = document.createElement('span');
    shakeJar.className = 'sjar';
    shakeJar.innerHTML = SHAKE_JAR;
    rushBtn.prepend(shakeJar);
    rushBtn.classList.add('shaker');
    rushBtn.title = 'Shake the Jar (R)';
  }
  const on = g.rattleOn && !inIntro && g.phase !== 'won' && g.phase !== 'lost' && g !== abandoned;
  const state = `${on} ${g.rattleReady}`;
  if (state !== rushShown) {
    rushShown = state;
    rushBtn.classList.toggle('hidden', !on);
    rushBtn.classList.toggle('ready', g.rattleReady);
    rushTag.textContent = g.rattleReady ? 'SHAKE!' : 'SHAKE';
    rushBtn.setAttribute('aria-label', g.rattleReady ? 'Shake the jar' : 'Shake the Jar meter');
  }
  rushBtn.style.setProperty('--meter', g.rattleMeter.toFixed(3));
}

function updateRushButton(inIntro: boolean): void {
  const g = game;
  if (g?.kitchen) return updateShakeJar(g, inIntro);
  const live = !!g && mode === 'solo' && g.rushEnabled && !inIntro && g.phase !== 'won' && g.phase !== 'lost' && g !== abandoned;
  const state = !live ? 'hidden' : g!.rushing ? 'active' : g!.rushReady ? 'ready' : g!.rushCooldown > 0 ? 'recharging' : 'filling';
  if (state !== rushShown) {
    rushShown = state;
    rushBtn.classList.toggle('hidden', state === 'hidden');
    rushBtn.classList.toggle('ready', state === 'ready');
    rushBtn.classList.toggle('active', state === 'active');
    rushBtn.classList.toggle('recharging', state === 'recharging');
    rushBtn.setAttribute('aria-label', state === 'ready' ? 'Start Sugar Rush' : state === 'recharging' ? 'Sugar Rush recharging' : 'Sugar Rush meter');
  }
  rushBtn.classList.toggle('shake', live && g!.shakeHeld);
  if (!live) return;
  // recharging: a grey fill creeps up as Drops land, with the Drops still to go in the middle
  const meter = g!.rushing ? g!.rushFrames / RUSH_FRAMES : state === 'recharging' ? 1 - g!.rushCooldown / RUSH_COOLDOWN_DROPS : g!.rushMeter;
  rushBtn.style.setProperty('--meter', meter.toFixed(3));
  // during a Rush the tag counts its pops and (3.3+) the Sugar Crash they'll pay when it ends, so the bonus can be
  // seen climbing faster and faster; it turns mint once it would earn the Shake
  const pops = g!.rushing ? g!.rushPops : -1;
  if (pops !== rushPopsShown) {
    rushPopsShown = pops;
    if (pops >= 0) {
      const bonus = sugarCrashBase(pops) * SPEEDS[g!.speed].scoreMult;
      const max = pops >= CRASH_MAX_POPS;
      rushTag.innerHTML = `<i>${max ? `${CRASH_MAX_POPS}+` : pops} pop${pops === 1 ? '' : 's'}</i> <b>+${bonus.toLocaleString()}</b>${max ? ' <i>max</i>' : ''}`;
    } else rushTag.textContent = 'RUSH!';
    rushTag.classList.toggle('shake-ok', pops >= SHAKE_MIN_POPS && g!.shakeEnabled && !g!.shakeUsed);
    if (pops > 0) {
      rushTag.classList.remove('bump');
      void rushTag.offsetWidth;
      rushTag.classList.add('bump');
    }
  }
  // 3.21+ the Rush clock stops while nothing can be moved; after a moment (so single pops don't flicker it) the badge
  // shows it's paused
  if (g!.rushing && !g!.rushClockRunning) {
    if (!rushHeldSince) rushHeldSince = performance.now();
  } else rushHeldSince = 0;
  rushBtn.classList.toggle('held', !!rushHeldSince && performance.now() - rushHeldSince > RUSH_HELD_SHOW_MS);
  if (g!.rushing) {
    // a big badge under Lolli; the last 5 s pulse with a tick, the last 3 go red and shake
    const secs = Math.ceil(g!.rushFrames / FPS);
    if (secs !== rushSecs) {
      rushSecs = secs;
      rushTime.textContent = secs <= 3 ? String(secs) : `${secs}s`;
      rushBtn.classList.toggle('final', secs <= 5);
      rushBtn.classList.toggle('final3', secs <= 3);
      if (secs <= 5) {
        rushTime.classList.remove('beat');
        void rushTime.offsetWidth; // restart the pulse
        rushTime.classList.add('beat');
        if (!paused) audio.rushTick(secs <= 3);
      }
    }
  } else {
    rushSecs = -1;
    rushBtn.classList.remove('final', 'final3');
    if (state === 'recharging') rushTime.textContent = String(g!.rushCooldown);
  }
}

// ------------------------------------------------------------------ skippable cinematics (2.0+)

/** Each cinematic plays in full once on this device; after that a tap skips the rest of it. */
const CINE_INTRO = 'jellyjar.cine.intro';
const CINE_BOW = 'jellyjar.cine.bow';
/** 3.8+: one per Toon Blob kind ("jellyjar.cine.toon.boom"…): its blast has played in full on this device. */
const CINE_TOON = 'jellyjar.cine.toon.';
/** The Toon Blob blast going on now has been seen before: a tap may skip the hold after it. */
let toonHoldSkippable = false;
const cineSeen = (k: string) => {
  try {
    return !!localStorage.getItem(k);
  } catch {
    return false;
  }
};
const cineMark = (k: string) => {
  try {
    localStorage.setItem(k, '1');
  } catch {
    /* storage blocked */
  }
};
/** The result card waiting for the final bow to finish (a tap can bring it straight up). */
let pendingResult: { timer: number; show: () => void } | null = null;
/** The bow was skipped: the result card follows right away instead of after the ghost's kisses. */
let bowSkipped = false;

function scheduleResult(show: () => void, ms: number): void {
  if (pendingResult) clearTimeout(pendingResult.timer);
  const p = {
    show,
    timer: window.setTimeout(() => {
      if (pendingResult === p) pendingResult = null;
      cineMark(CINE_BOW);
      show();
    }, bowSkipped ? 350 : ms),
  };
  pendingResult = p;
  bowSkipped = false;
}

/** A tap or Enter: skip the rest of the stage card and pop-in, or of the final bow. Solo only. */
function skipCinematic(): void {
  if (mode !== 'solo' || !game || game === abandoned) return;
  // a special stage's party card: a tap sends it off and brings the stage card on (every time, seen or not)
  const left = specialLeft();
  if (left > 0) {
    introUntil -= left;
    hurrySpecial();
    touch.release();
    return;
  }
  if (startWait !== null && introPending) {
    if (paused || time - startWait < START_GUARD) return;
    startWait = null;
    introUntil = time;
    leaveStageCard();
    jar.skipIntro();
    audio.ui();
    touch.release(); // the tap only starts the round; it doesn't also turn the Drop
    return;
  }
  if (!paused && introPending && time < introUntil && cineSeen(CINE_INTRO)) {
    introUntil = time;
    hideStageCard();
    jar.skipIntro();
    touch.release();
    return;
  }
  if (!paused && toonHoldSkippable && game.skipToonHold()) {
    touch.release(); // the tap only hurries the board on; it doesn't also turn the next Drop
    return;
  }
  if (!cineSeen(CINE_BOW)) return;
  if (pendingResult) {
    const p = pendingResult;
    pendingResult = null;
    clearTimeout(p.timer);
    p.show();
    return;
  }
  if (!paused && game.skipFinale()) {
    bowSkipped = true;
    touch.release();
  }
}
document.getElementById('app')!.addEventListener('pointerdown', (e) => {
  // a stage waiting to start: the pause button (and the score card, which pauses too) isn't a Start
  if (startWait !== null && (e.target as Element).closest('#hud, #pause-btn')) return;
  skipCinematic();
});
window.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) skipCinematic();
});

/** Frame-rate cap off the play screen (see the ticker below). */
const MENU_FPS = 64;
/** The longest frame the clock counts (see the ticker). */
const MAX_FRAME_MS = 100;
app.ticker.add((ticker) => {
  // 3.8+: off the play screen (menus, pause, result cards) nothing moves fast: about 60 fps is plenty, so 120 Hz
  // phones don't draw twice as often for nothing. In play the frame rate is left to the screen. MENU_FPS is 64, not
  // 60: Pixi truncates frame times to whole ms (a 16.7 ms frame counts as 16), so a cap of 60 skips frames on a
  // plain 60 Hz screen; 64 (15.6 ms) never does.
  const cap = game && !paused ? 0 : MENU_FPS;
  if (ticker.maxFPS !== cap) ticker.maxFPS = cap;
  // 3.31+: is drawing at full sharpness keeping up? Only real play counts (no intro, pause or hidden app)
  if (cap === 0 && !document.hidden && time >= introUntil && readyUntil === 0) noteFrame(ticker.deltaMS);
  else resetFrames();
  // 3.30+: a long frame (a GC pause, the notification shade) counts as at most 100 ms, so the game catches up at most
  // 6 steps at once: a hiccup looks like a blink of slow motion. At 250 ms (before) it could run 15 steps in one
  // frame and the Drop jumped several rows toward the stack.
  const dt = Math.min(ticker.deltaMS, MAX_FRAME_MS);
  time += dt / 1000;
  rollScore(dt / 1000);
  parTick();

  let inIntro = !!game && time < introUntil;
  if (game && !paused && introPending && !inIntro) {
    // stage card gone: the first Drop hops out of the Next box into the jar
    introPending = false;
  startWait = null;
    cineMark(CINE_INTRO);
    for (const fn of afterIntro.splice(0)) fn();
    parSpotlight();
    jar.releaseFirst();
    introUntil = time + FIRST_FLY;
    inIntro = true;
    firstLanding = true;
    audio.go();
    acc = 0;
  }
  // the beat after a pause: everything holds, then "Go!"
  if (game && !paused && readyUntil > 0 && time >= readyUntil) {
    readyUntil = 0;
    acc = 0;
    jar.ready(true);
  }
  if (game && !paused && (inIntro || readyUntil > 0)) {
    // let the Jellies pop in (or the player get ready); swallow any early input
    keyboard.tick();
    touch.tick();
    buttons.tick();
  }
  if (game && !paused && firstLanding && !inIntro) {
    // landed: hang there for half a second, then gravity takes over
    firstLanding = false;
    if (game.active) game.hoverTimer = FIRST_PAUSE_FRAMES;
  }

  if (game && !paused && !inIntro && readyUntil === 0) {
    acc += dt;
    while (acc >= STEP_MS && game && !paused) {
      acc -= STEP_MS;
      // a frozen Dizzy-Tick Drop: ↑/↓, ▲/▼ and the finger move it up and down too (free grip)
      keyboard.frozen = buttons.frozen = game.frozen;
      const cmds = [...injected, ...keyboard.tick(), ...buttons.tick(), ...touch.tick(steerable(game), game.frozen, game.toonSteer ? -1 - game.toonsEarned : game.piecesLocked, !game.toonSteer)];
      if (rushPending) cmds.push('rush');
      rushPending = false;
      injected = [];
      const ev = game.step({ cmds, soft: keyboard.soft || touch.soft || buttons.soft, guide: touch.guide });
      if (tape?.game === game) tape.tape.note(ev, game.board);
      onGameEvents(ev);
      if (duet && game) {
        if (ev.some((e) => e.type === 'settled' || e.type === 'spawn' || e.type === 'pop')) filmJar(game);
        duetTick(game);
      }
    }
    const danger = game.dangerous;
    audio.setRush(game.rushing);
    rushFirstFill(game);
    audio.setTension(tensionOf(game), danger, game.jellies === 1 && game.phase !== 'won' && game.phase !== 'lost');
    if (danger && !wasDanger) audio.jellyEek();
    if (!danger && wasDanger && game.phase !== 'lost') audio.phew();
    if (danger !== wasDanger) setMood(danger ? 'danger' : null);
    wasDanger = danger;
  }

  // 3.30+: the screen stays on while a round runs (solo until paused or over; Versus while the room plays)
  keepAwake(mode === 'versus' ? room?.phase === 'playing' : !!game && !paused && game !== abandoned && game.phase !== 'won' && game.phase !== 'lost');
  if (mode === 'versus' && game && room?.phase === 'playing') sendSnapshot(game);
  updateDropButton(inIntro);
  updateRushButton(inIntro);
  fadeCornerButtons();

  // keep rendering after win/lose so the celebration / grins play out
  const bestSpot = tape?.best && tape.game === game && game.active && !inIntro ? tape.tape.next(tape.best, game.board) : null;
  rushBtn.classList.toggle('bestshake', !!bestSpot?.shake && !!game?.canRattle);
  if (game) jar.render(game, time, dt / 1000, { best: bestSpot, ghost: settings.ghost, beat: paused ? 0 : audio.beatPhase(), grab: !paused && touch.grabbing, guide: paused ? null : touch.guide });
});

// ------------------------------------------------------------------ versus

let mode: 'solo' | 'versus' = 'solo';
let room: RoomState | null = null;
const net = new Net();
const netBadge = document.getElementById('netbadge')!;
let cardTimer = 0;
const sent = { v: -1, danger: false, at: 0 };
/** Round number our local Game belongs to (a reloaded tab has none for the round in progress). */
let localRound = 0;
/** 3.8+: a round start that came in before the room state (a reloaded tab rejoining during the countdown). */
let pendingStart: { seed: number; inMs: number; round: number; at: number } | null = null;

const myId = () => net.seat?.id ?? '';
const meIn = (r: RoomState) => r.players.find((p) => p.id === myId());
const othersIn = (r: RoomState) => r.players.filter((p) => p.id !== myId());
const oppById = (id: string) => jar.opp.states.find((o) => o.id === id);
const specBadge = document.getElementById('specbadge')!;

let offlineTimer = 0;
/** 3.8+: when Versus started waiting for the hosted room server (0: not waiting). */
let wakingSince = 0;
net.onStatus((st) => {
  netBadge.classList.toggle('hidden', mode !== 'versus' || st === 'online' || !room);
  if (st === 'online' || mode !== 'versus') {
    wakingSince = 0;
    clearTimeout(offlineTimer);
    offlineTimer = 0;
  }
  if (mode !== 'versus' || room) return;
  if (st === 'online') setLobbyError('');
  // still not through after a few tries: say why instead of "Looking…" forever. 3.8+: timed from the first
  // try, not restarted by every retry (which held the message back until the retries were 4 s apart)
  else if (!offlineTimer) offlineTimer = window.setTimeout(() => {
    offlineTimer = 0;
    if (mode !== 'versus' || room || net.status === 'online') return;
    if (!hostedRelay()) return setLobbyError("Can't reach the room server. Open the game from the computer running it (same Wi-Fi).");
    // the hosted server sleeps when nobody's playing: it's usually just waking up (this said "same Wi-Fi" before)
    wakingSince ||= performance.now();
    setLobbyError(
      performance.now() - wakingSince < 75_000
        ? 'Waking the room server… This can take up to a minute after a quiet spell.'
        : "Can't reach the room server. Check your connection and try again.",
    );
  }, 3500);
});
net.on(onNet);

function homeActions() {
  return {
    name: net.name,
    setName: (n: string) => net.setName(n),
    create: () => net.send({ t: 'create' }),
    join: (code: string) => net.send({ t: 'join', code }),
    list: () => net.status === 'online' && net.send({ t: 'list' }),
    back: leaveVersus,
    server: NATIVE
      ? {
          label: serverLabel(),
          set: (v: string) => {
            net.setServer(v);
            const el = document.getElementById('vs-server-label');
            if (el) el.textContent = serverLabel();
          },
        }
      : undefined,
  };
}

// Android back button: pause (or the leave menu in versus) instead of quitting mid-round
if (NATIVE) {
  void NativeApp.addListener('backButton', () => {
    const overlayIsUp = overlayUp();
    if (journeyShown()) {
      hideJourney();
      audio.mapMode(false);
      return toMenu();
    }
    if (game && !overlayIsUp && (mode === 'versus' || !paused)) togglePause();
    else if (overlayIsUp && mode === 'solo' && game && paused && game.phase !== 'won' && game.phase !== 'lost') togglePause();
    else void NativeApp.minimizeApp();
  });
}

// Web / installed web app: Android's back swipe (from either screen edge) would leave the page and
// lose the round. While a game is on screen we keep one extra "guard" history entry: a back swipe
// only uses it up. In solo play goes on (3.7+; it paused before, which fast swipes near the edge kept
// setting off), with a one-time tip; versus opens the leave menu. The pause button still pauses.
// Chrome ignores history entries added without a tap, so the guard is (re-)armed on the next touch.
let guardArmed = false;
const inGame = () => roundOnScreen && !!game && (mode === 'versus' || (game.phase !== 'won' && game.phase !== 'lost'));
function armBackGuard(): void {
  if (NATIVE || guardArmed || !inGame()) return;
  history.pushState({ jellyGuard: true }, '');
  guardArmed = true;
}
if (!NATIVE) {
  addEventListener('pointerdown', armBackGuard, true);
  // 3.29+: a finger's pointerdown doesn't count as a tap to Chrome (only lifting it does), so a guard added then could
  // be one Chrome skips. Lifting re-arms one that a back swipe used up while the finger was still down.
  addEventListener('pointerup', armBackGuard, true);
  addEventListener('keydown', armBackGuard, true);
  addEventListener('popstate', () => {
    if (!guardArmed) return; // not ours (e.g. leaving from the menu): let it go
    guardArmed = false;
    if (!inGame()) return;
    const overlayIsUp = overlayUp();
    if (mode === 'versus') {
      if (!overlayIsUp) versusMenu();
    } else if (!paused && !seen('jellyjar.hint.edgeback')) tip('Swiping from the very edge is your phone\u2019s Back. Start a little in: you can grab the Drop from anywhere.', 7);
    armBackGuard(); // may be skipped by Chrome until the next tap, which re-arms it
  });
  // reload / close tab mid-round: the browser asks first
  addEventListener('beforeunload', (e) => {
    if (reloading) return; // an update reload only happens between rounds
    if (inGame() && (mode === 'versus' || !paused || game?.phase === 'falling')) e.preventDefault();
  });
}

function enterVersus(): void {
  audio.unlock();
  mode = 'versus';
  room = null;
  jar.setParRoom(false);
  document.body.classList.add('versus');
  net.connect();
  showVersusHome(homeActions());
}

function leaveVersus(): void {
  if (room?.phase === 'playing' && game && game.phase !== 'won' && game.phase !== 'lost') audio.lose(); // walked out mid-round
  roundOnScreen = false;
  if (room) net.send({ t: 'leave' });
  net.close();
  room = null;
  mode = 'solo';
  clearTimeout(cardTimer);
  lobbyClosed();
  netBadge.classList.add('hidden');
  document.body.classList.remove('versus');
  jar.setVersus(0);
  specBadge.classList.add('hidden');
  game = null;
  toMenu();
}

/** Stop the local round (the referee decided it, or the match ended). */
function haltRound(): void {
  if (!game || paused) return;
  paused = true;
  setInputEnabled(false);
  audio.stopMusic();
  setMood(null);
}

function versusMenu(): void {
  if (!room || room.phase === 'lobby') return;
  showLeaveConfirm(hideOverlay, leaveVersus, room.players.length > 2);
}

function startVersusRound(seed: number, inMs: number, round: number): void {
  const r = room;
  const me = r && meIn(r);
  if (!r || !me) return;
  roundOnScreen = true;
  clearTimeout(cardTimer);
  lobbyClosed();
  hideOverlay();
  const others = othersIn(r);
  localRound = round;
  specBadge.classList.add('hidden');
  jar.setVersus(others.length);
  relayout(true);
  jar.opp.states = others.map((p) => ({
    id: p.id,
    name: p.name,
    board: '',
    jellies: 0,
    danger: false,
    wins: p.wins,
    winsNeeded: winsNeeded(r.settings.bestOf),
    connected: p.connected,
    out: false,
    hitAt: -9,
  }));
  audio.unlock();
  const rules = rulesOf(r); // the host's, the same for everyone (4.1+; each player picked their own before)
  game = new Game({ level: rules.level, speed: rules.speed, seed });
  game.step();
  const hold = inMs / 1000;
  applyTheme(rules.level);
  jar.reset(game, true, hold);
  introUntil = time + hold;
  startWait = null;
  introPending = true;
  readyUntil = 0;
  firstLanding = false;
  const need = winsNeeded(r.settings.bestOf);
  const vs = others.length === 1 ? `vs ${others[0].name}` : `${others.length + 1}-player free-for-all`;
  const score = others.length === 1 ? `You ${me.wins} – ${others[0].wins}` : `Your wins: ${me.wins}`;
  showRoundCard(round, vs, [score, `First to ${need}`, rulesText(rules)], hold);
  sent.v = -1;
  wasDanger = false;
  setMood(null);
  shown.score = shown.jellies = -1;
  paused = false;
  acc = 0;
  injected = [];
  setInputEnabled(true);
  audio.resume();
  audio.stopMusic();
  audio.startMusic();
  updateHud(false);
}

/** Our board, a few times a second, for the opponent's mini-view. Only when something changed. */
function sendSnapshot(g: Game): void {
  const danger = g.dangerous;
  if ((g.version === sent.v && danger === sent.danger) || time - sent.at < 0.15) return;
  sent.v = g.version;
  sent.danger = danger;
  sent.at = time;
  const act = new Map<number, Color>();
  if (g.active) for (const h of dropCells(g.active)) act.set(h.y * W + h.x, h.color);
  const b = encodeBoard((x, y) => {
    const a = act.get(y * W + x);
    if (a !== undefined) return { kind: 'half', color: a };
    const c = g.board.get(x, y);
    return c ? { kind: c.garbage ? 'garbage' : c.kind, color: c.color } : null;
  });
  net.send({ t: 'board', b, jellies: g.jellies, danger });
}

function onNet(m: ServerMsg): void {
  if (mode !== 'versus') return;
  switch (m.t) {
    case 'rooms':
      return updateNearby(m.rooms);
    case 'error':
      if (m.code === 'not_found' && (room || net.seat)) {
        // our seat is gone (match ended while we were away)
        net.seat = null;
        room = null;
        haltRound();
        return showVersusHome(homeActions(), m.message);
      }
      return setLobbyError(m.message);
    case 'left':
      room = null;
      return showVersusHome(homeActions());
    case 'room':
      return onRoom(m.room);
    case 'countdown':
      // 3.8+: the server sends the start again to a player who rejoins early in a round; ignore it if we have it
      if (m.round === localRound && game) return;
      if (!room || !meIn(room)) {
        pendingStart = { seed: m.seed, inMs: m.inMs, round: m.round, at: time };
        return;
      }
      return startVersusRound(m.seed, m.inMs, m.round);
    case 'opponent': {
      const o = oppById(m.id);
      if (o) Object.assign(o, { board: m.b, jellies: m.jellies, danger: m.danger });
      return;
    }
    case 'hit': {
      const o = oppById(m.to);
      if (o) o.hitAt = time;
      return;
    }
    case 'garbage':
      if (!game || paused) return;
      game.receiveGarbage({ colors: m.colors as Color[], columns: m.columns });
      blame(room?.players.find((p) => p.id === m.from)?.name ?? '');
      audio.garbageWarn();
      haptic('garbageWarn');
      return;
    case 'overtime':
      if (!game || paused) return;
      game.overtime = true;
      jar.announce('Overtime!', [0xff2a55, 0xffffff, 0xffbe00]);
      audio.speedUp();
      haptic('garbageWarn');
      return;
  }
}

/** Someone else emptied their jar: make it unmistakable on this screen before the round card. */
const winBurst = document.getElementById('winburst')!;
function opponentCleared(r: RoomState): void {
  const name = r.players.find((p) => p.id === r.roundWinner)?.name || 'Your opponent';
  winBurst.querySelector('.wb-name')!.textContent = name;
  winBurst.classList.remove('hidden', 'play');
  void winBurst.offsetWidth; // restart the animation
  winBurst.classList.add('play');
  document.body.classList.add('beaten'); // your own jar greys out under it
  jar.jiggle(0.3);
  audio.lose();
  haptic('lose');
  window.setTimeout(() => winBurst.classList.add('hidden'), 1500);
}
/** 4.1+: the score card's timing between rounds: when the next countdown starts, and the card waiting to show. */
let nextAt: number | undefined;
let pendingCard: ((o: CardOptions) => void) | null = null;
function pointLanded(last: boolean): void {
  if (last) audio.prize(room?.matchWinner === myId() ? 1 : 3);
  else audio.plip(3, 4);
  haptic(last ? 'win' : 'lock');
}
function clearBeaten(): void {
  document.body.classList.remove('beaten');
  winBurst.classList.add('hidden');
}

function onRoom(r: RoomState): void {
  const prev = room;
  room = r;
  if (r.phase !== 'roundOver' && r.phase !== 'matchOver') clearBeaten();
  netBadge.classList.toggle('hidden', net.status === 'online');
  // keep the mini-jars in step: names, wins, who's out; drop anyone who left the room
  jar.opp.states = jar.opp.states.filter((o) => r.players.some((p) => p.id === o.id));
  for (const p of r.players) {
    const o = oppById(p.id);
    if (o) Object.assign(o, { name: p.name, wins: p.wins, connected: p.connected, out: p.out });
  }
  if (jar.opp.states.length && r.phase !== 'lobby') {
    jar.setVersus(jar.opp.states.length);
    relayout(true);
  }
  const me = meIn(r);
  specBadge.classList.toggle('hidden', !(r.phase === 'playing' && me?.out && r.players.length > 2));
  if (r.phase === 'playing' && prev?.phase !== 'playing') sent.v = -1; // first snapshot of the round
  if (pendingStart && pendingStart.round === r.round && (r.phase === 'countdown' || r.phase === 'playing') && meIn(r)) {
    const st = pendingStart;
    pendingStart = null;
    startVersusRound(st.seed, Math.max(0, st.inMs - (time - st.at) * 1000), st.round);
  }
  if (r.phase === 'playing' && localRound !== r.round) {
    // back from a reload mid-round: our board is gone, so this round goes to them; the match carries on
    localRound = r.round;
    net.send({ t: 'result', outcome: 'toppedOut' });
    if (r.players.length === 2) showRoundOver({ ...r, phase: 'roundOver', roundWinner: othersIn(r)[0]?.id, roundReason: 'toppedOut' }, myId());
  }
  const actions = {
    set: (p: { ready?: boolean }) => net.send({ t: 'set', ...p }),
    rules: (p: Partial<ReturnType<typeof rulesOf>>) => net.send({ t: 'settings', ...p }),
    leave: leaveVersus,
  };
  switch (r.phase) {
    case 'lobby':
      clearTimeout(cardTimer);
      localRound = 0; // a rematch counts its rounds from 1 again
      pendingStart = null;
      haltRound();
      jar.setVersus(0);
      relayout(true);
      return showRoom(r, myId(), actions);
    case 'roundOver':
    case 'matchOver': {
      const showScore = (o: CardOptions) =>
        r.phase === 'roundOver' ? showRoundOver(r, myId(), o) : showMatchOver(r, myId(), { rematch: () => net.send({ t: 'rematch' }), leave: leaveVersus }, o);
      if (prev?.phase === r.phase) {
        // someone left or dropped off while the score is up: same card, new list. Not up yet: the timer below shows it
        if (!cardTimer) showScore({ nextAt });
        else pendingCard = showScore;
        return;
      }
      haltRound();
      if (r.roundReason === 'cleared' && r.roundWinner && r.roundWinner !== myId()) opponentCleared(r);
      clearTimeout(cardTimer);
      // back from a dropped connection mid-break: no telling how much of it is left
      nextAt = prev && r.phase === 'roundOver' ? performance.now() + ROUND_BREAK_MS : undefined;
      const had = prev?.players.find((p) => p.id === r.roundWinner)?.wins;
      const fresh = had !== undefined && had < (r.players.find((p) => p.id === r.roundWinner)?.wins ?? 0);
      pendingCard = showScore;
      // a beat to see how the round ended (the winner's banner runs 1.5 s), then the score
      cardTimer = window.setTimeout(() => {
        cardTimer = 0;
        if (room?.phase !== r.phase) return;
        pendingCard?.({ fresh, nextAt, onPoint: pointLanded });
      }, 1500);
      return;
    }
  }
}

/** Opened from a room QR code: ?room=ABCD joins straight away. */
function autoJoin(): boolean {
  if (net.seat) {
    // reloaded mid-match: hello carries the seat, the referee sends the room back
    enterVersus();
    return true;
  }
  const q = new URLSearchParams(location.search);
  const code = q.get('room');
  if (!code) return false;
  q.delete('room');
  history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  enterVersus();
  net.send({ t: 'join', code });
  return true;
}

/** December (local time), or any time on a dev build opened with ?santa. */
function isDecember(): boolean {
  return new Date().getMonth() === 11 || (import.meta.env.DEV && new URLSearchParams(location.search).has('santa'));
}

/** Solo, in December: one or two random Jellies of the level wear a Santa hat (cosmetic; it's saved with the level). */
function putOnSantaHats(g: Game): void {
  const jellies = g.board.cells.filter((c, i) => c?.kind === 'jelly' && Math.floor(i / W) < VISIBLE_H);
  for (let n = Math.random() < 0.5 ? 1 : 2; n > 0 && jellies.length; n--) jellies.splice(Math.floor(Math.random() * jellies.length), 1)[0]!.hat = true;
}

// dev-only handle for debugging from the console: __jj().board, __jj().active …
if (import.meta.env.DEV) Object.assign(window, { __jj: () => game, __journey: (o?: { focus?: number; card?: number }) => openJourney(o), __champ: (k: ChampKind) => openChampion(k), __stage: (i: number, jarNo?: number) => startStage(i, jarNo), __net: net, __audio: audio, __events: (ev: GameEvent[]) => onGameEvents(ev), __jar: jar, __touch: touch, __stageOver: (won: boolean) => game && journeyIdx !== null && stageOver(game, won), __beaten: { devAlert, check: lookForBeaten, show: maybeShowAway } });

/**
 * Installed app on a phone: fill the whole screen. The manifest asks for fullscreen (start_url carries
 * ?app=1 so we know we came from the home-screen icon), but Android keeps an icon's old settings until
 * Chrome refreshes it, and a shortcut can open with Chrome's title-and-address bar on top. The
 * Fullscreen API hides that bar too, so on any tap we ask for it whenever we aren't full screen yet.
 */
function fullScreenApp(): void {
  if (NATIVE) return;
  const q = new URLSearchParams(location.search);
  if (q.has('app')) {
    sessionStorage.setItem('jellyjar.app', '1');
    q.delete('app');
    history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  }
  const installed =
    sessionStorage.getItem('jellyjar.app') === '1' ||
    matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches;
  const phone = matchMedia('(pointer: coarse)').matches;
  const el = document.documentElement;
  if (!installed || !phone || !el.requestFullscreen) return;
  addEventListener(
    'pointerup',
    () => {
      if (document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches) return;
      el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    },
    true,
  );
  // 3.29+: a swipe from the screen's edge (the phone's Back, often while steering a Toon Blob near a wall) drops full
  // screen mid-round. Play kept going without it, so the very next stroke near that edge was the phone's own swipe
  // again and could close the app, ending the round. Now solo play pauses at once: the tap on Resume brings full
  // screen back (the pointerup above) and re-arms the Back guard before the Drop moves again.
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement || mode !== 'solo' || paused || !inGame()) return;
    togglePause();
  });
}
if (!PREVIEW) fullScreenApp();

// iPhone Safari ignores user-scalable=no (since iOS 10): a pinch on a menu zoomed the whole page, and it stayed
// zoomed once play started. Its own gesture events still let a page refuse the pinch (3.8+).
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

if (!autoJoin()) toMenu();
lookForBeaten();

// new version on the server? download it, reload (never mid-round) and say so
// 3.8+: a paused round counts too. Going to the background pauses solo play, and reloading then lost a Journey
// stage in progress (only Endless levels are saved mid-play) and set off the "Reload site?" prompt.
if (!PREVIEW) startUpdateChecks(() => mode === 'versus' || inGame());

// installed web app: offline solo play (not in dev, where it would cache stale code; not in the native app)
if (import.meta.env.PROD && !NATIVE && !PREVIEW && 'serviceWorker' in navigator) {
  const register = () => navigator.serviceWorker.register('./sw.js').catch(() => {});
  // the game finishes starting up after 'load' has usually fired already
  if (document.readyState === 'complete') void register();
  else addEventListener('load', () => void register());
}
