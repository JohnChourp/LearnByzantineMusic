import type { LadderStep, ModeLadder } from '../music/mode-ladder';
import type { Phthong } from '../music/phthong';

import { type IsonChoices, allIsonChoices } from './ison-drone';

/**
 * «Ίσον σε…»'s choices as the background ison walks them (ClickUp 1amndjntq9b, PR 6b), the native
 * `BackgroundIson.move`: every choice on the ladder, ordered by pitch, so φθόγγος −/+ in the notification step one
 * rung of them down or up. The page sends this list, and reads the index the service hands back against it.
 */
export function isonChoicesByPitch(choices: IsonChoices, ladder: ModeLadder): LadderStep[] {
  return allIsonChoices(choices)
    .map((phthong) => ladder.stepFor(phthong))
    .filter((step): step is LadderStep => step !== undefined && step !== null)
    .sort((a, b) => a.moriaFromNi - b.moriaFromNi);
}

/** The index of [phthong] in [byPitch], or -1. */
export function indexOfChoice(byPitch: readonly LadderStep[], phthong: Phthong): number {
  return byPitch.findIndex((step) => step.phthong.equals(phthong));
}

/**
 * The page's «Ίσον σε…» choice for [index] in [byPitch]: null for the base, as the page asks for it ("no choice"),
 * and undefined for an index off the list.
 */
export function choiceAt(byPitch: readonly LadderStep[], base: Phthong, index: number): Phthong | null | undefined {
  const step = byPitch[index];
  if (!step) return undefined;
  return step.phthong.equals(base) ? null : step.phthong;
}
