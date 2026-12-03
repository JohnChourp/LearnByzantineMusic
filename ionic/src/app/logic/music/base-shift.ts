/**
 * The «Μεταφορά βάσης» range, ported from the native `music/BaseShift.kt` (ClickUp 1amndjntq97):
 * ±36 μόρια, the one place the range is declared. The global shift is added on top of a mode's own
 * and clamped at the point of use, never written back.
 */
export const BASE_SHIFT_MIN_MORIA = -36;
export const BASE_SHIFT_MAX_MORIA = 36;
export const BASE_SHIFT_DEFAULT_MORIA = 0;

export function clampBaseShift(moria: number): number {
  return Math.min(BASE_SHIFT_MAX_MORIA, Math.max(BASE_SHIFT_MIN_MORIA, moria));
}

export function combinedBaseShift(modeShiftMoria: number, globalShiftMoria: number): number {
  return clampBaseShift(modeShiftMoria + globalShiftMoria);
}
