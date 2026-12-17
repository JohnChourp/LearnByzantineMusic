import { type ChroaName, chroaByName } from '../../modes/chroai';
import { MODES, type Mode, modeFromKey } from '../../music/mode';

/**
 * The context keys and starting mode of a recording's analysis, ported from the companion of the native
 * `analysis/AnalysisSettingsStore.kt` (ClickUp 1amndjntq9a). A context is a hymn, shared by all its
 * recordings, or a single recording.
 */
export function hymnContextKey(modeKey: string, hymnCode: string): string {
  return `hymn:${modeKey}:${hymnCode}`;
}

export function recordingContextKey(uri: string): string {
  return `recording:${uri}`;
}

/**
 * The mode an analysis opens on: the one stored for its context, else the one it was opened with (the
 * hymn's mode), else Α΄. A stored key that names no mode is skipped, never thrown on.
 */
export function resolveAnalysisMode(stored: string | null | undefined, requested: string | null | undefined): Mode {
  return modeFromKey(stored) ?? modeFromKey(requested) ?? MODES[0];
}

/**
 * The stored χρόα of a context (ClickUp 1amndjnu39m): `<modeKey>:<CHROA>`, empty for none. The mode is kept with it,
 * so a χρόα comes back only on the mode it was chosen for: a mode that changed some other way (a learning-data
 * import writes `|mode` alone) opens without it.
 */
export function encodeAnalysisChroa(modeKey: string, chroa: ChroaName | null): string {
  return chroa === null ? '' : `${modeKey}:${chroa}`;
}

/** The χρόα [stored] keeps for [modeKey]; null for none, another mode, or an old or broken value. */
export function decodeAnalysisChroa(stored: string | null | undefined, modeKey: string): ChroaName | null {
  const colon = stored?.lastIndexOf(':') ?? -1;
  if (!stored || colon < 0 || stored.slice(0, colon) !== modeKey) return null;
  return chroaByName(stored.slice(colon + 1))?.name ?? null;
}
