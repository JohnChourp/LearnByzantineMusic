import { MODES } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, type PhthongName } from '../music/phthong';

import { type ChroaScale, chroaLadder } from './chroai';
import {
  PHTHORAI,
  PHTHORA_SIGNS,
  type PhthoraName,
  type PhthoraPlacement,
  applyPhthora,
  decodePhthora,
  encodePhthora,
  phthoraByName,
  phthoraSign,
  samePhthora,
  takenAs,
} from './phthorai';
import {
  DIATONIC,
  ENHARMONIC,
  ENHARMONIC_VARYS,
  HARD_CHROMATIC,
  type ModeScaleDefinition,
  SOFT_CHROMATIC,
  modeLadder,
  scaleOf,
} from './scales';
import { SYSTEMS_ROWS } from './systems';

/** ClickUp 1amndjnwyan, 05.4: the φθορές of the 1881 Committee, in its own τμήματα (1 τμήμα is 2 μόρια). */
describe('phthorai', () => {
  const at = (phthora: PhthoraName, on: PhthongName): PhthoraPlacement => ({ phthora, on });
  const on = (scale: ModeScaleDefinition, phthora: PhthoraName, phthong: PhthongName): ChroaScale =>
    applyPhthora(scale, at(phthora, phthong));
  const moves = ({ moves: moved }: ChroaScale): string =>
    moved.map(({ phthong, moria }) => `${PHTHONG_DISPLAY[phthong].displayName} ${moria}`).join(', ');
  /** The τμήματα from [phthong] up, or down with -1, as many as the book gives. */
  const tmimata = ({ scale }: ChroaScale, phthong: PhthongName, way: 1 | -1, count: number): number[] => {
    const base = PHTHONG_NAMES.indexOf(scale.base);
    const from = PHTHONG_NAMES.indexOf(phthong) - base + (way === 1 ? 7 : 6);
    return Array.from({ length: count }, (_, i) => scale.intervals[(from + way * i + 7) % 7] / 2);
  };
  const hz = (ladder: ModeLadder, label: string): number =>
    ladder.steps.find((step) => step.phthong.label === label)!.frequencyHz;

  it('are the twelve that the book explains, each with its own sign; Γ΄’s own is not among them', () => {
    expect(PHTHORAI.map(({ name }) => name).sort()).toEqual(
      Object.keys(PHTHORA_SIGNS)
        .filter((name) => name !== 'THIRD')
        .sort(),
    );
    expect(new Set(PHTHORAI.map(({ name }) => phthoraSign(name))).size).toBe(12);
    expect(phthoraByName('THIRD')).toBeNull();
    expect(phthoraByName('')).toBeNull();
    expect(phthoraByName(undefined)).toBeNull();
  });

  it('Α΄: Πα is the base of a diatonic pentachord and Κε its top (§ 63, p. 51)', () => {
    for (const phthong of PHTHONG_NAMES) {
      expect(tmimata(on(SOFT_CHROMATIC, 'DIATONIC_PA', phthong), phthong, 1, 4), phthong).toEqual([5, 4, 6, 6]);
      expect(tmimata(on(SOFT_CHROMATIC, 'DIATONIC_KE', phthong), phthong, -1, 4), phthong).toEqual([6, 6, 4, 5]);
    }
  });

  it('Β΄: Δι is the base of its chromatic tetrachord and Νη its top (§ 71, pp. 52–53; § 65, p. 52)', () => {
    for (const phthong of PHTHONG_NAMES) {
      expect(tmimata(on(DIATONIC, 'SECOND_DI', phthong), phthong, 1, 3), phthong).toEqual([4, 7, 4]);
      expect(tmimata(on(DIATONIC, 'SECOND_NI', phthong), phthong, -1, 3), phthong).toEqual([4, 7, 4]);
    }
  });

  it('Πλ. Β΄: Πα is the base of its chromatic tetrachord and Δι its top (§ 102, p. 58; § 96, p. 57)', () => {
    for (const phthong of PHTHONG_NAMES) {
      expect(tmimata(on(DIATONIC, 'PLAGAL_SECOND_PA', phthong), phthong, 1, 3), phthong).toEqual([3, 10, 2]);
      expect(tmimata(on(DIATONIC, 'PLAGAL_SECOND_DI', phthong), phthong, -1, 3), phthong).toEqual([2, 10, 3]);
    }
  });

  it('the enharmonic is the base of a tetrachord going up and the top of one going down (§ 79, pp. 53–54)', () => {
    for (const phthong of PHTHONG_NAMES) {
      const placed = on(DIATONIC, 'ENHARMONIC', phthong);
      expect(tmimata(placed, phthong, 1, 3), phthong).toEqual([6, 6, 3]);
      expect(tmimata(placed, phthong, -1, 3), phthong).toEqual([3, 6, 6]);
    }
    // The book names it Γα or Ζω: Γα of § 73 (p. 53) and Ζω of § 48 (p. 47) have the same seven intervals over them.
    const up = (scale: ModeScaleDefinition, from: PhthongName): readonly number[] => {
      const start = PHTHONG_NAMES.indexOf(from) - PHTHONG_NAMES.indexOf(scale.base);
      return PHTHONG_NAMES.map((_, i) => scale.intervals[(start + i) % 7]);
    };
    expect(up(ENHARMONIC, 'GA')).toEqual(up(ENHARMONIC_VARYS, 'ZO'));
  });

  it('each φθορά on its own φθόγγος of its own ήχος’s scale moves nothing', () => {
    for (const { name, becomes, scale } of PHTHORAI) {
      const placed = on(scale, name, becomes);
      expect(placed.moves, name).toEqual([]);
      expect(placed.scale.intervals, name).toEqual(scale.intervals);
      expect(placed.niMoria, name).toBe(0);
    }
  });

  it('Νη on Γα, as in «Υγράν διοδεύσας»: Πλ. Δ΄ from Γα with the intervals of Νη (§ 111, p. 60)', () => {
    const placed = on(DIATONIC, 'DIATONIC_NI', 'GA');
    expect(moves(placed)).toBe('Κε -2, Ζω -4');
    expect(tmimata(placed, 'GA', 1, 7)).toEqual([6, 5, 4, 6, 6, 5, 4]);
    // § 115, p. 61: «ἐπὶ τὸ ὀξὺ μὲν μέχρι τοῦ Πα ὡς Κε».
    expect(takenAs(at('DIATONIC_NI', 'GA'), 'PA')).toBe('KE');
    expect(takenAs(at('DIATONIC_NI', 'GA'), 'GA')).toBe('NI');
  });

  it('Πα on Κε: the heirmologic Πλ. Α΄, up to Βου «ὡς Κε» and down to Γα «ὡς Ζω» (§ 91–92, p. 56)', () => {
    const placement = at('DIATONIC_PA', 'KE');
    const placed = applyPhthora(DIATONIC, placement);
    expect(moves(placed)).toBe('Βου 2, Γα 4');
    expect([takenAs(placement, 'VOU'), takenAs(placement, 'GA')]).toEqual(['KE', 'ZO']);
    // Up to Βου΄ the τροχός of the page «Πεντάχορδο ή τροχός» has the same places (note of § 49, p. 48).
    const ladder = chroaLadder(placed, 0);
    for (const { phthong, trochos } of SYSTEMS_ROWS.filter((row) =>
      ['Κε', 'Ζω', 'Νη΄', 'Πα΄', 'Βου΄'].includes(row.phthong.label),
    )) {
      expect(ladder.stepFor(phthong)!.moriaFromNi, phthong.label).toBe(trochos);
    }
  });

  it('moves the diatonic scale as the owner saw it (2026-12-28)', () => {
    expect(moves(on(DIATONIC, 'SECOND_DI', 'DI'))).toBe('Πα -4, Κε -4');
    expect(moves(on(DIATONIC, 'PLAGAL_SECOND_PA', 'PA'))).toBe('Βου -4, Γα 8, Ζω -4, Νη 8');
    expect(moves(on(DIATONIC, 'ENHARMONIC', 'GA'))).toBe('Βου 2, Ζω -4');
  });

  it('ends with the φθορά of the original melody (§ 120, p. 62)', () => {
    const chromatic = on(DIATONIC, 'PLAGAL_SECOND_PA', 'PA').scale;
    expect(chromatic.genus).toBe('HARD_CHROMATIC');
    const back = on(chromatic, 'DIATONIC_PA', 'PA').scale;
    expect(back.genus).toBe('DIATONIC');
    expect(back.intervals).toEqual(DIATONIC.intervals);
  });

  it('on every ήχος and φθόγγος, keeps the octave, the pitch under the sign, and says every move', () => {
    for (const mode of MODES) {
      const scale = scaleOf(mode);
      for (const { name, scale: own } of PHTHORAI) {
        for (const phthong of PHTHONG_NAMES) {
          const placed = on(scale, name, phthong);
          const said = `${mode.key} ${name} ${phthong}`;
          expect(placed.scale.genus, said).toBe(own.genus);
          expect(
            placed.scale.intervals.reduce((a, b) => a + b, 0),
            said,
          ).toBe(72);
          expect(Math.min(...placed.scale.intervals), said).toBeGreaterThan(0);
          expect(placed.moves.map((move) => move.phthong)).not.toContain(phthong);
          for (const shift of [0, -6, 10]) {
            const before = modeLadder(scale, shift);
            const after = chroaLadder(placed, shift);
            before.steps.forEach((step, i) => {
              const moved = placed.moves.find((move) => move.phthong === step.phthong.name)?.moria ?? 0;
              expect(after.steps[i].phthong.equals(step.phthong)).toBe(true);
              expect(after.steps[i].moriaFromNi - step.moriaFromNi, `${said} ${step.phthong.label}`).toBe(moved);
            });
          }
        }
      }
    }
    // Heard: Ζω of «Υγράν διοδεύσας», 4 μόρια lower, about 67 cents.
    const lower = hz(chroaLadder(on(DIATONIC, 'DIATONIC_NI', 'GA'), 0), 'Ζω') / hz(modeLadder(DIATONIC, 0), 'Ζω');
    expect(1200 * Math.log2(lower)).toBeCloseTo(-66.67, 1);
  });

  it('is stored with its φθόγγος, and anything else reads as none', () => {
    for (const { name } of PHTHORAI) {
      for (const phthong of PHTHONG_NAMES) {
        expect(decodePhthora(encodePhthora(at(name, phthong)))).toEqual(at(name, phthong));
      }
    }
    expect(encodePhthora(null)).toBe('');
    for (const broken of [
      '',
      null,
      undefined,
      'DIATONIC_NI',
      'DIATONIC_NI:',
      'DIATONIC_NI:SOL',
      'THIRD:GA',
      'A:GA:B',
      'DIATONIC_NI:GA:x',
    ]) {
      expect(decodePhthora(broken), String(broken)).toBeNull();
    }
    expect(samePhthora(null, undefined)).toBe(true);
    expect(samePhthora(at('DIATONIC_NI', 'GA'), at('DIATONIC_NI', 'GA'))).toBe(true);
    expect(samePhthora(at('DIATONIC_NI', 'GA'), at('DIATONIC_NI', 'DI'))).toBe(false);
    expect(samePhthora(at('DIATONIC_NI', 'GA'), null)).toBe(false);
  });
});
