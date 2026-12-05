import { MODES } from '../music/mode';
import { martyriaSignDrawable } from '../music/mode-resources';

import { TESTIMONY_ROW } from './testimonies';

/** The native `TestimoniesModelTest` (ClickUp 1amndjntq9b). */
describe('the testimonies row', () => {
  it('walks one octave of eight columns, from Νη to Νη΄ with two different signs', () => {
    expect(TESTIMONY_ROW).toHaveLength(8);
    expect(TESTIMONY_ROW[0].phthong).toBe('phthong_ni');
    expect(TESTIMONY_ROW[7].phthong).toBe('phthong_ni_high');
    expect(TESTIMONY_ROW[0].drawable).toBe('diatonic_intermediates_testimonial_ni');
    expect(TESTIMONY_ROW[7].drawable).toBe('diatonic_filamentous_testimonial_ni');
  });

  it('gives the opening Νη no mode, Πα two, and the Νη of the octave πλ. Δ΄', () => {
    expect(TESTIMONY_ROW[0].modes).toEqual([]);
    expect(TESTIMONY_ROW[1].modes.map((m) => m.name)).toEqual(['mode_first', 'mode_second']);
    expect(TESTIMONY_ROW.filter((c) => c.modes.length === 0)).toHaveLength(1);
    expect(TESTIMONY_ROW.filter((c) => c.modes.length === 2)).toHaveLength(1);
    expect(TESTIMONY_ROW[7].contentDescription).toBe('cd_testimonial_ni_high');
    expect(TESTIMONY_ROW[7].modes).toEqual([
      { name: 'mode_plagal_fourth', description: 'mode_theory_sign_plagal_fourth_desc' },
    ]);
  });

  it('shows every mode exactly once, each under the column that draws its sign', () => {
    const shown = TESTIMONY_ROW.flatMap((column) => column.modes.map((m) => m.description));
    expect(new Set(shown).size).toBe(8);
    expect(shown).toHaveLength(8);
    for (const mode of MODES) {
      const column = TESTIMONY_ROW.find((c) => c.modes.some((m) => m.name === `mode_${mode.key}`));
      expect(column?.drawable, mode.key).toBe(martyriaSignDrawable(mode));
    }
  });
});
