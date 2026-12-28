import type { Mode, ModeName } from '../music/mode';
import type { LadderStep, ModeLadder } from '../music/mode-ladder';
import { PHTHONG_NAMES, Phthong, type PhthongName } from '../music/phthong';

import { type ChroaName, type ChroaScale, applyChroa, chroaByName, chroaLadder } from './chroai';
import { type PhthoraPlacement, applyPhthora } from './phthorai';
import { modeLadder } from './scales';
import { modeScale, secondScaleOf } from './second-scales';

/**
 * The ison of each ήχος, ported from the native `modes/IsonDrone` (ClickUp 1amndjntq97): the base it is
 * held on, the dominants offered next to it, the other φθόγγοι, and the rung it sounds at on a ladder.
 */
export interface IsonChoices {
  readonly base: Phthong;
  readonly dominants: readonly Phthong[];
  readonly others: readonly Phthong[];
}

export function allIsonChoices(choices: IsonChoices): Phthong[] {
  return [choices.base, ...choices.dominants, ...choices.others];
}

const p = (name: PhthongName, octave = 0): Phthong => new Phthong(name, octave);

/**
 * Where each mode's απήχημα ends, except in Βαρύς: Γα, the base the 1881 Committee gives its enharmonic scale (§ 103,
 * pp. 58–59), while its απήχημα still ends on Ζω (owner's decision, 2026-12-23, ClickUp `1amndjnwybn`).
 */
const BASES: Readonly<Record<ModeName, Phthong>> = {
  FIRST: p('PA'),
  SECOND: p('DI'),
  THIRD: p('GA'),
  FOURTH: p('DI'),
  PLAGAL_FIRST: p('KE'),
  PLAGAL_SECOND: p('PA'),
  VARYS: p('GA'),
  PLAGAL_FOURTH: p('NI'),
};

/**
 * The δεσπόζοντες of the 1881 Committee at the octaves of the native `IsonDrone.dominants`, which says what is left out:
 * the heirmologic ones, then the sticheraric ones, the rare ones last.
 */
const DOMINANTS: Readonly<Record<ModeName, readonly Phthong[]>> = {
  FIRST: [p('PA'), p('DI'), p('GA')],
  SECOND: [p('PA'), p('DI'), p('VOU'), p('NI'), p('ZO')],
  THIRD: [p('GA'), p('KE')],
  FOURTH: [p('VOU'), p('DI'), p('PA')],
  PLAGAL_FIRST: [p('KE'), p('NI', 1), p('PA'), p('DI')],
  PLAGAL_SECOND: [p('VOU'), p('DI'), p('PA'), p('KE')],
  VARYS: [p('GA'), p('DI'), p('ZO')],
  PLAGAL_FOURTH: [p('NI'), p('VOU'), p('DI')],
};

/** The φθόγγος the ison is held on by default; with [second], the one of the mode's second scale. */
export function isonBase(mode: Mode, second = false): Phthong {
  return (second ? secondScaleOf(mode)?.base : undefined) ?? BASES[mode.name];
}

/** The mode's dominants, in the order the chips show them; with [second], the ones of its second scale. */
export function isonDominants(mode: Mode, second = false): readonly Phthong[] {
  return (second ? secondScaleOf(mode)?.dominants : undefined) ?? DOMINANTS[mode.name];
}

/**
 * The dominants without the ones the Committee calls rare («σπανίως»), Β΄'s «κάτω Νη» and «υψηλός Ζω» (§ 67, p. 52): for
 * a text that names them. The ison's menu offers the rare ones too.
 */
export function usualDominants(mode: Mode): readonly Phthong[] {
  const dominants = isonDominants(mode);
  return mode.name === 'SECOND' ? dominants.filter(({ name }) => name !== 'NI' && name !== 'ZO') : dominants;
}

/**
 * The chips of the ison picker on [ladder]: the base, its dominants that are on the ladder, then each
 * other φθόγγος at its rung nearest the base (the lower one on a tie), lowest first. Null when the base
 * itself is not on the ladder. With a χρόα, [ladder] is still the mode's own: the χρόα moves their pitches, never which
 * φθόγγοι are offered, so the one held cannot drop off the list (ClickUp 1amndjnu38p); so with a φθορά. With [second], [ladder] is the one
 * of the mode's second scale.
 */
export function isonChoices(mode: Mode, ladder: ModeLadder, second = false): IsonChoices | null {
  const base = isonBase(mode, second);
  const baseStep = ladder.stepFor(base);
  if (!baseStep) {
    return null;
  }
  const distance = (step: LadderStep): number => Math.abs(step.moriaFromNi - baseStep.moriaFromNi);
  const nearestRung = (name: PhthongName): LadderStep | null =>
    ladder.steps
      .filter((step) => step.phthong.name === name)
      .reduce<LadderStep | null>((best, step) => {
        if (best === null) {
          return step;
        }
        const order = distance(step) - distance(best) || step.moriaFromNi - best.moriaFromNi;
        return order < 0 ? step : best;
      }, null);
  const dominants = isonDominants(mode, second)
    .filter((phthong) => !phthong.equals(base))
    .flatMap((phthong) => {
      const step = ladder.stepFor(phthong);
      return step ? [step.phthong] : [];
    });
  const taken = new Set<PhthongName>([...dominants.map((phthong) => phthong.name), base.name]);
  const others = PHTHONG_NAMES.filter((name) => !taken.has(name))
    .flatMap((name) => {
      const step = nearestRung(name);
      return step ? [step] : [];
    })
    .sort((a, b) => a.moriaFromNi - b.moriaFromNi)
    .map((step) => step.phthong);
  return { base, dominants, others };
}

/**
 * What the ison should hold: a mode, its shift, the chosen φθόγγος (null: the base), and the χρόα or the φθορά on its
 * ladder, never both, and whether that is the one of the mode's second scale, which only the 8 Ήχοι page sets (ClickUp
 * 1amndjnu38p, 1amndjnwyan, 1amndjnwyb3).
 */
export interface IsonRequest {
  readonly mode: Mode;
  readonly baseShiftMoria: number;
  readonly choice?: Phthong | null;
  readonly chroa?: ChroaName | null;
  readonly phthora?: PhthoraPlacement | null;
  readonly second?: boolean;
}

/** The ladder [request] sounds on: its mode's, on the scale it asks for, with its φθορά, or its χρόα if one that fits. */
export function isonLadder(request: IsonRequest): ModeLadder {
  const scale = modeScale(request.mode, request.second);
  const chroa = (): ChroaScale | null => (request.chroa ? applyChroa(scale, chroaByName(request.chroa)) : null);
  const applied = request.phthora ? applyPhthora(scale, request.phthora) : chroa();
  return applied ? chroaLadder(applied, request.baseShiftMoria) : modeLadder(scale, request.baseShiftMoria);
}

/** «Ίσον σε…»'s choices for [request]: on its scale without the χρόα or the φθορά, as [isonChoices] wants them. */
export function requestChoices(request: IsonRequest): IsonChoices | null {
  const ladder = modeLadder(modeScale(request.mode, request.second), request.baseShiftMoria);
  return isonChoices(request.mode, ladder, request.second);
}

/** The rung the ison sounds at on its ladder, or null when the choice is not on it. */
export function heldIson(request: IsonRequest): LadderStep | null {
  return isonLadder(request).stepFor(request.choice ?? isonBase(request.mode, request.second));
}

/** Index of [basePhthong] in the diagram's labels, top to bottom; -1 when absent. */
export function isonBaseLabelIndex(phthongsTopToBottom: readonly string[], basePhthong: string): number {
  return phthongsTopToBottom.indexOf(basePhthong);
}

/** The diagram's frequency for [basePhthong], or null when it has none. */
export function isonFrequencyHz(
  phthongsTopToBottom: readonly string[],
  frequenciesTopToBottom: readonly number[],
  basePhthong: string,
): number | null {
  const index = isonBaseLabelIndex(phthongsTopToBottom, basePhthong);
  return index >= 0 && index < frequenciesTopToBottom.length ? frequenciesTopToBottom[index] : null;
}
