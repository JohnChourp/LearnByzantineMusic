import type { ModeName } from '../music/mode';

import { ModeScaleDefinition, SCALE_BY_MODE } from './scales';

/**
 * A made-up scale Σπάθη does not fit: its Γα is 4 μόρια under Κε, where Σπάθη puts Δι. No ήχος has one, and the pages
 * must still refuse such a χρόα.
 */
export const MISFIT_SCALE = new ModeScaleDefinition('HARD_CHROMATIC', 'NI', [12, 10, 26, 2, 2, 10, 10]);

/** Puts [MISFIT_SCALE] on Πλ. Β΄ and returns what puts its own scale back: call it when the test ends. */
export function misfitOnPlagalSecond(): () => void {
  const table = SCALE_BY_MODE as Record<ModeName, ModeScaleDefinition>;
  const own = table.PLAGAL_SECOND;
  table.PLAGAL_SECOND = MISFIT_SCALE;
  return () => {
    table.PLAGAL_SECOND = own;
  };
}
