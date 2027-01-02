import type { Board } from './board';
import { H, W } from './constants';

/**
 * Move every unsupported Drop piece down one row. Jellies are anchored and never fall, except during
 * Squish-O's slam (`jellies`), when they drop like everything else.
 *  - loose 1×1 half: falls if the cell below is empty
 *  - horizontal pair: falls only if BOTH cells below are empty (one supported half holds it up)
 *  - vertical pair: falls as one unit if the cell below its bottom half is empty
 * Processes bottom→top so a stack of loose pieces falls together in one step.
 * Returns true if anything moved.
 */
export function stepGravity(board: Board, jellies = false): boolean {
  let moved = false;
  for (let y = 1; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const c = board.get(x, y);
      if (!c || c.candy || (c.kind === 'jelly' && !jellies)) continue;
      switch (c.link) {
        case 'L': // handled by the left half
        case 'D': // handled by the bottom half
          break;
        case 'R': {
          if (board.isFree(x, y - 1) && board.isFree(x + 1, y - 1)) {
            const r = board.get(x + 1, y);
            board.set(x, y - 1, c);
            board.set(x + 1, y - 1, r);
            board.set(x, y, null);
            board.set(x + 1, y, null);
            moved = true;
          }
          break;
        }
        case 'U': {
          if (board.isFree(x, y - 1)) {
            const top = board.get(x, y + 1);
            board.set(x, y - 1, c);
            board.set(x, y, top);
            board.set(x, y + 1, null);
            moved = true;
          }
          break;
        }
        default: {
          if (board.isFree(x, y - 1)) {
            board.set(x, y - 1, c);
            board.set(x, y, null);
            moved = true;
          }
        }
      }
    }
  }
  return moved;
}
