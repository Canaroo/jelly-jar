/**
 * "Apothecary Confectionery" (1.23): the cozy candy-lab look shared by the canvas HUD cards.
 * Cards and menus are Midnight Berry glass with a sugar rim and a specular top edge; the jar and the
 * stage backdrops keep each stage's own colors, so the pieces always pop.
 */
import type { Graphics } from 'pixi.js';

export const CARD = 0x1c172e;
export const CARD_EDGE = 0x3a2e5c;
export const CARD_MUTED = 0xa59cc8;
/** Chunky rounded display face for callouts; the tabular HUD numbers keep the system UI font. */
export const DISPLAY_FONT = 'Fredoka, ui-rounded, "SF Pro Rounded", Nunito, system-ui, sans-serif';

/** The ink every sticker in the game is outlined in (the menus' `--ink`). */
export const CARD_INK = 0x17111f;

/**
 * A HUD card in the sticker style (3.1+; it was berry glass with a light rim, a fourth look of its own): the dark
 * berry fill stays so the numbers keep their contrast, with a thick ink outline, a hard ink shadow below, and a
 * thin coloured rim inside the outline (the stage's own colour on the Next box).
 */
export function candyCard(g: Graphics, x: number, y: number, w: number, h: number, r = 12, alpha = 0.9, edge = CARD_EDGE, edgeW = 2): void {
  const ink = Math.max(3, edgeW + 1);
  g.roundRect(x, y + 4, w, h, r).fill({ color: CARD_INK });
  g.roundRect(x, y, w, h, r).fill({ color: CARD, alpha: Math.max(alpha, 0.96) }).stroke({ width: ink, color: CARD_INK });
  // the coloured rim, just inside the ink
  g.roundRect(x + ink * 0.5 + 1, y + ink * 0.5 + 1, w - ink - 2, h - ink - 2, Math.max(2, r - ink * 0.5 - 1)).stroke({ width: 1.5, color: edge, alpha: 0.9 });
  // a soft sheen in the upper half
  g.roundRect(x + ink + 2, y + ink + 2, w - (ink + 2) * 2, h * 0.36, Math.max(2, r - 4)).fill({ color: 0xffffff, alpha: 0.03 });
}
