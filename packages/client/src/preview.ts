/**
 * The preview build (VITE_KITCHEN=1, see vite.config.ts): the whole game as one page, to try a change before it's
 * released. It never reads or posts world scores, and every Candy Kitchen world is open in it.
 */
export const PREVIEW = import.meta.env?.VITE_KITCHEN === '1';
