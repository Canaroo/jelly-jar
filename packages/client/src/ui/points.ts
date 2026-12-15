/**
 * How points work (2.0+): one short card with a stage's real numbers (its speed multiplier and par already
 * applied), shown on the map's stage sheet, from the stage card at the start of a level, on the pause screen
 * and in How to play. It comes up on its own before the first level a player ever starts.
 */
import { icon, type IconName } from './icons';
import { CLEAN_MAX, CLEAN_POINTS, CRASH_MAX_POPS, SHAKE_MIN_POPS, sugarCrashBase, JELLY_DOUBLINGS, JELLY_POINTS, PAR_POINTS, RUSH_SCORE_MULT, SPEEDS, TOON_CELL_POINTS, type SpeedSetting } from '@jelly/core';

export interface PointsInfo {
  /** The speed's score multiplier (1, 2 or 3); null for the general rules (How to play). */
  mult: number | null;
  /** The level's par in Drops; null when there's no one level (How to play). */
  par: number | null;
  /** Toon Blobs can turn up (Level 5 / stage 2-2 and later). */
  toons: boolean;
  /** A Sugar Shake can be earned (Endless). How to play shows it too, marked Endless. */
  shake?: boolean;
}

export const POINTS_SEEN = 'jellyjar.seen.points';

export function pointsInfo(speed: SpeedSetting, par: number, toons: boolean, shake = false): PointsInfo {
  return { mult: SPEEDS[speed].scoreMult, par, toons, shake };
}

const n = (v: number) => v.toLocaleString();
const SPEED_NAME: Record<number, string> = { 2: 'Medium', 3: 'Fast' };

/** Pop counts for the Sugar Crash ladder: enough to show it grows with the square, up to its cap. */
const CRASH_STEPS = [10, 25, 50, CRASH_MAX_POPS];
const crash = (pops: number, m: number) => sugarCrashBase(pops) * m;

type Row = [IconName, string, string, string?];

/** The rows: what you do, what it's worth, and (for the Sugar Crash) a ladder of examples under it. */
function rows(p: PointsInfo): Row[] {
  const m = p.mult ?? 1;
  const chain = Array.from({ length: JELLY_DOUBLINGS + 1 }, (_, i) => n(JELLY_POINTS * m * 2 ** i)).join(' → ');
  // since 3.3 the Crash shows its real numbers: it grows with the square of the pops, which is the reason to save
  // a Rush for a crowded jar (it said only "bonus" before)
  const ladder = CRASH_STEPS.map(
    (k) => `<span class="pt-step"><i>${k === CRASH_MAX_POPS ? `${k}+` : k} pops</i> +${n(crash(k, m))}</span>`,
  ).join('');
  const out: Row[] = [
    ['candy', 'Pop a Jelly', n(JELLY_POINTS * m)],
    ['chain', 'Pop more at once: each next Jelly doubles', chain],
    ['bolt', 'Sugar Rush: every pop', `×${RUSH_SCORE_MULT}`],
    [
      'boom',
      'Sugar Crash: a bonus when a Rush ends, for every piece it popped. Twice the pops, 4× the bonus, so save it for a crowded jar!',
      '',
      ladder,
    ],
  ];
  // since 3.4: the Shake was only ever named on the badge's hover label, which phones never show
  if (p.shake || p.mult === null)
    out.push([
      'heart',
      `Sugar Shake${p.mult === null ? ' (Endless)' : ''}: pop ${SHAKE_MIN_POPS}+ in one Rush to earn it. If your jar overflows, it saves your run. Once a run.`,
      '1 save',
    ]);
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
      .map(
        ([ic, what, worth, ladder]) =>
          `<div class="pt-row${ladder ? ' has-ladder' : ''}"><span class="pt-ic" aria-hidden="true">${icon(ic)}</span><span class="pt-what">${what}</span><b class="pt-worth">${worth}</b>${ladder ? `<span class="pt-ladder">${ladder}</span>` : ''}</div>`,
      )
      .join('')}
    <p class="pt-note">${note}</p>
  </div>`;
}

/** One line for small spaces (the stage card): the numbers that change from level to level. */
export function pointsLine(p: PointsInfo): string {
  const m = p.mult ?? 1;
  return `Jelly ${n(JELLY_POINTS * m)}, chains double${p.par !== null ? `, par ${p.par}` : ''}`;
}
