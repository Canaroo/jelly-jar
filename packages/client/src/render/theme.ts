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

/** A berry-glass card: fill, a 2px sugar rim, and a thin highlight along the top edge. */
export function candyCard(g: Graphics, x: number, y: number, w: number, h: number, r = 12, alpha = 0.9, edge = CARD_EDGE, edgeW = 2): void {
  g.roundRect(x, y, w, h, r).fill({ color: CARD, alpha }).stroke({ width: edgeW, color: edge, alpha: 0.95 });
  // specular top edge, inset so it sits inside the rim
  g.moveTo(x + r * 0.9, y + edgeW + 1)
    .lineTo(x + w - r * 0.9, y + edgeW + 1)
    .stroke({ width: 1, color: 0xffffff, alpha: 0.14, cap: 'round' });
  // a soft sheen in the upper half
  g.roundRect(x + edgeW + 2, y + edgeW + 2, w - (edgeW + 2) * 2, h * 0.38, Math.max(2, r - 4)).fill({ color: 0xffffff, alpha: 0.025 });
}
