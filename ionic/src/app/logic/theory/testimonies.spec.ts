import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MODES } from '../music/mode';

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

  it('names under each column the modes that start there, by the 1881 Committee', () => {
    expect(TESTIMONY_ROW.map((column) => column.modes.map((m) => m.name.replace('mode_', '')))).toEqual([
      ['plagal_fourth'],
      ['first', 'fourth', 'plagal_first', 'plagal_second'],
      ['fourth'],
      ['third', 'varys'],
      ['second', 'fourth'],
      ['first'],
      ['varys'],
      [],
    ]);
    expect(TESTIMONY_ROW[7].contentDescription).toBe('cd_testimonial_ni_high');
  });

  it('says something of its own for each, in both languages', () => {
    const keys = TESTIMONY_ROW.flatMap((column) => column.modes.map((m) => m.description));
    expect(keys).toHaveLength(MODES.reduce((sum, mode) => sum + mode.openings.length, 0));
    for (const strings of [el, en] as Record<string, unknown>[]) {
      const texts = keys.map((key) => strings[key]);
      expect(texts.every((text) => typeof text === 'string')).toBe(true);
      expect(new Set(texts).size).toBe(keys.length);
    }
  });
});
