import { MODES } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { PHTHONG_NAMES } from '../music/phthong';

import { chroaDiagram, chroaMovesText } from './chroa-diagram';
import { CHROAI, type ChroaDefinition, applyChroa, chroaByName, chroaFits, chroaLadder } from './chroai';
import { MISFIT_SCALE } from './misfit-scale.testing';
import { DIATONIC, HARD_CHROMATIC, type ModeScaleDefinition, SOFT_CHROMATIC, modeLadder, scaleOf } from './scales';

/** ClickUp 1amndjnu38p, 03.4: the 1881 Committee's numbers (§ 122, pp. 62–63) and the rule for the other scales (02.2). */
describe('chroai: Ζυγός, Κλιτόν, Σπάθη', () => {
  const chroa = (name: string): ChroaDefinition => chroaByName(name)!;
  const intervalsOf = (scale: ModeScaleDefinition, name: string): readonly number[] =>
    applyChroa(scale, chroa(name))!.scale.intervals;
  /** Each label's pitch in the middle octave: the label without a mark. */
  const hz = (ladder: ModeLadder, label: string): number =>
    ladder.steps.find((s) => s.phthong.label === label)!.frequencyHz;

  it('has the three signs of the app font, and nothing for an unknown name', () => {
    expect(CHROAI.map((c) => c.sign.codePointAt(0))).toEqual([0x1d0c8, 0x1d0c9, 0x1d0ca]);
    expect(chroaByName('KLITON')?.centre).toBe('DI');
    expect(chroaByName('SPATHI')?.centre).toBe('KE');
    expect(chroaByName('')).toBeNull();
    expect(chroaByName(null)).toBeNull();
    expect(chroaByName('HISAR')).toBeNull();
  });

  it('puts the Committee’s numbers on the diatonic scale (Πα Βου Γα Δι Κε Ζω Νη Πα΄)', () => {
    expect(DIATONIC.intervals).toEqual([10, 8, 12, 12, 10, 8, 12]);
    // Νη 18 Πα 4 Βου 16 Γα 4 Δι: Πα–Βου 4, Βου–Γα 16, Γα–Δι 4, …, Νη–Πα΄ 18.
    expect(intervalsOf(DIATONIC, 'ZYGOS')).toEqual([4, 16, 4, 12, 10, 8, 18]);
    // Νη 12 Πα 14 Βου 12 Γα 4 Δι.
    expect(intervalsOf(DIATONIC, 'KLITON')).toEqual([14, 12, 4, 12, 10, 8, 12]);
    // Γα 20 Δι 4 Κε 4 Ζω 14 Νη΄.
    expect(intervalsOf(DIATONIC, 'SPATHI')).toEqual([10, 8, 20, 4, 4, 14, 12]);
  });

  it('names what moved and by how much', () => {
    expect(applyChroa(DIATONIC, chroa('ZYGOS'))!.moves).toEqual([
      { phthong: 'PA', moria: 6 },
      { phthong: 'GA', moria: 8 },
    ]);
    expect(applyChroa(DIATONIC, chroa('KLITON'))!.moves).toEqual([
      { phthong: 'VOU', moria: 4 },
      { phthong: 'GA', moria: 8 },
    ]);
    expect(applyChroa(DIATONIC, chroa('SPATHI'))!.moves).toEqual([
      { phthong: 'DI', moria: 8 },
      { phthong: 'ZO', moria: -6 },
    ]);
  });

  it('keeps every scale as it is without a χρόα', () => {
    for (const mode of MODES) {
      const scale = scaleOf(mode);
      const plain = applyChroa(scale, null)!;
      expect(plain.scale).toBe(scale);
      expect(chroaLadder(plain, 4).frequencies).toEqual(modeLadder(scale, 4).frequencies);
    }
  });

  it('in every mode, keeps the octave at 72, the centre and the φθόγγοι it does not move where they were', () => {
    for (const mode of MODES) {
      const scale = scaleOf(mode);
      for (const c of CHROAI) {
        const applied = applyChroa(scale, c);
        if (!applied) continue;
        expect(
          applied.scale.intervals.reduce((a, b) => a + b, 0),
          `${mode.key} ${c.name}`,
        ).toBe(72);
        expect(applied.scale.intervals.every((moria) => moria > 0)).toBe(true);
        for (const shift of [0, -6, 10]) {
          const before = modeLadder(scale, shift);
          const after = chroaLadder(applied, shift);
          const moved = new Set(applied.moves.map((m) => m.phthong));
          before.steps.forEach((step, i) => {
            const now = after.steps[i];
            expect(now.phthong.equals(step.phthong)).toBe(true);
            const delta = applied.moves.find((m) => m.phthong === step.phthong.name)?.moria ?? 0;
            expect(now.moriaFromNi - step.moriaFromNi, `${mode.key} ${c.name} ${step.phthong.label}`).toBe(delta);
            if (!moved.has(step.phthong.name)) {
              expect(now.frequencyHz).toBeCloseTo(step.frequencyHz, 9);
            }
          });
          expect(moved.has(c.centre)).toBe(false);
        }
      }
    }
  });

  it('on Β΄ (μαλακή χρωματική), Ζυγός keeps Δι and Νη, whose 42 μόρια are its own', () => {
    expect(SOFT_CHROMATIC.intervals).toEqual([8, 14, 8, 12, 8, 14, 8]);
    const applied = applyChroa(SOFT_CHROMATIC, chroa('ZYGOS'))!;
    expect(applied.niMoria).toBe(0);
    // Νη 18 Πα 4 Βου 16 Γα 4 Δι under it, as on every scale.
    expect(applied.scale.intervals.slice(0, 4)).toEqual([18, 4, 16, 4]);
  });

  it('on Πλ. Β΄ (σκληρή χρωματική), Ζυγός keeps Δι and moves Νη too, as decision 02.2 says', () => {
    expect(HARD_CHROMATIC.intervals).toEqual([6, 20, 4, 12, 6, 20, 4]);
    const applied = applyChroa(HARD_CHROMATIC, chroa('ZYGOS'))!;
    expect(applied.niMoria).toBe(-8);
    expect(applied.moves).toContainEqual({ phthong: 'NI', moria: -8 });
    const before = modeLadder(HARD_CHROMATIC, 0);
    const after = chroaLadder(applied, 0);
    expect(hz(after, 'Δι')).toBeCloseTo(hz(before, 'Δι'), 9);
    // Πα 4 Βου 16 Γα 4 Δι, and Νη 18 under Πα.
    expect(applied.scale.intervals.slice(0, 3)).toEqual([4, 16, 4]);
    expect(applied.scale.intervals[6]).toBe(18);
  });

  it('in every mode, Ζυγός and Κλιτόν take the whole Νη–Δι, 21 τμήματα (§ 122, p. 63)', () => {
    for (const [name, tmimata] of [
      ['ZYGOS', [9, 2, 8, 2]],
      ['KLITON', [6, 7, 6, 2]],
    ] as const) {
      for (const mode of MODES) {
        const { base, intervals } = applyChroa(scaleOf(mode), chroa(name))!.scale;
        const ni = (PHTHONG_NAMES.indexOf('NI') - PHTHONG_NAMES.indexOf(base) + 7) % 7;
        const fromNi = [0, 1, 2, 3].map((i) => intervals[(ni + i) % 7]);
        expect(fromNi, `${mode.key} ${name}`).toEqual(tmimata.map((t) => 2 * t));
      }
    }
  });

  it('in every mode, Σπάθη moves its two neighbours to 2 τμήματα and nothing else (§ 122, p. 63)', () => {
    for (const mode of MODES) {
      const { scale, moves } = applyChroa(scaleOf(mode), chroa('SPATHI'))!;
      const di = (PHTHONG_NAMES.indexOf('DI') - PHTHONG_NAMES.indexOf(scale.base) + 7) % 7;
      expect([scale.intervals[di], scale.intervals[(di + 1) % 7]], mode.key).toEqual([4, 4]);
      expect(
        moves.map((move) => move.phthong),
        mode.key,
      ).toEqual(['DI', 'ZO']);
    }
  });

  it('fits every χρόα on every ήχος, and refuses one whose φθόγγος would cross another', () => {
    for (const mode of MODES) {
      for (const c of CHROAI) {
        expect(chroaFits(scaleOf(mode), c), `${mode.key} ${c.name}`).toBe(true);
      }
    }
    expect(applyChroa(MISFIT_SCALE, chroa('SPATHI'))).toBeNull();
    expect(chroaFits(MISFIT_SCALE, chroa('KLITON'))).toBe(true);
  });

  it('sounds Γα with Κλιτόν 8 μόρια higher, about 133 cents', () => {
    const before = modeLadder(DIATONIC, 0);
    const after = chroaLadder(applyChroa(DIATONIC, chroa('KLITON'))!, 0);
    const cents = 1200 * Math.log2(hz(after, 'Γα') / hz(before, 'Γα'));
    expect(cents).toBeCloseTo((8 * 1200) / 72, 6);
    expect(Math.round(cents)).toBe(133);
  });
});

describe('chroa-diagram: what the «Χρόα» card says and draws', () => {
  it('says the moves of each χρόα on the diatonic scale', () => {
    expect(chroaMovesText(DIATONIC, chroaByName('KLITON')!)).toBe('Βου +4, Γα +8');
    expect(chroaMovesText(DIATONIC, chroaByName('ZYGOS')!)).toBe('Πα +6, Γα +8');
    expect(chroaMovesText(DIATONIC, chroaByName('SPATHI')!)).toBe('Δι +8, Ζω −6');
    expect(chroaMovesText(HARD_CHROMATIC, chroaByName('SPATHI')!)).toBe('Δι +8, Ζω −2');
    expect(chroaMovesText(HARD_CHROMATIC, chroaByName('KLITON')!)).toBe('Βου +8, Νη −8');
    expect(chroaMovesText(MISFIT_SCALE, chroaByName('SPATHI')!)).toBeNull();
  });

  it('draws Νη–Νη΄ without and with the χρόα, and plays its span from the top down', () => {
    const diagram = chroaDiagram(DIATONIC, chroaByName('KLITON')!)!;
    expect(diagram.rows.map((row) => row.label)).toEqual(['Νη', 'Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω', 'Νη΄']);
    expect(diagram.rows.map((row) => row.before)).toEqual([0, 12, 22, 30, 42, 54, 64, 72]);
    expect(diagram.rows.map((row) => row.after)).toEqual([0, 12, 26, 38, 42, 54, 64, 72]);
    expect(diagram.rows.filter((row) => row.centre).map((row) => row.label)).toEqual(['Δι']);
    expect(diagram.rows.filter((row) => row.inChroa).map((row) => row.label)).toEqual(['Νη', 'Πα', 'Βου', 'Γα', 'Δι']);
    // Δι Γα Βου Πα Νη, its whole pentachord.
    expect(diagram.demoBefore.length).toBe(5);
    expect(diagram.demoBefore[0]).toBeCloseTo(diagram.demoAfter[0], 9);
    expect(diagram.demoAfter[1]).toBeGreaterThan(diagram.demoBefore[1]);
    const spathi = chroaDiagram(DIATONIC, chroaByName('SPATHI')!)!;
    expect(spathi.rows.filter((row) => row.inChroa).map((row) => row.label)).toEqual(['Δι', 'Κε', 'Ζω']);
    // Νη΄ Ζω Κε Δι Γα: the two at the ends stay.
    expect(spathi.demoBefore.length).toBe(5);
    expect(spathi.demoAfter[0]).toBeCloseTo(spathi.demoBefore[0], 9);
    expect(spathi.demoAfter[4]).toBeCloseTo(spathi.demoBefore[4], 9);
    expect(chroaDiagram(MISFIT_SCALE, chroaByName('SPATHI')!)).toBeNull();
    // Πλ. Β΄ sounds its Νη 8 μόρια over the tuning's, but its diagram still starts at 0.
    const hard = chroaDiagram(HARD_CHROMATIC, chroaByName('KLITON')!, 5)!;
    expect(hard.rows.map((row) => row.before)).toEqual([0, 4, 10, 30, 34, 46, 52, 72]);
  });
});
