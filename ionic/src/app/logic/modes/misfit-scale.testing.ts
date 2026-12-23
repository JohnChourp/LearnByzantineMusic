import type { ModeName } from '../music/mode';

import { ModeScaleDefinition, SCALE_BY_MODE } from './scales';

/**
 * A scale Σπάθη does not fit: its Βου–Γα is 4 μόρια, and Σπάθη's Γα, 24 below Κε, would fall under Βου. It was
 * Πλ. Β΄'s until ClickUp 1amndjnwyam; no ήχος has one now, and the pages must still refuse such a χρόα.
 */
export const MISFIT_SCALE = new ModeScaleDefinition('HARD_CHROMATIC', 'NI', [6, 20, 4, 12, 6, 20, 4]);

/** Puts [MISFIT_SCALE] on Πλ. Β΄ and returns what puts its own scale back: call it when the test ends. */
export function misfitOnPlagalSecond(): () => void {
  const table = SCALE_BY_MODE as Record<ModeName, ModeScaleDefinition>;
  const own = table.PLAGAL_SECOND;
  table.PLAGAL_SECOND = MISFIT_SCALE;
  return () => {
    table.PLAGAL_SECOND = own;
  };
}
