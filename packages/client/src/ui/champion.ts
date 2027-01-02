import { DUET_STAGES, JOURNEY_STAGES, JOURNEY_WORLDS, KITCHEN_STAGES, KITCHEN_WORLDS, MIRROR_STAGES, RAINBOW_STAGES } from '@jelly/core';
import { C } from '../tokens';
import { webBase } from '../net/net';
import { reducedMotion } from '../tuning';
import { icon, jellyG, WEAR } from './icons';
import { prizeJelly } from './podium';
import { NAME_MAX, cleanName, duetStars, journeyStars, kitchenStars, loadJourney, loadName, mirrorStars, rainbowStars, saveName } from './profile';
import { championKind, clearPending, duetScore, earnedAt, isDuetKind, isKitchenKind, isMirrorKind, isRainbowKind, journeyScore, kitchenKind, kitchenScore, loadChampion, mirrorScore, pendingChampion, rainbowScore, type Champion, type ChampKind } from './championStore';

export * from './championStore';
import { DUET_COLORS, DUET_GOLD, DUET_THEME, KITCHEN_THEMES, MIRROR_COLORS, MIRROR_DEEP, MIRROR_SILVER, RAINBOW_COLORS, RAINBOW_THEME, THEMES, mirrorTheme } from './stages';
import { toast } from './toast';

/**
 * Journey Champion (3.24+): clearing the Journey's last stage is a big deal. The first time, a full-screen party
 * (fireworks, confetti, your Jelly crowned on the #1 podium with a crowd cheering) and a badge you keep, shown with
 * your name on home and on the map. Clearing every stage with 3 stars later upgrades it to the Golden Champion,
 * with a second party. Both can be shared as a picture card.
 *
 * Kept on this device only. The title is stored once earned, so it survives the Journey growing (more stages per
 * world): "finished" is always "the last stage there is, cleared", never a fixed stage id.
 */

export const BADGE_NAME: Record<ChampKind, string> = { champ: 'Journey Champion', gold: 'Golden Champion', legend: 'Rainbow Legend', prism: 'Prismatic Legend', mirror: 'Mirror Master', monarch: 'Mirror Monarch', duo: 'Dynamic Duo', harmony: 'Perfect Harmony', chef: 'Candy Chef', maestro: 'Sugar Maestro' };

// ------------------------------------------------------------------------------------------------ the badge

const INK = C.ink;

/** A star path centred on (x, y). */
const starD = (x: number, y: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
};

/**
 * The badge: a candy rosette (scalloped like a lollipop wrapper) with ribbon tails, and a crowned Jelly in the
 * middle. Champion: a pink rosette, red and blue tails. Golden: all gold, three stars across the ribbon.
 */
export function badgeSvg(kind: ChampKind, cls = 'ch-bdg', xmlns = false): string {
  // Rainbow Legend: a rainbow rosette with violet and sky tails and the gold's stars; Prismatic: the same, shimmering
  // Mirror Master (4.0+): a silver looking-glass rosette with lilac and mint tails, a silver Jelly looking out of it;
  // Mirror Monarch: the same, its silver catching the light
  // Dynamic Duo (4.3+): a footlight-gold rosette with your red tail and your reflection's blue one; Perfect Harmony glints
  // Candy Chef (4.4+): a peppermint swirl with a Jelly in a chef's hat; Sugar Maestro: the same swirl in gold
  const kt = isKitchenKind(kind);
  const du = isDuetKind(kind);
  const mi = isMirrorKind(kind);
  const rb = isRainbowKind(kind);
  const gold = kind === 'gold' || kind === 'maestro' || rb || mi || du;
  const rim = du ? 'url(#bdg-dgd)' : mi ? 'url(#bdg-msv)' : rb ? 'url(#bdg-rbw)' : gold ? C.gold : C.pink;
  const rimDeep = du ? DUET_THEME.top : mi ? C.indigo61 : rb ? RAINBOW_COLORS[5] : gold ? C.gold70 : C.pink49;
  const tailA = du ? C.red : mi ? MIRROR_COLORS[2] : rb ? RAINBOW_COLORS[5] : gold ? C.gold78 : C.red;
  const tailB = du ? C.blue : mi ? MIRROR_COLORS[3] : rb ? RAINBOW_COLORS[4] : gold ? C.gold70 : C.blue;
  const grad = (id: string, cs: readonly string[]) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${cs.map((c, i) => `<stop offset="${(i / (cs.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs = du ? `<defs>${grad('bdg-dgd', DUET_GOLD)}</defs>` : mi ? `<defs>${grad('bdg-msv', MIRROR_SILVER)}</defs>` : rb ? `<defs>${grad('bdg-rbw', RAINBOW_COLORS)}</defs>` : '';
  const bumps = 14;
  let scallop = '';
  for (let i = 0; i <= bumps; i++) {
    const a = (i / bumps) * Math.PI * 2;
    const x = (Math.cos(a) * 23).toFixed(1);
    const y = (Math.sin(a) * 23 - 4).toFixed(1);
    scallop += i === 0 ? `M${x},${y}` : `A4.6,4.6 0 0 1 ${x},${y}`;
  }
  const stars = gold ? [-11, 0, 11].map((x) => `<path d="${starD(x, 25.5 + (x === 0 ? -1 : 0), 4.2)}" fill="${C.white}" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>`).join('') : '';
  // the swirl: eight curved stripes round the rosette
  const mint = kt
    ? Array.from({ length: 8 }, (_, i) => `<path transform="rotate(${i * 45} 0 -4)" d="M0 -4 Q9 -15 3 -27 A23 23 0 0 1 12 -24 Q16 -13 0 -4Z" fill="${kind === 'maestro' ? C.white : C.red}"/>`).join('')
    : '';
  return `<svg class="${cls}${kind === 'prism' ? ' prism' : kind === 'monarch' || kind === 'harmony' || kind === 'maestro' ? ' mglint' : ''}" viewBox="-30 -32 60 68"${xmlns ? ' xmlns="http://www.w3.org/2000/svg" width="240" height="272"' : ''} aria-hidden="true">${defs}
    <path d="M-12 8 L-20 33 L-13 29 L-9 35 L-2 12 Z" fill="${tailA}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M12 8 L20 33 L13 29 L9 35 L2 12 Z" fill="${tailB}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
    ${gold ? `<rect x="-18" y="19" width="36" height="13" rx="4" fill="${du ? DUET_THEME.top : mi ? C.indigo36 : rb ? RAINBOW_THEME.top : C.red}" stroke="${INK}" stroke-width="2.2"/>${stars}` : ''}
    <path d="${scallop}Z" fill="${kind === 'chef' ? C.white : rim}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>${mint}
    <circle cx="0" cy="-4" r="16.5" fill="${rimDeep}" stroke="${INK}" stroke-width="1.6"/>
    <circle cx="0" cy="-4" r="14.5" fill="${mi ? C.blue92 : C.cream}" stroke="${INK}" stroke-width="2"/>
    ${du ? `<g transform="translate(-5.5 0) scale(.3)">${jellyG(C.red, 'grin', WEAR.crown)}</g><g transform="translate(6 0) scale(-.3 .3)">${jellyG(C.blue, 'grin', WEAR.crown)}</g>` : `<g transform="translate(0 -1) scale(${mi ? '-.42 .42' : '.42'})">${jellyG(mi ? C.blue : rb ? C.pink : kt ? C.red : gold ? C.yellow : C.blue, 'grin', kt ? WEAR.chef : WEAR.crown)}</g>`}
    <path d="M-9 -15 q3 -3 7 -3.5" fill="none" stroke="${C.white}" stroke-width="2" stroke-linecap="round" opacity=".8"/>
  </svg>`;
}

/** Your badges with their titles, beside your name on home: the Journey's, and the Candy Kitchen's (4.4+). */
export function badgeChip(): string {
  return [championKind(), kitchenKind()].map((kind) => kind ? `<span class="me-badge" title="${BADGE_NAME[kind]}" aria-label="${BADGE_NAME[kind]}">${badgeSvg(kind, 'mb-svg')}</span>` : '').join('');
}

// ------------------------------------------------------------------------------------------------ the party

export interface ChampHandlers {
  /** A firework bursts (a boom and a crackle; `big` for the finale). */
  onBoom?: (big: boolean) => void;
  /** The party starts (fanfare, the crowd's cheer, a buzz). */
  onCheer?: (kind: ChampKind) => void;
  onUi?: () => void;
  onClose?: () => void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const PARTY = [C.red, C.blue, C.yellow, C.pink, C.mint, C.green81, C.orange73, C.plum80];
const RAINBOW_PARTY = [...RAINBOW_COLORS, C.white];
const KITCHEN_PARTY = [C.red, C.white, C.pink, C.mint, C.gold, C.blue];
const DUET_PARTY = [...DUET_COLORS, C.gold];
/** The map has already shown Duet Hall's reveal (journey.ts). */
const duetSeen = () => {
  try {
    return !!localStorage.getItem('jellyjar.duet.seen');
  } catch {
    return false;
  }
};
const MIRROR_PARTY = [...MIRROR_COLORS, C.blue92, C.indigo61];
/** The map has already shown Mirror Manor's reveal (journey.ts). */
const mirrorSeen = () => {
  try {
    return !!localStorage.getItem('jellyjar.mirror.seen');
  } catch {
    return false;
  }
};
/** The map has already shown Rainbow Ribbon's reveal (journey.ts), so the party doesn't tease it again. */
const rainbowSeen = () => {
  try {
    return !!localStorage.getItem('jellyjar.rainbow.seen');
  } catch {
    return false;
  }
};

/** What the party, the share card and the share text say for each title. */
interface KindText {
  kicker: string;
  title: string;
  /** The share card's title (one line). */
  card: string;
  aria: string;
  file: string;
}
const RB_STARS = RAINBOW_STAGES * 3;
const MR_STARS = MIRROR_STAGES * 3;
const DU_STARS = DUET_STAGES * 3;
const KT_STARS = KITCHEN_STAGES * 3;
const KIND_TEXT: Record<ChampKind, KindText> = {
  champ: { kicker: `All ${JOURNEY_WORLDS} worlds cleared`, title: 'Journey<br>complete!', card: 'Journey complete!', aria: 'Journey complete', file: 'jelly-jar-champion.png' },
  gold: { kicker: `Every stage, all ${JOURNEY_STAGES * 3} stars`, title: 'Perfect<br>Journey!', card: 'Perfect Journey!', aria: 'Golden Champion', file: 'jelly-jar-golden-champion.png' },
  legend: { kicker: 'The secret world, cleared', title: 'Rainbow<br>Legend!', card: 'Rainbow Legend!', aria: 'Rainbow Legend', file: 'jelly-jar-rainbow-legend.png' },
  prism: { kicker: `All ${RB_STARS} Rainbow stars`, title: 'Prismatic<br>Legend!', card: 'Prismatic Legend!', aria: 'Prismatic Legend', file: 'jelly-jar-prismatic-legend.png' },
  mirror: { kicker: 'The whole Journey, in the mirror', title: 'Mirror<br>Master!', card: 'Mirror Master!', aria: 'Mirror Master', file: 'jelly-jar-mirror-master.png' },
  monarch: { kicker: `All ${MR_STARS} Mirror stars`, title: 'Mirror<br>Monarch!', card: 'Mirror Monarch!', aria: 'Mirror Monarch', file: 'jelly-jar-mirror-monarch.png' },
  duo: { kicker: 'The Grand Trio, cleared', title: 'Dynamic<br>Duo!', card: 'Dynamic Duo!', aria: 'Dynamic Duo', file: 'jelly-jar-dynamic-duo.png' },
  harmony: { kicker: `All ${DU_STARS} Duet stars`, title: 'Perfect<br>Harmony!', card: 'Perfect Harmony!', aria: 'Perfect Harmony', file: 'jelly-jar-perfect-harmony.png' },
  chef: { kicker: `All ${KITCHEN_WORLDS} kitchens cleared`, title: 'Candy<br>Chef!', card: 'Candy Chef!', aria: 'Candy Chef', file: 'jelly-jar-candy-chef.png' },
  maestro: { kicker: `All ${KT_STARS} Kitchen stars`, title: 'Sugar<br>Maestro!', card: 'Sugar Maestro!', aria: 'Sugar Maestro', file: 'jelly-jar-sugar-maestro.png' },
};
const GOLD_PARTY = [C.gold, C.yellow, C.gold91, C.gold97, C.white, C.orange78];

let host: HTMLElement | null = null;
let stopFx: (() => void) | null = null;

export const championShown = () => !!host?.isConnected;

export function closeChampion(): void {
  stopFx?.();
  stopFx = null;
  host?.remove();
  host = null;
}

/** The party. `kind` defaults to the badge you have (a replay from the map's trophy). */
export function showChampion(h: ChampHandlers = {}, kind: ChampKind | null = pendingChampion() ?? championKind() ?? kitchenKind()): void {
  const c = loadChampion();
  if (!c || !kind) return;
  clearPending();
  closeChampion();
  const p = loadJourney();
  const mi = isMirrorKind(kind);
  const rb = isRainbowKind(kind);
  const du = isDuetKind(kind);
  const kt = isKitchenKind(kind);
  const gold = kind === 'gold' || kind === 'maestro' || rb || mi || du; // the grand party: more fireworks
  const tx = KIND_TEXT[kind];
  const name = cleanName(loadName());
  const stars = kt ? kitchenStars(p) : du ? duetStars(p) : mi ? mirrorStars(p) : rb ? rainbowStars(p) : Math.max(c.stars, journeyStars(p));
  const score = kt ? kitchenScore(p) : du ? duetScore(p) : mi ? mirrorScore(p) : rb ? rainbowScore(p) : Math.max(c.score, journeyScore(p));
  // the crowd: one Jelly per world colour, cheering from the sides; in Mirror Manor's party it's a hall of mirrors,
  // each one showing your own Jelly's reflection cheering back (blue: red, seen in the mirror)
  const fans = (side: 'l' | 'r') =>
    [0, 1, 2]
      .map((i) => {
        if (mi) return `<svg class="ch-fan ch-mfan f${i}" viewBox="-30 -36 60 72" aria-hidden="true"><ellipse cx="0" cy="0" rx="27" ry="33" fill="${C.ink}"/><ellipse cx="0" cy="0" rx="24" ry="30" fill="${C.blue92}" stroke="${MIRROR_COLORS[i + 2]}" stroke-width="4"/><g transform="translate(0 3) scale(${side === 'l' ? '-.8 .8' : '.8'})">${jellyG(C.blue, i === 1 ? 'wow' : 'grin', WEAR.bounce)}</g><path d="M-14 -16 l8 -9" stroke="${C.white}" stroke-width="3" stroke-linecap="round" opacity=".7"/></svg>`;
        // Duet Hall: you on one side, your reflection on the other
        if (du) return `<svg class="ch-fan f${i}" viewBox="-24 -26 48 50" aria-hidden="true">${jellyG(side === 'l' ? C.red : C.blue, i === 1 ? 'wow' : 'grin', WEAR.bounce)}</svg>`;
        const t = rb ? RAINBOW_COLORS[side === 'l' ? i : 5 - i] : THEMES[(side === 'l' ? i * 2 : i * 2 + 1) % THEMES.length].accent;
        return `<svg class="ch-fan f${i}" viewBox="-24 -26 48 50" aria-hidden="true">${jellyG(t, i === 1 ? 'wow' : 'grin', WEAR.bounce)}</svg>`;
      })
      .join('');
  host = Object.assign(document.createElement('div'), { id: 'champ' });
  host.className = kt ? `ch-kitchen${gold ? ' ch-gold' : ''}` : du ? 'ch-gold ch-duet' : mi ? 'ch-gold ch-mirror' : rb ? 'ch-gold ch-rainbow' : gold ? 'ch-gold' : '';
  host.setAttribute('role', 'dialog');
  host.setAttribute('aria-modal', 'true');
  host.setAttribute('aria-label', tx.aria);
  host.innerHTML = `
    <canvas class="ch-fx" aria-hidden="true"></canvas>
    <div class="ch-body">
      <div class="ch-kicker">${tx.kicker}</div>
      <h1 class="ch-title">${tx.title}</h1>
      <div class="ch-stage">
        <div class="ch-rays" aria-hidden="true"></div>
        ${rb ? '<div class="ch-arch" aria-hidden="true"></div>' : mi ? '<div class="ch-glass" aria-hidden="true"></div>' : ''}
        <div class="ch-crowd l">${fans('l')}</div>
        <div class="ch-hero">
          ${prizeJelly(1, 'ch-jelly', rb, kt)}
          <div class="ch-plinth"><b>1</b><span class="ch-pname">${esc(name || 'You')}</span></div>
        </div>
        <div class="ch-crowd r">${fans('r')}</div>
      </div>
      <div class="ch-badge">
        ${badgeSvg(kind)}
        <div class="ch-bt"><small>${kind === 'champ' || kind === 'chef' ? 'Badge earned' : 'Badge upgraded'}</small><b>${BADGE_NAME[kind]}</b><span class="ch-bname">${esc(name || 'Add your name below')}</span><span class="ch-date">${fmtDate(earnedAt(c, kind))}</span></div>
      </div>
      <div class="ch-stats">
        ${
          kt
            ? `<div><b>★ ${stars}</b><small>of ${KT_STARS} Kitchen stars</small></div><div><b>${score.toLocaleString()}</b><small>Kitchen points</small></div><div><b>${KITCHEN_STAGES}</b><small>stages cleared</small></div>`
            : du
            ? `<div><b>★ ${stars}</b><small>of ${DU_STARS} Duet stars</small></div><div><b>${score.toLocaleString()}</b><small>Duet points</small></div><div><b>${DUET_STAGES}</b><small>duets danced</small></div>`
            : mi
            ? `<div><b>★ ${stars}</b><small>of ${MR_STARS} Mirror stars</small></div><div><b>${score.toLocaleString()}</b><small>Mirror points</small></div><div><b>${MIRROR_STAGES}</b><small>mirrored stages</small></div>`
            : rb
            ? `<div><b>★ ${stars}</b><small>of ${RB_STARS} Rainbow stars</small></div><div><b>${score.toLocaleString()}</b><small>Rainbow points</small></div><div><b>${RAINBOW_STAGES}</b><small>secret stages</small></div>`
            : `<div><b>★ ${stars}</b><small>of ${JOURNEY_STAGES * 3} stars</small></div><div><b>${score.toLocaleString()}</b><small>Journey points</small></div><div><b>${JOURNEY_STAGES}</b><small>stages cleared</small></div>`
        }
      </div>
      ${kind === 'champ' && stars < JOURNEY_STAGES * 3 ? `<p class="ch-next">Get 3 stars on every stage to turn your badge gold.</p>` : ''}
      ${kind === 'chef' && stars < KT_STARS ? `<p class="ch-next">Get all ${KT_STARS} Kitchen stars to become a Sugar Maestro.</p>` : ''}
      ${(kind === 'champ' || kind === 'gold') && !rainbowSeen() ? `<p class="ch-next ch-secret">Psst! A secret rainbow path just appeared at the top of the map…</p>` : ''}
      ${kind === 'legend' && stars < RB_STARS ? `<p class="ch-next">Get all ${RB_STARS} Rainbow stars to make your badge shimmer.</p>` : ''}
      ${(kind === 'legend' || kind === 'prism') && !mirrorSeen() ? `<p class="ch-next ch-secret ch-msecret">Psst! A magic mirror just appeared at the end of the rainbow…</p>` : ''}
      ${kind === 'mirror' && stars < MR_STARS ? `<p class="ch-next">Get all ${MR_STARS} Mirror stars to be crowned Mirror Monarch.</p>` : ''}
      ${mi && !duetSeen() ? `<p class="ch-next ch-secret ch-msecret">Psst! Your reflection just stepped out of the mirror…</p>` : ''}
      ${kind === 'duo' && stars < DU_STARS ? `<p class="ch-next">Get all ${DU_STARS} Duet stars for Perfect Harmony.</p>` : ''}
      ${name ? '' : `<div class="field ch-field"><label for="chname"><span>Your name, for the podium and your badge</span></label><input id="chname" class="text" type="text" maxlength="${NAME_MAX}" placeholder="Player" autocomplete="nickname" /></div>`}
      <button class="btn primary ch-share" id="chshare">${icon('share')}Share your win</button>
      <button class="btn ch-done" id="chdone">Continue</button>
    </div>`;
  document.getElementById('app')!.append(host);
  const input = host.querySelector<HTMLInputElement>('#chname');
  input?.addEventListener('input', () => {
    saveName(input.value);
    const n = cleanName(input.value);
    host!.querySelector('.ch-pname')!.textContent = n || 'You';
    host!.querySelector('.ch-bname')!.textContent = n || 'Add your name below';
  });
  host.querySelector('#chshare')!.addEventListener('click', async (e) => {
    h.onUi?.();
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    const res = await shareChampion(kind, cleanName(loadName()), stars, c);
    btn.disabled = false;
    if (res === 'copied') toast('Copied! Paste it anywhere.');
    else if (res === 'saved') toast('Picture saved, and the message copied.');
    else if (res === 'failed') toast('Couldn’t share from here.');
  });
  host.querySelector('#chdone')!.addEventListener('click', () => {
    h.onUi?.();
    closeChampion();
    h.onClose?.();
  });
  h.onCheer?.(kind);
  stopFx = runFx(host.querySelector<HTMLCanvasElement>('.ch-fx')!, kt ? KITCHEN_PARTY : du ? DUET_PARTY : mi ? MIRROR_PARTY : rb ? RAINBOW_PARTY : gold ? GOLD_PARTY : PARTY, gold, h.onBoom);
}

// ------------------------------------------------------------------------------------------------ fireworks

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  /** confetti: a spinning paper strip; spark: a glowing dot with a short trail; rocket: rising, bursts at life 0 */
  kind: 'confetti' | 'spark' | 'rocket';
  spin: number;
  rot: number;
  big?: boolean;
}

/**
 * Fireworks and confetti on a canvas over the whole screen. Rockets go up from the bottom and burst into rings
 * of sparks (now and then a star-shaped one); confetti pours from the top, fluttering. About 8 s of fireworks
 * (11 s for gold), a finale volley, then the confetti settles and the loop stops on its own.
 * Reduced motion: one still scatter of confetti, nothing moves.
 */
function runFx(cv: HTMLCanvasElement, colors: string[], gold: boolean, onBoom?: (big: boolean) => void): () => void {
  const ctx = cv.getContext('2d');
  if (!ctx) return () => {};
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let w = 0;
  let hgt = 0;
  const size = () => {
    w = cv.clientWidth || window.innerWidth;
    hgt = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(hgt * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  window.addEventListener('resize', size);
  const pick = () => colors[Math.floor(Math.random() * colors.length)];
  const parts: Spark[] = [];
  const confetti = (n: number, fromTop: boolean) => {
    for (let i = 0; i < n; i++) {
      parts.push({
        x: Math.random() * w,
        y: fromTop ? -20 - Math.random() * hgt * 0.6 : Math.random() * hgt,
        vx: (Math.random() - 0.5) * 40,
        vy: 60 + Math.random() * 90,
        life: 9,
        max: 9,
        color: pick(),
        size: 6 + Math.random() * 6,
        kind: 'confetti',
        spin: (Math.random() - 0.5) * 12,
        rot: Math.random() * Math.PI,
      });
    }
  };
  if (reducedMotion?.matches) {
    confetti(70, false);
    for (const p of parts) drawConfetto(ctx, p);
    return () => window.removeEventListener('resize', size);
  }
  const rocket = (big = false) => {
    const x = w * (0.15 + Math.random() * 0.7);
    const peak = hgt * (0.12 + Math.random() * 0.3);
    const vy = -Math.sqrt(2 * 520 * (hgt - peak)); // reaches `peak` under GRAV
    parts.push({ x, y: hgt + 10, vx: (Math.random() - 0.5) * 40, vy, life: -vy / 520, max: 1, color: pick(), size: 3, kind: 'rocket', spin: 0, rot: 0, big });
  };
  const burst = (r: Spark) => {
    onBoom?.(!!r.big);
    const n = r.big ? 80 : 44 + Math.floor(Math.random() * 20);
    const speed = (r.big ? 260 : 170) + Math.random() * 60;
    const starShape = Math.random() < 0.25;
    const second = Math.random() < 0.5 ? pick() : r.color;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      // a star burst pushes every fifth of the ring out
      const k = starShape ? 0.55 + 0.45 * Math.abs(Math.cos((a * 5) / 2)) : 0.85 + Math.random() * 0.3;
      parts.push({ x: r.x, y: r.y, vx: Math.cos(a) * speed * k, vy: Math.sin(a) * speed * k, life: 1.3 + Math.random() * 0.5, max: 1.8, color: i % 3 === 0 ? second : r.color, size: r.big ? 3.4 : 2.6, kind: 'spark', spin: 0, rot: 0 });
    }
    // a puff of confetti from big ones
    if (r.big) for (let i = 0; i < 16; i++) parts.push({ x: r.x, y: r.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.8) * 260, life: 6, max: 6, color: pick(), size: 7 + Math.random() * 5, kind: 'confetti', spin: (Math.random() - 0.5) * 14, rot: Math.random() * 3 });
  };
  const SHOW = gold ? 11 : 8;
  let t = 0;
  let nextRocket = 0.25;
  let finale = false;
  let last = performance.now();
  let raf = 0;
  confetti(110, true);
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    if (t < SHOW && t >= nextRocket) {
      rocket(Math.random() < 0.15);
      if (Math.random() < 0.35) rocket();
      nextRocket = t + 0.35 + Math.random() * 0.45;
    }
    if (!finale && t >= SHOW) {
      finale = true;
      for (let i = 0; i < 5; i++) setTimeout(() => rocket(true), i * 120);
      confetti(60, true);
    }
    if (t < SHOW && Math.random() < dt * 6) confetti(2, true);
    ctx.clearRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.kind === 'rocket') {
        p.vy += 520 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          burst(p);
          continue;
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.gold97;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 1.2, p.y, 2.4, 18);
        continue;
      }
      if (p.kind === 'spark') {
        p.vx *= 1 - 1.6 * dt;
        p.vy = p.vy * (1 - 1.6 * dt) + 140 * dt;
      } else {
        p.vy = Math.min(p.vy + 200 * dt, 110);
        p.vx += Math.sin(t * 3 + p.rot * 5) * 30 * dt;
        p.rot += p.spin * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0 || p.y > hgt + 30) {
        parts.splice(i, 1);
        continue;
      }
      if (p.kind === 'spark') {
        const a = Math.min(1, p.life / 0.6);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        // the twinkle as it fades
        if (p.life < 0.7 && Math.random() < 0.3) {
          ctx.fillStyle = C.white;
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      } else {
        ctx.globalAlpha = Math.min(1, p.life / 1.2);
        drawConfetto(ctx, p);
      }
    }
    ctx.globalAlpha = 1;
    if (finale && !parts.length) return; // all settled: stop
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
  };
}

function drawConfetto(ctx: CanvasRenderingContext2D, p: Spark): void {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.scale(1, Math.cos(p.rot * 1.7)); // the flutter: it turns edge-on and back
  ctx.fillStyle = p.color;
  ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ sharing

export function champText(kind: ChampKind, name: string, stars: number): string {
  const who = name || 'I';
  if (kind === 'maestro') return `${who} got all ${KT_STARS} stars in Jelly Jar's Candy Kitchen Journey. Sugar Maestro! Can you match it?`;
  if (kind === 'chef') return `${who} cooked through all ${KITCHEN_WORLDS} kitchens of Jelly Jar's Candy Kitchen Journey. Candy Chef, with ${stars} of ${KT_STARS} stars! Can you beat that?`;
  if (kind === 'harmony') return `${who} got all ${DU_STARS} stars in Jelly Jar's hidden Duet Hall, playing in perfect harmony with... themselves. Can you even find it?`;
  if (kind === 'duo') return `${who} found Jelly Jar's hidden Duet Hall and teamed up with their own past self to clear it. Dynamic Duo! Can you even find it?`;
  if (kind === 'monarch') return `${who} got all ${MR_STARS} stars in Jelly Jar's hidden Mirror Manor, the whole Journey through the looking-glass. Mirror Monarch! Can you even find it?`;
  if (kind === 'mirror') return `${who} found Jelly Jar's last secret, Mirror Manor, and cleared all ${MIRROR_STAGES} mirrored stages. Mirror Master! Can you even find it?`;
  if (kind === 'prism') return `${who} got all ${RB_STARS} stars on Jelly Jar's secret Rainbow Ribbon. Prismatic Legend! Can you even find it?`;
  if (kind === 'legend') return `${who} found and cleared Jelly Jar's secret world, Rainbow Ribbon. Rainbow Legend! Can you even find it?`;
  return kind === 'gold'
    ? `${who} got all ${JOURNEY_STAGES * 3} stars in the Jelly Jar Journey: every stage, perfect! Golden Champion. Can you match it?`
    : `${who} finished the Jelly Jar Journey! All ${JOURNEY_WORLDS} worlds, ${stars} of ${JOURNEY_STAGES * 3} stars. Journey Champion. Can you make it to the end?`;
}

const svgImage = (svg: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });

/** Text that shrinks until it fits `max` wide. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, px: number, font: (px: number) => string): void {
  let s = px;
  ctx.font = font(s);
  while (s > 20 && ctx.measureText(text).width > max) ctx.font = font((s -= 4));
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

/**
 * The picture card (1080 × 1350, a portrait post): the finale world's sky, confetti, rays, the crowned Jelly on
 * the #1 plinth with your name, the badge, your stars and the game's address.
 */
export async function champCard(kind: ChampKind, name: string, stars: number, c: Champion): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const mi = isMirrorKind(kind);
  const rb = isRainbowKind(kind);
  const du = isDuetKind(kind);
  const kt = isKitchenKind(kind);
  const gold = kind === 'gold' || kind === 'maestro' || rb || mi || du;
  const sky = kt ? KITCHEN_THEMES[KITCHEN_THEMES.length - 1] : du ? DUET_THEME : mi ? mirrorTheme(THEMES.length - 1) : rb ? RAINBOW_THEME : THEMES[THEMES.length - 1];
  const tx = KIND_TEXT[kind];
  await Promise.all([document.fonts?.load('700 80px Fredoka'), document.fonts?.load('400 80px "Permanent Marker"')].map((p) => p?.catch(() => {})));
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sky.top);
  g.addColorStop(1, sky.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // rays behind the podium
  ctx.save();
  ctx.translate(W / 2, 640);
  ctx.globalAlpha = rb || mi || du ? 0.2 : 0.12;
  ctx.fillStyle = gold && !mi ? C.gold : C.white;
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16);
    if (rb) ctx.fillStyle = RAINBOW_COLORS[i % RAINBOW_COLORS.length];
    if (du) ctx.fillStyle = i % 2 ? C.red : C.blue;
    if (mi) ctx.fillStyle = MIRROR_COLORS[i % MIRROR_COLORS.length];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-70, -900);
    ctx.lineTo(70, -900);
    ctx.fill();
  }
  ctx.restore();
  // Rainbow Legend (3.34+): a big rainbow arching over the podium
  if (rb) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 34;
    RAINBOW_COLORS.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(W / 2, 900, 470 - i * 34, Math.PI, 0);
      ctx.stroke();
    });
    ctx.restore();
  }
  // Mirror Master (4.0+): a tall oval looking-glass in a silver frame behind the podium
  if (mi) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(W / 2, 600, 330, 420, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    const fr = ctx.createLinearGradient(W / 2 - 330, 180, W / 2 + 330, 1020);
    MIRROR_SILVER.forEach((col, i, a) => fr.addColorStop(i / (a.length - 1), col));
    ctx.beginPath();
    ctx.ellipse(W / 2, 600, 314, 404, 0, 0, Math.PI * 2);
    ctx.fillStyle = fr;
    ctx.fill();
    const gl = ctx.createLinearGradient(W / 2 - 290, 220, W / 2 + 290, 980);
    MIRROR_DEEP.forEach((col, i, a) => gl.addColorStop(i / (a.length - 1), col));
    ctx.beginPath();
    ctx.ellipse(W / 2, 600, 286, 376, 0, 0, Math.PI * 2);
    ctx.fillStyle = gl;
    ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = C.white;
    ctx.lineCap = 'round';
    ctx.lineWidth = 26;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 190, 420);
    ctx.lineTo(W / 2 - 90, 300);
    ctx.stroke();
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 190, 500);
    ctx.lineTo(W / 2 - 130, 430);
    ctx.stroke();
    ctx.restore();
  }
  // confetti (seeded, so the same card each time)
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const colors = du ? DUET_PARTY : mi ? MIRROR_PARTY : rb ? RAINBOW_PARTY : gold ? GOLD_PARTY : PARTY;
  for (let i = 0; i < 120; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    if (y > 300 && y < 1000 && x > 220 && x < 860) continue; // keep the middle clear
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.fillStyle = colors[i % colors.length];
    const z = 14 + rnd() * 14;
    ctx.fillRect(-z / 2, -z / 4, z, z / 2);
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  // kicker and title
  ctx.lineWidth = 10;
  ctx.fillStyle = mi ? C.blue92 : gold ? C.gold : C.yellow;
  fitText(ctx, tx.kicker.toUpperCase(), W / 2, 130, 900, 48, (px) => `700 ${px}px Fredoka, sans-serif`);
  ctx.lineWidth = 18;
  ctx.fillStyle = C.white;
  fitText(ctx, tx.card, W / 2, 260, 980, 118, (px) => `400 ${px}px "Permanent Marker", cursive`);
  // the crowned Jelly on the plinth
  const jellySvg = prizeJelly(1, '', rb, kt).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="561" ');
  const [jel, bdg] = await Promise.all([svgImage(jellySvg), svgImage(badgeSvg(kind, '', true))]).catch(() => [null, null] as const);
  const plinthY = 830;
  if (jel) ctx.drawImage(jel, W / 2 - 260, plinthY - 520, 520, 561);
  ctx.fillStyle = INK;
  roundRect(ctx, W / 2 - 230, plinthY, 460, 190, 26);
  ctx.fill();
  const pg = rb || mi ? ctx.createLinearGradient(W / 2 - 222, 0, W / 2 + 222, 0) : ctx.createLinearGradient(0, plinthY, 0, plinthY + 180);
  if (rb) RAINBOW_COLORS.forEach((col, i) => pg.addColorStop(i / (RAINBOW_COLORS.length - 1), col));
  else if (mi) [C.blue92, C.blue67, MIRROR_COLORS[2], MIRROR_COLORS[3]].forEach((col, i, a) => pg.addColorStop(i / (a.length - 1), col));
  else {
    pg.addColorStop(0, C.gold90);
    pg.addColorStop(0.6, C.yellow);
    pg.addColorStop(1, C.gold70);
  }
  ctx.fillStyle = pg;
  roundRect(ctx, W / 2 - 222, plinthY + 8, 444, 170, 20);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.fillStyle = C.white;
  fitText(ctx, name || 'Champion', W / 2, plinthY + 115, 400, 76, (px) => `700 ${px}px Fredoka, sans-serif`);
  // the badge and its title
  const by = 1060;
  if (bdg) ctx.drawImage(bdg, 150, by - 30, 150, 170);
  ctx.textAlign = 'left';
  ctx.lineWidth = 9;
  ctx.fillStyle = mi ? C.blue92 : rb ? RAINBOW_THEME.accent : gold ? C.gold : C.pink;
  fitText(ctx, BADGE_NAME[kind], 330, by + 50, 620, 62, (px) => `700 ${px}px Fredoka, sans-serif`);
  ctx.fillStyle = C.white;
  ctx.lineWidth = 8;
  fitText(ctx, `★ ${stars} of ${kt ? `${KT_STARS} Kitchen` : du ? `${DU_STARS} Duet` : mi ? `${MR_STARS} Mirror` : rb ? `${RB_STARS} Rainbow` : JOURNEY_STAGES * 3} stars · ${fmtDate(earnedAt(c, kind))}`, 330, by + 112, 620, 40, (px) => `600 ${px}px Fredoka, sans-serif`);
  // the address
  ctx.textAlign = 'center';
  ctx.lineWidth = 7;
  ctx.fillStyle = C.mint;
  const url = webBase().replace(/^https?:\/\//, '').replace(/\/$/, '');
  fitText(ctx, `Play Jelly Jar free: ${url}`, W / 2, H - 50, 960, 38, (px) => `700 ${px}px Fredoka, sans-serif`);
  return new Promise((resolve) => cv.toBlob((b) => resolve(b), 'image/png'));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Share the win: the picture card through the phone's share sheet where it takes files; else the text and link;
 * else (a computer) the picture is saved and the text copied.
 */
export async function shareChampion(kind: ChampKind, name: string, stars: number, c: Champion): Promise<'shared' | 'copied' | 'saved' | 'failed'> {
  const url = webBase();
  const text = champText(kind, name, stars);
  const blob = await champCard(kind, name, stars, c).catch(() => null);
  const file = blob ? new File([blob], KIND_TEXT[kind].file, { type: 'image/png' }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Jelly Jar', text: `${text} ${url}` });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title: 'Jelly Jar', text, url });
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'shared'; // they closed the sheet: nothing to say
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    copied = true;
  } catch {
    /* no clipboard */
  }
  if (file) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return 'saved';
  }
  return copied ? 'copied' : 'failed';
}
