import el from '../../i18n/strings/el.json';
import drawables from '../../theme/drawables.json';
import { MODES } from '../music/mode';

import { OPENING_TESTIMONIES } from './opening-testimonies';

/** The opening testimonies of the 1881 Committee, §§ 57, 66, 74, 81, 89, 97, 105 and 112 (ClickUp 1amndjnwyc3). */
describe('OPENING_TESTIMONIES', () => {
  const all = OPENING_TESTIMONIES.flatMap((row) => row.openings);

  it('has the eight ήχοι in their order, with as many signs as the book gives each', () => {
    expect(OPENING_TESTIMONIES.map((row) => row.mode)).toEqual(MODES);
    expect(OPENING_TESTIMONIES.map((row) => row.openings.length)).toEqual([2, 1, 2, 3, 1, 1, 3, 1]);
  });

  it('starts each ήχος from the φθόγγοι that the rest of the app has for it', () => {
    for (const { mode, openings } of OPENING_TESTIMONIES)
      expect([...new Set(openings.map((opening) => opening.phthong))], mode.key).toEqual(mode.openings);
  });

  it('takes the testimonies of the Μέση for the Δ΄ and the second way of the Γ΄, and draws every other', () => {
    expect(all.filter((opening) => opening.picture).map((opening) => opening.picture)).toEqual(
      ['ga', 'pa', 'bou', 'di'].map((phthong) => `diatonic_intermediates_testimonial_${phthong}`),
    );
    for (const { picture, drawing } of all) {
      expect(!picture).toBe(!!drawing);
      if (picture) expect(drawables).toHaveProperty(picture);
    }
  });

  it('writes beside the sign the φθόγγος that the hymn starts from, where the book does', () => {
    const letters = OPENING_TESTIMONIES.map(({ openings }) =>
      openings.map(({ drawing }) => drawing?.pieces.find((piece) => piece.letters)?.letters),
    );
    const none = undefined;
    expect(letters).toEqual([
      ['Πα', 'Κε'],
      [none],
      [none, none],
      [none, none, none],
      ['Πα'],
      ['Πα'],
      ['Γα', none, none],
      ['Νη'],
    ]);
  });

  it('has a text for every line under a sign, and a line under each where an ήχος has more than one', () => {
    for (const { openings } of OPENING_TESTIMONIES)
      for (const { caption } of openings) {
        expect(!!caption).toBe(openings.length > 1);
        if (caption) expect(el).toHaveProperty(caption.text);
        if (caption?.name) expect(el).toHaveProperty(caption.name);
      }
  });
});
