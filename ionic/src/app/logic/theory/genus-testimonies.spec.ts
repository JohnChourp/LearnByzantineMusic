import el from '../../i18n/strings/el.json';
import drawables from '../../theme/drawables.json';
import { MODE_THEORY } from '../modes/eight-modes';

import { GENUS_TESTIMONIES } from './genus-testimonies';

/** The testimonies of the chromatic and the enharmonic genus, §§ 46 to 48, pp. 46–47 (ClickUp 1amndjnwyc3). */
describe('GENUS_TESTIMONIES', () => {
  /** The φθόγγος of each and the characters of its sign; the letter over it is an outline. */
  const signs = (key: string) =>
    GENUS_TESTIMONIES.find((group) => group.key === key)!.row.map(({ phthong, high, picture, drawing }) => [
      phthong + (high ? '΄' : ''),
      ...(picture ? [picture] : []),
      ...(drawing?.pieces ?? []).flatMap((piece) => (piece.music ? [piece.music.codePointAt(0)!.toString(16)] : [])),
    ]);

  it('has the φθόγγοι that the book prints a testimony for, each with the sign it has there', () => {
    // Two dots and a curve on the base of the tetrachord of Β΄, a plain curve on the one of Πλ. Β΄, a φθορά on the tops.
    expect(signs('second')).toEqual([
      ['NI', '1d086', '1d0a5'],
      ['GA', '1d0c4'],
      ['DI', '1d086', '1d0a5'],
      ['NI΄', '1d0c4'],
    ]);
    expect(signs('plagal_second')).toEqual([
      ['PA', '1d0a5'],
      ['DI', '1d0c7'],
    ]);
    // Βου and Γα keep the testimony they have in the diatonic scale; the others take the sign of Γα.
    expect(signs('enharmonic')).toEqual([
      ['ZO'],
      ['NI'],
      ['VOU', 'diatonic_intermediates_testimonial_bou'],
      ['GA', 'diatonic_intermediates_testimonial_ga'],
      ['ZO΄'],
    ]);
    const [low, ni, , , high] = GENUS_TESTIMONIES[2].row.map(({ drawing }) => drawing?.pieces.at(-1)?.path);
    expect(low).toBeTruthy();
    expect([ni, high]).toEqual([low, low]);
  });

  it('puts on the top of a chromatic tetrachord the φθορά that the card of its ήχος has for it', () => {
    const last = (key: string) => String.fromCodePoint(parseInt(signs(key).at(-1)!.at(-1)!, 16));
    expect(MODE_THEORY['second'].phthoraSigns.at(-1)).toBe(last('second'));
    expect(MODE_THEORY['plagal_second'].phthoraSigns.at(-1)).toBe(last('plagal_second'));
  });

  it('gives the accent only to a high φθόγγος, and draws each about as tall as the pictures of the fifteen', () => {
    for (const { key, row } of GENUS_TESTIMONIES)
      for (const { high, picture, drawing } of row) {
        if (picture) expect(drawables).toHaveProperty(picture);
        if (!drawing) continue;
        // The letter, the accent, and the sign of the enharmonic genus are outlines.
        const outlines = 1 + (high ? 1 : 0) + (key === 'enharmonic' ? 1 : 0);
        expect(drawing.pieces.filter((piece) => piece.path)).toHaveLength(outlines);
        // Those are 58 px high, and a thousandth of the em is 0.14 px.
        const height = drawing.box[3] * 0.14;
        expect(height).toBeGreaterThan(44);
        expect(height).toBeLessThan(63);
      }
  });

  it('has a name for every row', () => {
    for (const { name } of GENUS_TESTIMONIES) expect(el).toHaveProperty(name);
  });
});
