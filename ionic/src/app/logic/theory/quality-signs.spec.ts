import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import drawables from '../../theme/drawables.json';

import { NEUMES, type Neume, neumeNameKey } from './neume';
import type { NeumeForm } from './neume-form';
import { QUALITY_LEGEND, QUALITY_SIGNS, neumeTileSize } from './quality-signs';

const strings = el as Record<string, unknown>;
const signOf = (neume: Neume) => QUALITY_SIGNS.find((s) => s.neume === neume)!;
const allForms = (forms: readonly NeumeForm[]): Neume[] => forms.flatMap((f) => f.glyphs.map((g) => g.neume));

/** The native `QualitySignsTest` and the table's own checks of `OneNeumeTableTest` (ClickUp 1amndjntq9b). */
describe('the sign table', () => {
  it('has the native 38 signs and the σταυρός, each with its own glyph and a size', () => {
    const signs = Object.values(NEUMES);
    expect(signs).toHaveLength(39);
    expect(new Set(signs.map((s) => s.drawable)).size).toBe(39);
    for (const sign of signs) {
      expect(sign.drawable in drawables, sign.drawable).toBe(true);
      expect(sign.width > 0 && sign.height > 0).toBe(true);
      if (sign.name !== null) expect(sign.name in strings, sign.name).toBe(true);
    }
  });

  it('lets only quantity signs move the voice and only time signs time it', () => {
    for (const [neume, sign] of Object.entries(NEUMES)) {
      expect('voices' in sign, neume).toBe(sign.kind === 'QUANTITY');
      expect('timeSign' in sign, neume).toBe(sign.kind === 'TIME');
    }
  });

  it('names a sign only when a page names it on its own', () => {
    expect(neumeNameKey('GORGON')).toBe('gorgo');
    expect(() => neumeNameKey('VAREIA_APLI')).toThrow();
  });
});

describe('the quality signs', () => {
  it('are the six of the 1881 Committee (§ 28, p. 41), then the two it does not count', () => {
    expect(QUALITY_SIGNS.map((s) => s.neume)).toEqual([
      'VAREIA',
      'PSIFISTON',
      'OMALON',
      'ANTIKENOMA',
      'SYNDESMOS',
      'ENDOFONON',
      'SYNECHES_ELAFRON',
      'YFEN',
    ]);
  });

  it('are each a named quality sign, with its tag, glyph, definitions, examples and highlight', () => {
    for (const s of QUALITY_SIGNS) {
      expect(NEUMES[s.neume].kind, s.neume).toBe('QUALITY');
      expect(neumeNameKey(s.neume) in strings).toBe(true);
      for (const key of [s.tag, ...s.definitions, ...s.examples.map((e) => e.reading)]) {
        expect(key in strings, `${s.neume}: ${key}`).toBe(true);
      }
      expect(s.glyph.glyphs.length).toBeGreaterThan(0);
      expect(s.examples.length).toBeGreaterThan(0);
      expect(s.highlight.size).toBeGreaterThan(0);
      for (const form of [s.glyph, ...s.examples.flatMap((e) => [...e.combined, ...e.parts])]) {
        expect(form.frameHeight).toBeGreaterThan(0);
        expect(form.glyphs.every((g) => g.w > 0 && g.h > 0)).toBe(true);
      }
    }
  });

  it('draw their own highlighted glyph on their card', () => {
    for (const s of QUALITY_SIGNS) {
      const drawn = new Set([
        ...allForms([s.glyph]),
        ...s.examples.flatMap((e) => allForms([...e.combined, ...e.parts])),
      ]);
      expect(
        [...s.highlight].some((n) => drawn.has(n)),
        s.neume,
      ).toBe(true);
    }
  });

  // § 31 and § 33, p. 42 (ClickUp 1amndjnwyc4).
  it('show the ομαλόν on the book’s own example first, and the σύνδεσμος on what the book joins', () => {
    const [book] = signOf('OMALON').examples;
    expect(book.combined.map((f) => f.glyphs.map((g) => g.neume))).toEqual([
      ['ISON'],
      ['ISON', 'GORGON', 'OMALON'],
      ['ISON'],
    ]);
    const joined = signOf('SYNDESMOS').examples.map((e) => allForms(e.combined));
    expect(joined).toEqual([
      ['OLIGON', 'APOSTROPHOS', 'SYNDESMOS'],
      ['OLIGON', 'ISON', 'SYNDESMOS'],
      ['OLIGON', 'TRIPLI', 'SYNDESMOS'],
    ]);
    expect(strings['all_right_definition']).toContain('αγγίζει πολύ γρήγορα τον αμέσως ψηλότερο φθόγγο');
    expect(strings['link_definition']).not.toContain('ίσον με ίσον');
  });

  it('give only the συνεχές ελαφρόν a «watch out» picture', () => {
    expect(QUALITY_SIGNS.filter((s) => s.counter).map((s) => s.neume)).toEqual(['SYNECHES_ELAFRON']);
    const counter = signOf('SYNECHES_ELAFRON').counter;
    expect(counter && counter.drawable in drawables).toBe(true);
  });

  it('have a legend of distinct, named base neumes', () => {
    const neumes = QUALITY_LEGEND.map((i) => i.neume);
    expect(new Set(neumes).size).toBe(neumes.length);
    // One, two and three dots, in this order: each is under a note in some example (ClickUp 1amndjnwyc4).
    expect(neumes.slice(-3)).toEqual(['APLI', 'DIPLI', 'TRIPLI']);
    for (const item of QUALITY_LEGEND) {
      expect(neumeNameKey(item.neume) in strings).toBe(true);
      expect(item.meaning in strings).toBe(true);
    }
  });

  it('are called in English by their own names, not by translated words', () => {
    const keys = QUALITY_SIGNS.flatMap((sign) => [
      ...sign.definitions,
      ...sign.examples.map((example) => example.reading),
      ...(sign.counter ? [sign.counter.text, sign.counter.contentDescription] : []),
    ]);
    keys.push('embroideries_definition', 'flyer_definition', 'ascents_leaping_intro', 'descents_leaping_intro');
    const translated =
      /thrower|stitch|embroider|\bheavy is|\bequal\b|\bminor\b|fraction|apostrophe\b|\bslight\b|elaphron|endophone|vowel/i;
    expect(keys.filter((key) => translated.test(String((en as Record<string, unknown>)[key])))).toEqual([]);
  });

  it('size a tile by the whole span of its glyphs, within 64–150 by 58–96', () => {
    // Three isons at ±28: 2·28 + 40 + 28 of padding.
    expect(neumeTileSize(signOf('YFEN').examples[1].parts[0])).toEqual({ width: 124, height: 64 });
    expect(neumeTileSize(signOf('YFEN').examples[0].combined[0])).toEqual({ width: 88, height: 68 });
    expect(
      neumeTileSize({ frameHeight: 9, glyphs: [{ neume: 'GORGON', w: 18, h: 9, align: 'CENTER', dx: 0, dy: 0 }] }),
    ).toEqual({ width: 64, height: 58 });
  });
});
