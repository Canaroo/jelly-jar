/**
 * Versus screens: find a room (create / code / nearby), the room lobby (code + QR, the host's rules, ready),
 * and the between-round and end-of-match cards. Pure UI: main.ts owns the connection and the game.
 */
import qrcode from 'qrcode-generator';
import { MAX_LEVEL_VERSUS, ROOM_CODE_LENGTH, normalizeCode, toBestOf, winsNeeded, type PlayerInfo, type RoomSettings, type RoomState, type RoomSummary, type Speed } from '@jelly/protocol';
import { NATIVE, webBase } from '../net/net';
import { icon } from './icons';
import { panel, show, showSheet } from './screens';
import { stageInfo } from './stages';
import { beforeWin, headline, needsText, standings, type Standing } from './versusStandings';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const levelLabel = (l: number) => `${l + 1}, ${stageInfo(l).theme.name}`;
const speedLabel = (s: Speed) => ({ low: 'Slow', med: 'Medium', hi: 'Fast' })[s];

/** Which versus screen is up, so room updates patch it instead of rebuilding (keeps sliders under the finger). */
let screen: 'home' | 'room' | 'card' | null = null;
let roomCode = '';
let pollTimer = 0;

export function lobbyClosed(): void {
  screen = null;
  roomCode = '';
  clearInterval(pollTimer);
  stopCard();
}

/** Link a second phone can open (the QR code). On the dev PC itself, swap localhost for the LAN address. */
export function joinUrl(code: string): string {
  if (NATIVE) return `${webBase()}?room=${code}`; // friends without the app join in their browser
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const host = local && __LAN_HOST__ ? __LAN_HOST__ : location.hostname;
  const port = location.port ? `:${location.port}` : '';
  return `${location.protocol}//${host}${port}${location.pathname}?room=${code}`;
}

// ------------------------------------------------------------------ find a room

export interface HomeActions {
  name: string;
  /** App only: the room server address, editable. */
  server?: { label: string; set(v: string): void };
  setName(n: string): void;
  create(): void;
  join(code: string): void;
  list(): void;
  back(): void;
}

export function showVersusHome(a: HomeActions, error = ''): void {
  lobbyClosed();
  screen = 'home';
  showSheet(`
    <h1 class="tab">Versus</h1>
    <p>Race up to 3 friends to empty your jar. Every pop sends junk to whoever’s ahead!</p>
    <div class="field">
      <label for="vs-name"><span>Your name</span></label>
      <input id="vs-name" class="text" maxlength="14" autocomplete="nickname" value="${esc(a.name)}" />
    </div>
    <button class="btn primary" id="vs-create">Create a room</button>
    <div class="join-row">
      <input id="vs-code" class="text code" maxlength="${ROOM_CODE_LENGTH}" placeholder="CODE" autocapitalize="characters" autocomplete="off" spellcheck="false" />
      <button class="btn" id="vs-join">Join</button>
    </div>
    <div class="vs-error" id="vs-error">${esc(error)}</div>
    <div class="nearby">
      <div class="nearby-h">Rooms nearby</div>
      <div id="vs-nearby" class="nearby-list"><span class="muted">Looking…</span></div>
    </div>
    ${a.server ? `<details class="server"><summary>Room server: <span id="vs-server-label">${esc(a.server.label)}</span></summary>
      <div class="join-row"><input id="vs-server" class="text" placeholder="192.168.1.20:5173" autocomplete="off" spellcheck="false" value="${esc(a.server.label)}" />
      <button class="btn" id="vs-server-set">Use</button></div>
      <div class="room-hint">The computer or host running the room server. Leave empty for the default.</div></details>` : ''}
    <button class="btn" id="vs-back">Back</button>
  `);
  panel.querySelector('#vs-server-set')?.addEventListener('click', () => {
    const v = panel.querySelector<HTMLInputElement>('#vs-server')!.value;
    try {
      a.server!.set(v);
      setLobbyError('');
    } catch {
      setLobbyError("That doesn't look like a server address.");
    }
  });
  const name = panel.querySelector<HTMLInputElement>('#vs-name')!;
  name.addEventListener('change', () => a.setName(name.value));
  const code = panel.querySelector<HTMLInputElement>('#vs-code')!;
  const join = () => {
    a.setName(name.value);
    const c = normalizeCode(code.value);
    if (c.length === ROOM_CODE_LENGTH) a.join(c);
    else setLobbyError('Room codes are 4 letters.');
  };
  code.addEventListener('input', () => (code.value = normalizeCode(code.value)));
  code.addEventListener('keydown', (e) => e.key === 'Enter' && join());
  panel.querySelector('#vs-join')!.addEventListener('click', join);
  panel.querySelector('#vs-create')!.addEventListener('click', () => {
    a.setName(name.value);
    a.create();
  });
  panel.querySelector('#vs-back')!.addEventListener('click', a.back);
  panel.querySelector('#vs-nearby')!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-code]');
    if (b) {
      a.setName(name.value);
      a.join(b.dataset.code!);
    }
  });
  a.list();
  pollTimer = window.setInterval(a.list, 2000);
}

export function updateNearby(rooms: RoomSummary[]): void {
  if (screen !== 'home') return;
  const el = panel.querySelector('#vs-nearby');
  if (!el) return;
  el.innerHTML = rooms.length
    ? rooms
        .map(
          (r) =>
            `<button class="nearby-room" data-code="${r.code}"><b>${r.code}</b><span>${esc(r.host)}</span><span class="muted">${r.players}/${r.maxPlayers}</span></button>`,
        )
        .join('')
    : '<span class="muted">No open rooms on this Wi-Fi yet.</span>';
}

export function setLobbyError(msg: string): void {
  const el = panel.querySelector('#vs-error');
  if (el) el.textContent = msg;
}

// ------------------------------------------------------------------ the room

export interface RoomActions {
  set(p: { ready?: boolean }): void;
  /** Host only: level, speed and match length, for everyone. */
  rules(p: Partial<Rules>): void;
  leave(): void;
}

type Rules = Pick<RoomSettings, 'bestOf' | 'level' | 'speed'>;

/** The match's rules. A room server older than 4.1 has no room-wide level and speed: the host's own stand in. */
export function rulesOf(room: RoomState): Rules {
  const host = room.players.find((p) => p.host);
  return { bestOf: room.settings.bestOf, level: room.settings.level ?? host?.level ?? 0, speed: room.settings.speed ?? host?.speed ?? 'med' };
}
export const rulesText = (r: Rules): string => `Level ${r.level + 1} · ${speedLabel(r.speed)}`;

let roomActions: RoomActions | null = null;
/** The rules this screen last showed, and whether you'd said ready to them: to point out a change by the host. */
let shownRules: { key: string; ready: boolean } | null = null;

/** Build the room screen (first time) or patch it with the latest state. */
export function showRoom(room: RoomState, myId: string, a: RoomActions): void {
  roomActions = a;
  if (screen !== 'room' || roomCode !== room.code) buildRoom(room);
  patchRoom(room, myId);
}

function buildRoom(room: RoomState): void {
  lobbyClosed();
  screen = 'room';
  roomCode = room.code;
  shownRules = null;
  const rules = rulesOf(room);
  const url = joinUrl(room.code);
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  showSheet(`
    <h1 class="tab">Your room</h1>
    <div class="room-top">
      <div>
        <div class="room-label">Room code</div>
        <button class="room-code" id="rm-code" aria-label="Share the room link">${room.code.split('').map((c) => `<span>${c}</span>`).join('')}<em id="rm-copied" class="copied" aria-live="polite"></em></button>
        <div class="room-hint">Friends scan this or type the code. Tap the code to share it.</div>
      </div>
      <a class="qr" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Join link">${qr.createSvgTag({ cellSize: 3, margin: 2, scalable: true })}</a>
    </div>
    <div id="rm-players" class="players"></div>
    <div class="rules-h"><b id="rm-rules-h"></b><span id="rm-rules-sub"></span></div>
    <div id="rm-rules-view" class="rules-view hidden"></div>
    <div id="rm-rules-edit">
    <div class="field">
      <label for="rm-lvl"><span>Level</span><span id="rm-lvl-val">${levelLabel(rules.level)}</span></label>
      <div class="stepper">
        <button class="step" id="rm-lvl-dn" aria-label="Lower level">−</button>
        <input id="rm-lvl" type="range" min="0" max="${MAX_LEVEL_VERSUS}" value="${rules.level}" />
        <button class="step" id="rm-lvl-up" aria-label="Raise level">+</button>
      </div>
    </div>
    <div class="field">
      <label><span>Speed</span></label>
      <div class="seg" id="rm-speed">
        ${(['low', 'med', 'hi'] as const).map((v) => `<button data-v="${v}">${speedLabel(v)}</button>`).join('')}
      </div>
    </div>
    <div class="field">
      <label><span>Match</span></label>
      <div class="seg" id="rm-bo">
        <button data-v="3">Best of 3</button><button data-v="5">Best of 5</button><button data-v="7">Best of 7</button>
      </div>
    </div>
    </div>
    <div class="rules-note" id="rm-rules-note" role="status"></div>
    <div class="vs-error" id="vs-error"></div>
    <button class="btn primary" id="rm-ready">I'm ready</button>
    <button class="btn" id="rm-leave">Leave room</button>
  `);
  const lvl = panel.querySelector<HTMLInputElement>('#rm-lvl')!;
  lvl.addEventListener('input', () => {
    panel.querySelector('#rm-lvl-val')!.textContent = levelLabel(Number(lvl.value));
  });
  lvl.addEventListener('change', () => roomActions?.rules({ level: Number(lvl.value) }));
  // −/+ for dialing in an exact handicap without fiddling with the slider
  const step = (d: number) => {
    const v = Math.max(0, Math.min(MAX_LEVEL_VERSUS, Number(lvl.value) + d));
    if (v === Number(lvl.value)) return;
    lvl.value = String(v);
    panel.querySelector('#rm-lvl-val')!.textContent = levelLabel(v);
    roomActions?.rules({ level: v });
  };
  panel.querySelector('#rm-lvl-dn')!.addEventListener('click', () => step(-1));
  panel.querySelector('#rm-lvl-up')!.addEventListener('click', () => step(1));
  // the code and the QR both share the join link (share sheet on phones, else copy it)
  const share = (e: Event) => {
    e.preventDefault();
    void shareRoom(room.code, url);
  };
  panel.querySelector('#rm-code')!.addEventListener('click', share);
  panel.querySelector('.qr')!.addEventListener('click', share);
  panel.querySelectorAll<HTMLButtonElement>('#rm-speed button').forEach((b) =>
    b.addEventListener('click', () => roomActions?.rules({ speed: b.dataset.v as Speed })),
  );
  panel.querySelectorAll<HTMLButtonElement>('#rm-bo button').forEach((b) =>
    b.addEventListener('click', () => roomActions?.rules({ bestOf: toBestOf(Number(b.dataset.v)) })),
  );
  panel.querySelector('#rm-ready')!.addEventListener('click', () => {
    const ready = panel.querySelector('#rm-ready')!.classList.contains('on');
    roomActions?.set({ ready: !ready });
  });
  panel.querySelector('#rm-leave')!.addEventListener('click', () => roomActions?.leave());
}

async function shareRoom(code: string, url: string): Promise<void> {
  const text = `Join my Jelly Jar room: ${code}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Jelly Jar', text, url });
      return;
    } catch (err) {
      if ((err as Error).name === 'AbortError') return; // closed the share sheet
    }
  }
  const note = panel.querySelector<HTMLElement>('#rm-copied');
  try {
    await navigator.clipboard.writeText(url);
    if (note) note.textContent = 'Link copied!';
  } catch {
    if (note) note.textContent = code; // nothing to copy to: at least it's readable
  }
  if (note) {
    note.classList.remove('show');
    void note.offsetWidth;
    note.classList.add('show');
  }
}

function playerRow(p: PlayerInfo, myId: string): string {
  const tags = [p.host ? '<span class="tag">host</span>' : '', p.id === myId ? '<span class="tag you">you</span>' : ''].join('');
  const state = !p.connected ? '<span class="muted">reconnecting…</span>' : p.ready ? '<span class="ready">Ready</span>' : '<span class="muted">not ready</span>';
  return `<div class="player ${p.ready ? 'is-ready' : ''}">
    <div class="pname">${esc(p.name)}${tags}</div>
    <div class="pstate">${state}</div>
  </div>`;
}

function patchRoom(room: RoomState, myId: string): void {
  const me = room.players.find((p) => p.id === myId);
  if (!me) return;
  const list = room.players.map((p) => playerRow(p, myId)).join('');
  const open = room.settings.maxPlayers - room.players.length;
  const waiting =
    room.players.length < 2
      ? '<div class="player waiting"><span class="muted">Waiting for a friend to join…</span></div>'
      : open > 0
        ? `<div class="player waiting"><span class="muted">Room for ${open} more. It starts when everyone’s ready!</span></div>`
        : '';
  panel.querySelector('#rm-players')!.innerHTML = list + waiting;

  const rules = rulesOf(room);
  const host = room.players.find((p) => p.host);
  const hostName = host?.name ?? 'The host';
  // the host gets the controls; everyone else sees the same rules, plainly, and can't change them
  panel.querySelector('#rm-rules-edit')!.classList.toggle('hidden', !me.host);
  panel.querySelector('#rm-rules-view')!.classList.toggle('hidden', me.host);
  panel.querySelector('#rm-rules-h')!.textContent = 'Match rules';
  panel.querySelector('#rm-rules-sub')!.textContent = me.host ? 'You set them for everyone' : `Set by ${hostName}, same for everyone`;
  panel.querySelector('#rm-rules-view')!.innerHTML = [
    ['Level', String(rules.level + 1), stageInfo(rules.level).theme.name],
    ['Speed', speedLabel(rules.speed), ''],
    ['Match', `Best of ${rules.bestOf}`, `First to ${winsNeeded(rules.bestOf)}`],
  ]
    .map(([k, v, sub]) => `<div><span>${k}</span><b>${esc(v)}</b><small>${esc(sub)}</small></div>`)
    .join('');

  const key = `${rules.bestOf}/${rules.level}/${rules.speed}`;
  const note = panel.querySelector<HTMLElement>('#rm-rules-note')!;
  if (shownRules && shownRules.key !== key) {
    note.textContent = me.host ? (room.players.length > 1 ? 'Changed for everyone. All players tap ready again.' : '') : `${hostName} changed the rules.${shownRules.ready ? ' Tap ready again.' : ''}`;
    if (!me.host) {
      const view = panel.querySelector<HTMLElement>('#rm-rules-view')!;
      view.classList.remove('changed');
      void view.offsetWidth; // restart the flash
      view.classList.add('changed');
    }
  } else if (me.ready) note.textContent = '';
  shownRules = { key, ready: me.ready || (shownRules?.key !== key && !!shownRules?.ready) };

  const lvl = panel.querySelector<HTMLInputElement>('#rm-lvl')!;
  if (document.activeElement !== lvl) {
    lvl.value = String(rules.level);
    panel.querySelector('#rm-lvl-val')!.textContent = levelLabel(rules.level);
  }
  panel.querySelector<HTMLButtonElement>('#rm-lvl-dn')!.disabled = rules.level <= 0;
  panel.querySelector<HTMLButtonElement>('#rm-lvl-up')!.disabled = rules.level >= MAX_LEVEL_VERSUS;
  panel.querySelectorAll<HTMLButtonElement>('#rm-speed button').forEach((b) => b.classList.toggle('on', b.dataset.v === rules.speed));
  panel.querySelectorAll<HTMLButtonElement>('#rm-bo button').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === rules.bestOf));
  const ready = panel.querySelector<HTMLButtonElement>('#rm-ready')!;
  ready.classList.toggle('on', me.ready);
  const alone = room.players.length < 2;
  ready.textContent = me.ready ? (alone ? 'Ready! Waiting for a friend…' : room.players.length > 2 ? 'Ready! Waiting for the others…' : 'Ready! Waiting for them…') : "I'm ready";
}

// ------------------------------------------------------------------ between rounds / end of match

/** The score card's beats, in ms after it opens: the point lands, the rows change places, the line that sums it up. */
const POINT_AT = 700;
const MOVE_AT = 1500;
const SUM_AT = 1900;
/** End of match: the buttons wait until the final standings are in, so a quick Rematch can't take them off the screen. */
const BUTTONS_AT = 2900;

let cardTimers: number[] = [];
function stopCard(): void {
  cardTimers.forEach((t) => (clearTimeout(t), clearInterval(t)));
  cardTimers = [];
}
const later = (ms: number, fn: () => void) => cardTimers.push(window.setTimeout(fn, ms));

export interface CardOptions {
  /** This round's win was just counted: show it land (else the card opens on the final numbers). */
  fresh?: boolean;
  /** When the next round's countdown starts (performance.now() time). */
  nextAt?: number;
  /** The point landed (for the sound and buzz). `last`: it won the match. */
  onPoint?: (last: boolean) => void;
}

function standRow(s: Standing, need: number, over: boolean): string {
  const pips = Array.from({ length: need }, (_, i) => `<i class="${i < s.wins ? 'on' : ''}"></i>`).join('');
  return `<div class="srow ${s.me ? 'me' : ''} ${s.leader ? 'lead' : ''}" data-id="${esc(s.id)}">
    <span class="scrown">${s.leader ? icon('crown') : ''}</span>
    <span class="sname"><b class="tname">${esc(s.name)}${s.me ? ' (you)' : ''}</b><span class="sneeds ${s.needs === 1 && !over ? 'hot' : ''}">${needsText(s, over)}</span></span>
    <span class="pips">${pips}</span>
    <b class="swins" aria-label="${s.wins} wins">${s.wins}</b>
  </div>`;
}

/** The standings table, its summary line under it. Fresh wins play out: point, then places, then the summary. */
function playStandings(room: RoomState, myId: string, o: CardOptions): void {
  const box = panel.querySelector<HTMLElement>('.standings')!;
  const sum = panel.querySelector<HTMLElement>('.ssum');
  const need = winsNeeded(room.settings.bestOf);
  const draw = (r: RoomState) => (box.innerHTML = standings(r, myId).map((s) => standRow(s, need, r.phase === 'matchOver')).join(''));
  const sumUp = () => {
    if (!sum) return;
    const h = headline(room, myId);
    sum.textContent = h.text;
    sum.className = `ssum in ${h.hot ? 'hot' : ''}`;
  };
  const winner = room.players.find((p) => p.id === room.roundWinner);
  if (!o.fresh || !winner) {
    draw(room);
    return sumUp();
  }
  const rowOf = (id: string) => [...box.querySelectorAll<HTMLElement>('.srow')].find((e) => e.dataset.id === id);
  draw(beforeWin(room));
  later(POINT_AT, () => {
    const row = rowOf(winner.id);
    if (!row) return;
    row.classList.add('scored');
    row.querySelectorAll('.pips i')[winner.wins - 1]?.classList.add('on', 'new');
    row.querySelector('.swins')!.textContent = String(winner.wins);
    const s = standings(room, myId).find((x) => x.id === winner.id)!;
    const needs = row.querySelector<HTMLElement>('.sneeds')!;
    needs.textContent = needsText(s);
    needs.classList.toggle('hot', s.needs === 1);
    o.onPoint?.(room.phase === 'matchOver');
  });
  later(MOVE_AT, () => {
    // slide each row from its old place to its new one
    const from = new Map([...box.querySelectorAll<HTMLElement>('.srow')].map((e) => [e.dataset.id, e.getBoundingClientRect().top]));
    draw(room);
    rowOf(winner.id)?.classList.add('scored');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    box.querySelectorAll<HTMLElement>('.srow').forEach((e) => {
      const d = (from.get(e.dataset.id) ?? 0) - e.getBoundingClientRect().top;
      if (d) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(0.3, 1.3, 0.5, 1)' });
    });
  });
  later(SUM_AT, sumUp);
}

function reasonText(room: RoomState, iWon: boolean): string {
  const duel = room.players.length <= 2;
  const winner = room.players.find((p) => p.id === room.roundWinner)?.name ?? 'They';
  switch (room.roundReason) {
    case 'cleared':
      return iWon ? 'You emptied your jar first.' : duel ? 'They emptied their jar first.' : `${esc(winner)} emptied their jar first.`;
    case 'toppedOut':
      if (!room.roundWinner) return 'Every jar overflowed.';
      if (!duel) return iWon ? 'Last jar standing!' : `${esc(winner)} had the last jar standing.`;
      return iWon ? 'Their jar overflowed.' : 'Your jar overflowed.';
    case 'forfeit':
      return duel ? 'Your opponent left the match.' : 'The others left the match.';
    default:
      return '';
  }
}

const nameOf = (room: RoomState, id?: string) => room.players.find((p) => p.id === id)?.name ?? 'Someone';

export function showRoundOver(room: RoomState, myId: string, o: CardOptions = {}): void {
  lobbyClosed();
  screen = 'card';
  const iWon = room.roundWinner === myId;
  show(`
    <h1 class="tab ${iWon ? 'win' : 'loss'}">${iWon ? 'You take it!' : !room.roundWinner ? 'No winner' : room.players.length > 2 ? `${esc(nameOf(room, room.roundWinner))}'s round` : 'Their round'}</h1>
    <div class="round-k">Round ${room.round}</div>
    <p class="r-why">${reasonText(room, iWon)}</p>
    <div class="srace">First to ${winsNeeded(room.settings.bestOf)} wins takes the match</div>
    <div class="standings"></div>
    <div class="ssum" role="status"></div>
    <p class="next-round">Next round coming up…</p>
  `);
  playStandings(room, myId, o);
  const { nextAt } = o;
  if (nextAt === undefined) return;
  const next = panel.querySelector('.next-round')!;
  const tick = () => {
    const left = Math.ceil((nextAt - performance.now()) / 1000);
    next.innerHTML = left > 0 ? `Next round in <b>${left}</b>` : 'Here we go!';
  };
  tick();
  cardTimers.push(window.setInterval(tick, 200));
}

export interface MatchActions {
  rematch(): void;
  leave(): void;
}

export function showMatchOver(room: RoomState, myId: string, a: MatchActions, o: CardOptions = {}): void {
  lobbyClosed();
  screen = 'card';
  const iWon = room.matchWinner === myId;
  const solo = room.players.length < 2;
  show(`
    <h1 class="tab ${iWon ? 'win' : 'loss'}">${iWon ? 'You win the match!' : room.players.length > 2 ? `${esc(nameOf(room, room.matchWinner))} wins the match` : 'They win the match'}</h1>
    <p class="r-why">${reasonText(room, iWon)}</p>
    <div class="srace">Final standings</div>
    <div class="standings"></div>
    <div class="mo-actions">
    ${solo ? '' : '<button class="btn primary" id="mo-rematch">Rematch</button>'}
    <button class="btn" id="mo-leave">${solo ? 'Back' : 'Leave room'}</button>
    </div>
  `);
  playStandings(room, myId, o);
  if (o.fresh) {
    const box = panel.querySelector<HTMLElement>('.mo-actions')!;
    box.classList.add('wait');
    later(BUTTONS_AT, () => box.classList.remove('wait'));
  }
  panel.querySelector('#mo-rematch')?.addEventListener('click', a.rematch);
  panel.querySelector('#mo-leave')!.addEventListener('click', a.leave);
}

/** In-match menu: the round keeps running underneath (there is no pausing a duel). */
export function showLeaveConfirm(onStay: () => void, onLeave: () => void, ffa = false): void {
  stopCard();
  screen = 'card';
  show(`
    <h1 class="tab">Leave match?</h1>
    <p>The round keeps going while this is open.<br>${ffa ? "You'll be out of the match." : 'Leaving hands your opponent the match.'}</p>
    <button class="btn primary" id="lc-stay">Keep playing</button>
    <button class="btn" id="lc-leave">Leave match</button>
  `);
  panel.querySelector('#lc-stay')!.addEventListener('click', onStay);
  panel.querySelector('#lc-leave')!.addEventListener('click', onLeave);
}
