import { jarName, type Gift, type JourneyStage } from '@jelly/core';
import { C } from '../tokens';
import { COLOR_NAME, bestDiffers, giftsFrom, loadDuet, takesTotal, type DuetSave } from './duetStore';
import { icon, jelly } from './icons';
import { hideOverlay, panel, show } from './screens';

/** Duet Hall's screens (4.3+): the gifts between two jars. */

const COLORS = [C.red, C.blue, C.yellow];
const n = (v: number) => v.toLocaleString('en-US');

/** The gifts as a row of little ribboned pieces: which Drop each comes with, and its column (1–8, from the left). */
export function giftsHtml(gifts: readonly Gift[]): string {
  if (!gifts.length) return `<p class="dnone">No gifts this time. Every chain (a pop that sets off another) sends one.</p>`;
  const sorted = [...gifts].sort((a, b) => a.drop - b.drop);
  return `<ol class="dgifts">${sorted
    .map((g) => `<li aria-label="${COLOR_NAME[g.color]}, Drop ${g.drop}, column ${g.x + 1}"><i style="background:${COLORS[g.color]}"></i><b>Drop ${g.drop}</b><span class="dcol" aria-hidden="true">${Array.from({ length: 8 }, (_, x) => `<u${x === g.x ? ` style="background:${COLORS[g.color]}"` : ''}></u>`).join('')}</span></li>`)
    .join('')}</ol>`;
}

export interface BetweenHandlers {
  onNext: () => void;
  /** Play jar `jar` again. */
  onRedo: (jar: number) => void;
  onBest: () => void;
  onMap: () => void;
}

/** Jar A (or B) is cleared: its score, the gifts going to the next jar, and the choice to go on or try it again. */
export function showBetween(d: DuetSave, h: BetweenHandlers): void {
  const done = d.takes.length;
  const next = jarName(done);
  const made = giftsFrom(d.takes);
  const last = d.takes[done - 1];
  const bestToo = bestDiffers(d, done);
  const bestGifts = giftsFrom(d.best.slice(0, done)).length;
  const jars = done === 1 ? 'Jar A' : 'Jars A and B';
  show(`
    <h1 class="tab win">Jar ${jarName(done - 1)} cleared!</h1>
    <div class="dpair" aria-hidden="true">${jelly(C.red, 'grin')}${icon('gift')}<span class="dflip">${jelly(C.blue, 'wow')}</span></div>
    <div class="result-score"><small>${done > 1 ? 'Score so far' : 'Score'}</small><b>${n(takesTotal(d.takes))}</b></div>
    ${done > 1 ? `<p class="note">This jar: ${n(last.score)}</p>` : ''}
    <h2 class="dhead">${made.length === 1 ? '1 gift' : `${made.length} gifts`} for Jar ${next}</h2>
    ${giftsHtml(made)}
    <button class="btn next" id="dnext">${icon('play')}Play Jar ${next}</button>
    <div class="row2"><button class="btn" id="dredo">${icon('retry')}Redo Jar ${jarName(done - 1)}</button><button class="btn" id="dmap">${icon('map')}Map</button></div>
    ${bestToo ? `<button class="btn dbest" id="dbest">Use ${jars} from my best (${n(takesTotal(d.best.slice(0, done)))}, ${bestGifts} ${bestGifts === 1 ? 'gift' : 'gifts'})</button>` : ''}
  `);
  const on = (id: string, fn: () => void) =>
    panel.querySelector(id)?.addEventListener('click', () => {
      hideOverlay();
      fn();
    });
  on('#dnext', h.onNext);
  on('#dredo', () => h.onRedo(done - 1));
  on('#dmap', h.onMap);
  on('#dbest', h.onBest);
}

/** The map card's line on where you are in a Duet: "Jar A is done: 5,230 and 7 gifts." Empty before the first jar. */
export function duetStatus(st: JourneyStage): string {
  const jars = st.duet!.jars.length;
  const { takes } = loadDuet(st.id, jars);
  if (!takes.length) return '';
  const g = giftsFrom(takes.slice(0, jars - 1)).length;
  const who = takes.length === 1 || jars === 2 ? 'Jar A' : 'Jars A and B';
  return `Your ${who}: ${n(takesTotal(takes.slice(0, jars - 1)))} and ${g} ${g === 1 ? 'gift' : 'gifts'}, ready for Jar ${jarName(Math.min(takes.length, jars - 1))}.`;
}
