import { H, W } from './constants';
import type { Cell, Color, Pos } from './types';

const DIR: Record<'L' | 'R' | 'U' | 'D', Pos> = {
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
  U: { x: 0, y: 1 },
  D: { x: 0, y: -1 },
};

export class Board {
  readonly cells: (Cell | null)[];

  constructor(cells?: (Cell | null)[]) {
    this.cells = cells ?? new Array<Cell | null>(W * H).fill(null);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x < W && y >= 0 && y < H;
  }

  get(x: number, y: number): Cell | null {
    return this.inBounds(x, y) ? this.cells[y * W + x] : null;
  }

  set(x: number, y: number, c: Cell | null): void {
    this.cells[y * W + x] = c;
  }

  isFree(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.cells[y * W + x] === null;
  }

  partnerOf(x: number, y: number): Pos | null {
    const c = this.get(x, y);
    if (!c || !c.link) return null;
    const d = DIR[c.link];
    return { x: x + d.x, y: y + d.y };
  }

  countJellies(): number {
    let n = 0;
    for (const c of this.cells) if (c?.kind === 'jelly') n++;
    return n;
  }

  clone(): Board {
    return new Board(this.cells.map((c) => (c ? { ...c } : null)));
  }

  /**
   * Test/debug helper. Rows are given top→bottom and are placed so the LAST row is y=0.
   * '.' empty, 'R' 'B' 'Y' jelly, 'r' 'b' 'y' loose Drop half.
   */
  static fromRows(rows: string[]): Board {
    const b = new Board();
    const map: Record<string, Color> = { r: 0, b: 1, y: 2 };
    rows.forEach((row, i) => {
      const y = rows.length - 1 - i;
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const lower = ch.toLowerCase();
        if (!(lower in map)) throw new Error(`bad cell '${ch}'`);
        b.set(x, y, { kind: ch === lower ? 'half' : 'jelly', color: map[lower], link: null });
      }
    });
    return b;
  }

  /** Link (x,y) with (x+1,y) as a horizontal pair. */
  linkH(x: number, y: number): void {
    this.get(x, y)!.link = 'R';
    this.get(x + 1, y)!.link = 'L';
  }

  /** Link (x,y) with (x,y+1) as a vertical pair. */
  linkV(x: number, y: number): void {
    this.get(x, y)!.link = 'U';
    this.get(x, y + 1)!.link = 'D';
  }
}
