import { PHTHONG_DISPLAY, type PhthongName } from '../music/phthong';

import { type ChroaDefinition, applyChroa, chroaLadder, signedMoria } from './chroai';
import { type ModeScaleDefinition, modeLadder } from './scales';

/**
 * What the «Χρόα» card says and draws (ClickUp 1amndjnu38p, 04 and 07): the line under the chips, the diagram of the
 * theory sheet (the scale without and with the χρόα, one octave Νη–Νη΄, drawn live from [CHROAI] rather than an
 * image) and the φθόγγοι «Άκου τη διαφορά» plays.
 */
export interface ChroaDiagramRow {
  readonly name: PhthongName;
  readonly label: string;
  /** μόρια above the octave's Νη of the plain scale, without the χρόα and with it. */
  readonly before: number;
  readonly after: number;
  readonly centre: boolean;
  /** The centre or a φθόγγος the χρόα places in this octave, moved or not. */
  readonly inChroa: boolean;
}

export interface ChroaDiagram {
  /** Νη up to Νη΄, low → high. */
  readonly rows: readonly ChroaDiagramRow[];
  /** «Άκου τη διαφορά»: the φθόγγοι of the χρόα's demo from the top down, first without it, then with it. */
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
  const inOctave = (i: number): boolean => {
    const phthong = before[i].phthong;
    return phthong.octave === 0 || (phthong.octave === 1 && phthong.name === 'NI');
  };
  const ni = plain.niOffset + baseShiftMoria;
  const rows: Omit<ChroaDiagramRow, 'inChroa'>[] = [];
  before.forEach((step, i) => {
    if (!inOctave(i)) return;
    rows.push({
      name: step.phthong.name,
      label: step.phthong.label,
      before: step.moriaFromNi - ni,
      after: after[i].moriaFromNi - ni,
      centre: step.phthong.name === chroa.centre,
    });
  });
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

/** «Κλιτόν στον Δι: Βου +4, Γα +8»: the χρόα's moves on [plain], as «Βου +4, Γα +8»; null when it does not fit. */
export function chroaMovesText(plain: ModeScaleDefinition, chroa: ChroaDefinition): string | null {
  const applied = applyChroa(plain, chroa);
  if (!applied) return null;
  return applied.moves
    .map((move) => `${PHTHONG_DISPLAY[move.phthong].displayName} ${signedMoria(move.moria)}`)
    .join(', ');
}
