/**
 * How points work (2.0+): one short card with a stage's real numbers (its speed multiplier and par already
 * applied), shown on the map's stage sheet, from the stage card at the start of a level, on the pause screen
 * and in How to play. It comes up on its own before the first level a player ever starts.
 */
import { icon, type IconName } from './icons';
import { CLEAN_MAX, CLEAN_POINTS, JELLY_DOUBLINGS, JELLY_POINTS, PAR_POINTS, RUSH_SCORE_MULT, SPEEDS, TOON_CELL_POINTS, type SpeedSetting } from '@jelly/core';

export interface PointsInfo {
  /** The speed's score multiplier (1, 2 or 3); null for the general rules (How to play). */
  mult: number | null;
  /** The level's par in Drops; null when there's no one level (How to play). */
  par: number | null;
  /** Toon Blobs can turn up (Level 5 / stage 2-2 and later). */
  toons: boolean;
}

export const POINTS_SEEN = 'jellyjar.seen.points';

export function pointsInfo(speed: SpeedSetting, par: number, toons: boolean): PointsInfo {
  return { mult: SPEEDS[speed].scoreMult, par, toons };
}

const n = (v: number) => v.toLocaleString();
const SPEED_NAME: Record<number, string> = { 2: 'Medium', 3: 'Fast' };

/** The rows: what you do, and what it's worth. */
function rows(p: PointsInfo): [IconName, string, string][] {
  const m = p.mult ?? 1;
  const chain = Array.from({ length: JELLY_DOUBLINGS + 1 }, (_, i) => n(JELLY_POINTS * m * 2 ** i)).join(' → ');
  const out: [IconName, string, string][] = [
    ['candy', 'Pop a Jelly', n(JELLY_POINTS * m)],
    ['chain', 'Pop more at once: each next Jelly doubles', chain],
    ['bolt', 'Sugar Rush: every pop', `×${RUSH_SCORE_MULT}`],
    ['boom', 'Rush over: a Sugar Crash bonus for all it popped', 'bonus'],
  ];
  if (p.toons) out.push(['balloon', 'Toon Blob blast: each thing it takes out', n(TOON_CELL_POINTS * m)]);
  out.push(
    ['target', p.par !== null ? `Each Drop you have left under par (${p.par})` : 'Each Drop you have left under par', `+${n(PAR_POINTS * m)}`],
    ['sparkle', `Clean jar: ${CLEAN_MAX} loose halves or fewer when you finish`, `+${n(CLEAN_POINTS * m)}`],
  );
  return out;
}

/** The full card body. */
export function pointsHtml(p: PointsInfo): string {
  const note =
    p.mult === null
      ? 'Medium speed doubles every number, Fast triples it.'
      : p.mult > 1
        ? `${SPEED_NAME[p.mult]} speed: these already include ×${p.mult}.`
        : 'Big chains and Drops to spare: that\'s where the big points are.';
  return `<div class="points">
    ${rows(p)
      .map(([ic, what, worth]) => `<div class="pt-row"><span class="pt-ic" aria-hidden="true">${icon(ic)}</span><span class="pt-what">${what}</span><b class="pt-worth">${worth}</b></div>`)
      .join('')}
    <p class="pt-note">${note}</p>
  </div>`;
}

/** One line for small spaces (the stage card): the numbers that change from level to level. */
export function pointsLine(p: PointsInfo): string {
  const m = p.mult ?? 1;
  return `Jelly ${n(JELLY_POINTS * m)}, chains double${p.par !== null ? `, par ${p.par}` : ''}`;
}
