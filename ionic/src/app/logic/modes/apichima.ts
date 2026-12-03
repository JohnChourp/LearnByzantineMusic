import type { ModeLadder } from '../music/mode-ladder';
import { parsePhthong } from '../music/phthong';

/**
 * The απήχημα teaching text — `Α(Πα)-νε(Βου)-…` — parsed into what to play, ported from the native
 * `modes/ApichimaSequence.kt` (ClickUp 1amndjntq97). A step whose φθόγγος is not on the ladder
 * refuses the whole sequence: better silent than a wrong pitch.
 */
export interface ApichimaStep {
  readonly syllable: string;
  readonly phthongLabel: string;
}

export const APICHIMA_SPEED_MS = { SHORT: 520, SLOW: 1_100 } as const;

/** Java's `\s` is ASCII whitespace only; JavaScript's would also take no-break and other Unicode spaces. */
const S = '[ \\t\\n\\x0B\\f\\r]';
const STEP = new RegExp(`^${S}*(.+?)${S}*\\(${S}*([^)]+?)${S}*\\)${S}*$`);

export function parseApichima(teachingText: string): ApichimaStep[] {
  return teachingText.split('-').flatMap((segment) => {
    const match = STEP.exec(segment);
    if (!match) {
      return [];
    }
    const syllable = match[1].trim();
    const phthongLabel = match[2].trim();
    return syllable.length === 0 || phthongLabel.length === 0 ? [] : [{ syllable, phthongLabel }];
  });
}

/** The Greek text's pitches with the shown language's syllables, when both have as many steps. */
export function playableApichima(greekText: string, shownText: string): ApichimaStep[] {
  const sung = parseApichima(greekText);
  const shown = parseApichima(shownText);
  if (shown.length !== sung.length) {
    return sung;
  }
  return sung.map((greek, index) => ({ ...greek, syllable: shown[index].syllable }));
}

export function apichimaFrequencies(steps: readonly ApichimaStep[], ladder: ModeLadder): number[] | null {
  if (steps.length === 0) {
    return null;
  }
  const result: number[] = [];
  for (const step of steps) {
    const phthong = parsePhthong(step.phthongLabel);
    const rung = phthong && ladder.stepFor(phthong);
    if (!rung) {
      return null;
    }
    result.push(rung.frequencyHz);
  }
  return result;
}

export function apichimaFrequenciesFromLists(
  steps: readonly ApichimaStep[],
  phthongsTopToBottom: readonly string[],
  frequenciesTopToBottom: readonly number[],
): number[] | null {
  if (steps.length === 0) {
    return null;
  }
  const result: number[] = [];
  for (const step of steps) {
    const index = phthongsTopToBottom.indexOf(step.phthongLabel);
    if (index < 0 || index >= frequenciesTopToBottom.length) {
      return null;
    }
    result.push(frequenciesTopToBottom[index]);
  }
  return result;
}
