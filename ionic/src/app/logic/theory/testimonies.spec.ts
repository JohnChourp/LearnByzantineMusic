import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import drawables from '../../theme/drawables.json';
import { MODES } from '../music/mode';

import { TESTIMONY_GROUPS } from './testimonies';

const strings = [el, en] as Record<string, unknown>[];
const all = TESTIMONY_GROUPS.flatMap((group) => group.row);

/** The testimonies of the 1881 Committee (§ 13, p. 35; ClickUp 1amndjnwyc3). */
describe('the testimonies', () => {
  it('are fifteen in three positions, in the order the book prints them', () => {
    expect(TESTIMONY_GROUPS.map(({ position, row }) => [position, row.map((item) => item.phthong)])).toEqual([
      ['ypati', ['DI', 'KE']],
      ['mesi', ['ZO', 'NI', 'PA', 'VOU', 'GA', 'DI', 'KE']],
      ['niti', ['ZO', 'NI', 'PA', 'VOU', 'GA', 'DI']],
    ]);
  });

  it('have a picture each, no two the same, and names in both languages', () => {
    const pictures = all.map((item) => item.drawable);
    expect(new Set(pictures).size).toBe(15);
    for (const picture of pictures) expect(picture in drawables, picture).toBe(true);
    for (const language of strings) {
      for (const key of [...TESTIMONY_GROUPS.map((group) => group.name), ...all.map((item) => item.name)]) {
        expect(typeof language[key], key).toBe('string');
      }
      expect(language['cd_testimonial']).toContain('%1$s');
      expect(language['cd_testimonial']).toContain('%2$s');
    }
  });

  it('list the modes that start there, all in the Μέση, the papadic Βαρύς on its low Ζω (§ 107 and § 109)', () => {
    const modes = TESTIMONY_GROUPS.map(({ row }) =>
      row.map((item) => item.modes.map((mode) => mode.name.replace('mode_', ''))),
    );
    expect(modes).toEqual([
      [[], []],
      [
        ['varys'],
        ['plagal_fourth'],
        ['first', 'fourth', 'plagal_first', 'plagal_second'],
        ['fourth'],
        ['third', 'varys'],
        ['second', 'fourth'],
        ['first'],
      ],
      [[], [], [], [], [], []],
    ]);
  });

  it('say something of their own for each opening, in both languages', () => {
    const keys = all.flatMap((item) => item.modes.map((mode) => mode.description));
    expect(keys).toHaveLength(MODES.reduce((sum, mode) => sum + mode.openings.length, 0));
    for (const language of strings) {
      const texts = keys.map((key) => language[key]);
      expect(texts.every((text) => typeof text === 'string')).toBe(true);
      expect(new Set(texts).size).toBe(keys.length);
    }
  });
});
