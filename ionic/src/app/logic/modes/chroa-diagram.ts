import { PHTHONG_DISPLAY, type PhthongName } from '../music/phthong';

import { type ChroaDefinition, type ChroaScale, applyChroa, chroaLadder, signedMoria } from './chroai';
import { type PhthoraPlacement, applyPhthora, phthoraByName, takenAs } from './phthorai';
import { type ModeScaleDefinition, modeLadder } from './scales';

/**
 * What the «Χρόα» card says and draws (ClickUp 1amndjnu38p, 04 and 07): the line under the chips, the diagram of the
 * theory sheet (the scale without and with the χρόα, one octave Νη–Νη΄, drawn live from [CHROAI] rather than an
 * image) and the φθόγγοι «Άκου τη διαφορά» plays. The «Φθορά» card says and draws the same of a φθορά (1amndjnwyan).
 */
export interface ChroaDiagramRow {
  readonly name: PhthongName;
  readonly label: string;
  /** Its name with the change on: under a φθορά, the φθόγγος it is taken as. */
  readonly labelAfter: string;
  /** μόρια above the octave's Νη of the plain scale, without the χρόα and with it. */
  readonly before: number;
  readonly after: number;
  readonly centre: boolean;
  /** The centre or a φθόγγος the χρόα places in this octave, moved or not; every φθόγγος under a φθορά. */
  readonly inChroa: boolean;
}

export interface ChroaDiagram {
  /** Νη up to Νη΄, low → high. */
  readonly rows: readonly ChroaDiagramRow[];
  /** «Άκου τη διαφορά»: the φθόγγοι it plays, first without the χρόα or the φθορά, then with it. */
  readonly demoBefore: readonly number[];
  readonly demoAfter: readonly number[];
}

/** [chroa] on [plain], or null when it does not fit there; [baseShiftMoria] sets the demo's pitch. */
export function chroaDiagram(
  plain: ModeScaleDefinition,
  chroa: ChroaDefinition,
  baseShiftMoria = 0,
): ChroaDiagram | null {
  const applied = applyChroa(plain, chroa);
  if (!applied) return null;
  const before = modeLadder(plain, baseShiftMoria).steps;
  const after = chroaLadder(applied, baseShiftMoria).steps;
  const rows = octaveRows(plain, applied, chroa.centre);
  const centre = rows.find((row) => row.centre)!;
  // Each φθόγγος in the octave where the χρόα places it (Ζυγός' Νη, not the Νη΄ above).
  const placed = (row: { name: PhthongName; after: number }): boolean =>
    row.after - centre.after === chroa.places[row.name];
  // The ladder runs from the top down, and so does the demo.
  const middle = before.findIndex((step) => step.phthong.octave === 0 && step.phthong.name === chroa.centre);
  const reach = (name: PhthongName, step: 1 | -1): number => {
    let i = middle;
    while (before[i].phthong.name !== name) i += step;
    return i;
  };
  const [top, bottom] = [reach(chroa.demo.above, -1), reach(chroa.demo.below, 1)];
  const hz = (steps: typeof before): number[] => steps.slice(top, bottom + 1).map((step) => step.frequencyHz);
  return {
    rows: rows.map((row) => ({ ...row, inChroa: row.centre || placed(row) })).reverse(),
    demoBefore: hz(before),
    demoAfter: hz(after),
  };
}

/** One octave of [plain], Νη΄ down to Νη, beside the same with the change of [applied]. */
function octaveRows(
  plain: ModeScaleDefinition,
  applied: ChroaScale,
  centre: PhthongName,
): Omit<ChroaDiagramRow, 'inChroa'>[] {
  const after = chroaLadder(applied, 0).steps;
  return modeLadder(plain, 0).steps.flatMap(({ phthong, moriaFromNi }, i) =>
    phthong.octave === 0 || (phthong.octave === 1 && phthong.name === 'NI')
      ? {
          name: phthong.name,
          label: phthong.label,
          labelAfter: phthong.label,
          before: moriaFromNi - plain.niOffset,
          after: after[i].moriaFromNi - plain.niOffset,
          centre: phthong.name === centre,
        }
      : [],
  );
}

/**
 * [placement] on [plain]. «Άκου τη διαφορά» goes through a whole octave from the φθόγγος under the sign, so that every
 * φθόγγος that moved is heard: up from the base of a tetrachord or a pentachord, down from the top of one.
 */
export function phthoraDiagram(
  plain: ModeScaleDefinition,
  placement: PhthoraPlacement,
  baseShiftMoria = 0,
): ChroaDiagram {
  const applied = applyPhthora(plain, placement);
  const before = modeLadder(plain, baseShiftMoria).steps;
  const after = chroaLadder(applied, baseShiftMoria).steps;
  // The ladder runs from the top down: the φθόγγος in its middle octave, or the next one that has an octave under it.
  const under = before.findIndex(({ phthong }) => phthong.name === placement.on && phthong.octave === 0);
  const down = phthoraByName(placement.phthora)!.top === true;
  const top = down && under + 7 < before.length ? under : under - 7;
  const hz = (steps: typeof before): number[] => {
    const octave = steps.slice(top, top + 8).map((step) => step.frequencyHz);
    return down ? octave : octave.reverse();
  };
  return {
    rows: octaveRows(plain, applied, placement.on)
      .map((row) => ({
        ...row,
        labelAfter: PHTHONG_DISPLAY[takenAs(placement, row.name)].displayName,
        inChroa: true,
      }))
      .reverse(),
    demoBefore: hz(before),
    demoAfter: hz(after),
  };
}

/** «Κλιτόν στον Δι: Βου +4, Γα +8»: the χρόα's moves on [plain], as «Βου +4, Γα +8»; null when it does not fit. */
export function chroaMovesText(plain: ModeScaleDefinition, chroa: ChroaDefinition): string | null {
  const applied = applyChroa(plain, chroa);
  return applied && movesText(applied);
}

/** «Κε −2, Ζω −4»: what [placement] moves on [plain]; empty when it moves nothing. */
export function phthoraMovesText(plain: ModeScaleDefinition, placement: PhthoraPlacement): string {
  return movesText(applyPhthora(plain, placement));
}

function movesText({ moves }: ChroaScale): string {
  return moves.map((move) => `${PHTHONG_DISPLAY[move.phthong].displayName} ${signedMoria(move.moria)}`).join(', ');
}
