import type { ChroaName } from '../../modes/chroai';
import { MODES, type Mode } from '../../music/mode';
import type { PhthongName } from '../../music/phthong';

import type { ExercisePicker } from './exercise-templates';
import type { SungNote } from './phthong-segmenter';
import type { PitchTrack } from './pitch-track';
import { MelodyComparison } from './sequence-aligner';

export type AnalysisStatus = 'DECODING' | 'ANALYZING' | 'READY' | 'NO_PITCH' | 'FAILED';

/**
 * «Ανάλυση φθόγγων» as the screen shows it, ported from the native `RecordingAnalysisUiState` (ClickUp 1amndjntq9a,
 * PR 4b). The melody and its comparison change together, whichever changes first ([withExpected], [withNotes]):
 * the card never shows a result for a melody it no longer has.
 */
export interface AnalysisState {
  readonly recordingName: string;
  readonly status: AnalysisStatus;
  /** 0..1 while analysing. */
  readonly progress: number;
  readonly mode: Mode;
  readonly startPhthong: PhthongName;
  /** The χρόα the melody was chanted with, or null for none (ClickUp 1amndjnu39m). */
  readonly chroa: ChroaName | null;
  readonly track: PitchTrack | null;
  readonly niHz: number | null;
  readonly notes: readonly SungNote[];
  readonly expected: readonly PhthongName[];
  readonly comparison: MelodyComparison | null;
  /** «Από τις ασκήσεις μου» while it is open, else null. */
  readonly exercisePicker: ExercisePicker | null;
}

export const INITIAL_ANALYSIS_STATE: AnalysisState = {
  recordingName: '',
  status: 'DECODING',
  progress: 0,
  mode: MODES[0],
  startPhthong: 'PA',
  chroa: null,
  track: null,
  niHz: null,
  notes: [],
  expected: [],
  comparison: null,
  exercisePicker: null,
};

/** [state] with [expected] as the melody, compared with the notes it has now. */
export function withExpected(state: AnalysisState, expected: readonly PhthongName[]): AnalysisState {
  return { ...state, expected, comparison: MelodyComparison.of(expected, state.notes) };
}

/** [state] with the notes a recompute found, compared with the melody as it is now. */
export function withNotes(state: AnalysisState, niHz: number | null, notes: readonly SungNote[]): AnalysisState {
  return {
    ...state,
    niHz,
    notes,
    comparison: MelodyComparison.of(state.expected, notes),
    status: notes.length === 0 ? 'NO_PITCH' : 'READY',
  };
}
