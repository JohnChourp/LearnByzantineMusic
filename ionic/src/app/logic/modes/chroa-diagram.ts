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
  /** «Άκου τη διαφορά»: the χρόα's φθόγγοι from the top down, first without it, then with it. */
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
  const demo: number[] = [];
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
  // The χρόα's span, top down: from its highest φθόγγος to its lowest, as the theory hears it fall to the centre.
  const centre = rows.find((row) => row.centre)!;
  // Each φθόγγος in the octave where the χρόα places it (Σπάθη's Νη΄, not the Νη below).
  const span = rows.filter((row) => row.centre || row.after - centre.after === chroa.places[row.name]);
  const top = Math.max(...span.map((row) => row.before));
  const bottom = Math.min(...span.map((row) => row.before));
  before.forEach((step, i) => {
    const moria = step.moriaFromNi - ni;
    if (inOctave(i) && moria >= bottom && moria <= top) demo.push(i);
  });
  return {
    rows: rows.map((row) => ({ ...row, inChroa: span.includes(row) })).reverse(),
    demoBefore: demo.map((i) => before[i].frequencyHz),
    demoAfter: demo.map((i) => after[i].frequencyHz),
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
