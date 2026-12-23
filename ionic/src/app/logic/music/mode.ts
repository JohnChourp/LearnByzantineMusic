import type { PhthongName } from './phthong';

/**
 * The eight ήχοι, ported from the native `music/Mode.kt` (ClickUp 1amndjntq97). `key` and
 * `anastasimatarionFolder` are frozen: they live in users' preferences and folders («Α΄» ends in
 * U+0384, never normalise it). The mode → scale table is `SCALE_BY_MODE` in `modes/scales.ts`.
 */
export interface Mode {
  readonly name: ModeName;
  readonly key: string;
  readonly number: number;
  /** The φθόγγοι of its opening martyria, by the 1881 Committee (the paragraphs are in the native enum). */
  readonly openings: readonly PhthongName[];
  readonly anastasimatarionFolder: string;
}

export type ModeName =
  'FIRST' | 'SECOND' | 'THIRD' | 'FOURTH' | 'PLAGAL_FIRST' | 'PLAGAL_SECOND' | 'VARYS' | 'PLAGAL_FOURTH';

export const MODES: readonly Mode[] = [
  { name: 'FIRST', key: 'first', number: 1, openings: ['PA', 'KE'], anastasimatarionFolder: 'Ήχος Α΄' },
  { name: 'SECOND', key: 'second', number: 2, openings: ['DI'], anastasimatarionFolder: 'Ήχος Β΄' },
  { name: 'THIRD', key: 'third', number: 3, openings: ['GA'], anastasimatarionFolder: 'Ήχος Γ΄' },
  { name: 'FOURTH', key: 'fourth', number: 4, openings: ['PA', 'VOU', 'DI'], anastasimatarionFolder: 'Ήχος Δ΄' },
  { name: 'PLAGAL_FIRST', key: 'plagal_first', number: 5, openings: ['PA'], anastasimatarionFolder: 'Ήχος πλ. Α΄' },
  { name: 'PLAGAL_SECOND', key: 'plagal_second', number: 6, openings: ['PA'], anastasimatarionFolder: 'Ήχος πλ. Β΄' },
  { name: 'VARYS', key: 'varys', number: 7, openings: ['GA', 'ZO'], anastasimatarionFolder: 'Ήχος Βαρύς' },
  { name: 'PLAGAL_FOURTH', key: 'plagal_fourth', number: 8, openings: ['NI'], anastasimatarionFolder: 'Ήχος πλ. Δ΄' },
];

/** Boundary parser: a stored or catalog key → the mode, or null when it names none. */
export function modeFromKey(key: string | null | undefined): Mode | null {
  return MODES.find((mode) => mode.key === key) ?? null;
}

/** A key the app produced itself: one that names no mode is a bug, so it throws. */
export function modeOf(key: string): Mode {
  const mode = modeFromKey(key);
  if (!mode) {
    throw new Error(`"${key}" is not a mode key`);
  }
  return mode;
}

/** The mode of the calendar's tone index: 0 = Α΄ … 7 = Πλ. Δ΄, i.e. `number − 1`. */
export function modeOfToneIndex(toneIndex: number): Mode {
  const mode = MODES.find((m) => m.number === toneIndex + 1);
  if (!mode) {
    throw new Error(`${toneIndex} is not a tone index (0 … 7)`);
  }
  return mode;
}
