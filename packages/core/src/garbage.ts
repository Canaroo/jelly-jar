import type { Board } from './board';
import { H, MAX_GARBAGE_PER_DROP, W } from './constants';
import type { Rng } from './rng';
import type { Attack, Color, Pos } from './types';

/**
 * Lines cleared in one Drop cycle → garbage. 0–1 lines send nothing; 2+ send one segment per line
 * (capped at 4), colored by the lines that produced them.
 */
export function buildAttack(lineColors: Color[], rng: Rng): Attack | null {
  if (lineColors.length < 2) return null;
  const colors = lineColors.slice(0, MAX_GARBAGE_PER_DROP);
  const cols = [...Array(W).keys()];
  for (let i = cols.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [cols[i], cols[j]] = [cols[j], cols[i]];
  }
  return { colors, columns: cols.slice(0, colors.length).sort((a, b) => a - b) };
}

/** Drop garbage into the hidden buffer row above each target column; gravity settles it. */
export function placeGarbage(board: Board, attack: Attack): Pos[] {
  const placed: Pos[] = [];
  attack.colors.forEach((color, i) => {
    const x = attack.columns[i];
    for (const y of [H - 2, H - 1]) {
      if (board.isFree(x, y)) {
        board.set(x, y, { kind: 'half', color, link: null, garbage: true });
        placed.push({ x, y });
        return;
      }
    }
  });
  return placed;
}
