/**
 * One intonation profile for every screen that listens, ported from the native
 * `music/IntonationProfile.kt` (ClickUp 1amndjntq97).
 */
export const IN_TUNE_MORIA = 3.0;
export const SILENCE_RMS = 0.012;
export const WINDOW_MS = 46.44;
export const LIVE_HOP_MS = WINDOW_MS;
export const OFFLINE_HOP_MS = 23.22;
export const LIVE_MIN_STABLE_MS = 139.0;
export const OFFLINE_MIN_NOTE_MS = 93.0;
export const OFFLINE_MAX_GAP_MS = 46.0;
export const OFFLINE_STEADY_MS = 116.0;
export const WAIT_HOLD_MS = 300.0;
export const WAIT_TOLERANCES_MORIA: readonly number[] = [IN_TUNE_MORIA, 2.5, 2.0];

const lastLevel = WAIT_TOLERANCES_MORIA.length - 1;

export function waitTolerance(level: number): number {
  return WAIT_TOLERANCES_MORIA[Math.min(lastLevel, Math.max(0, level))];
}

export function nextWaitLevel(level: number, withoutSkips: boolean): number {
  const current = Math.min(lastLevel, Math.max(0, level));
  return withoutSkips ? Math.min(current + 1, lastLevel) : current;
}

export function isInTune(deviationMoria: number, toleranceMoria = IN_TUNE_MORIA): boolean {
  return Math.abs(deviationMoria) <= toleranceMoria;
}

export function samplesIn(durationMs: number, sampleRate: number): number {
  return Math.round((durationMs * sampleRate) / 1000.0);
}

export function framesIn(durationMs: number, hopMs: number): number {
  return Math.round(durationMs / hopMs);
}
