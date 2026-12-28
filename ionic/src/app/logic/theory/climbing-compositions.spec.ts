import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { beatsOf } from '../music/beats';
import { rhythmDurations, rhythmProblems } from '../music/rhythm-mapper';

import {
  ALL_COMPOSITIONS,
  CLIMBING_LEGEND,
  type Composition,
  DIGORGO_COMPOSITIONS,
  DIGORGO_RHYTHM,
  DIGORGO_TIMING_COMBINED,
  DIGORGO_TIMING_PARTS,
  GORGO_COMPOSITIONS,
  SIMPLE_COMPOSITIONS,
  climbingTileWidth,
} from './climbing-compositions';
import { NEUMES, type Neume } from './neume';
import { type NeumeForm, form, glyph } from './neume-form';

const drawn = (c: Composition): Neume[] => [...c.combined, ...c.parts].flatMap((f) => f.glyphs.map((g) => g.neume));
const LANGUAGES = { el, en } as Record<string, Record<string, unknown>>;
const SHARES: Record<string, number> = {
  '½': beatsOf(1, 2),
  '⅓': beatsOf(1, 3),
  '⅔': beatsOf(2, 3),
  '¼': beatsOf(1, 4),
};

/** The native `ClimbingCompositionTest` (ClickUp 1amndjntq9b). */
describe('the climbing compositions', () => {
  it('have 5 base rows, 5 with a γοργόν and 1 with a δίγοργον', () => {
    expect(SIMPLE_COMPOSITIONS).toHaveLength(5);
    expect(GORGO_COMPOSITIONS).toHaveLength(5);
    expect(DIGORGO_COMPOSITIONS).toHaveLength(1);
    expect(ALL_COMPOSITIONS).toHaveLength(11);
  });

  it('move the voice as the book says: the table of § 19, and the υπορροή two φθόγγοι down (§ 18, § 21)', () => {
    const voices = (neume: Neume): number | undefined => (NEUMES[neume] as { voices?: number }).voices;
    const moves = SIMPLE_COMPOSITIONS.map((c) =>
      c.parts.map((f) => f.glyphs.map((g) => voices(g.neume)).find((v) => v !== undefined)),
    );
    expect(moves).toEqual([
      [1, 1],
      [1, 1],
      [-1, 1],
      [0, 1],
      [-1, -1],
    ]);
  });

  it('leave the ολίγον out of the breakdown exactly where it carries an ίσον or an απόστροφος (§ 19, p. 38)', () => {
    const names = (forms: readonly NeumeForm[]) => forms.flatMap((f) => f.glyphs.map((g) => g.neume));
    const written = ALL_COMPOSITIONS.flatMap((c) => c.combined.map((f) => ({ c, on: names([f]) })));
    const withOligon = written.filter(({ on }) => on.includes('OLIGON'));
    expect(withOligon).toHaveLength(9);
    for (const { c, on } of withOligon) {
      expect(names(c.parts).includes('OLIGON'), c.reading).toBe(!on.includes('ISON') && !on.includes('APOSTROPHOS'));
    }
  });

  it('say so in the reading of the simple ones', () => {
    const silent = SIMPLE_COMPOSITIONS.filter((c) => {
      const [written, read] = [c.combined, c.parts].map((forms) => forms.flatMap((f) => f.glyphs.map((g) => g.neume)));
      return written.includes('OLIGON') && !read.includes('OLIGON');
    });
    expect(silent.map((c) => c.reading)).toEqual(['climbing_reading_simple_3', 'climbing_reading_simple_4']);
    for (const c of SIMPLE_COMPOSITIONS) {
      expect(String(el[c.reading as keyof typeof el]).includes('δεν μετρά'), c.reading).toBe(silent.includes(c));
      expect(String(en[c.reading as keyof typeof en]).includes('does not count'), c.reading).toBe(silent.includes(c));
    }
  });

  it('give each a written character, parts with glyphs and sizes, and a reading of its own', () => {
    for (const c of ALL_COMPOSITIONS) {
      expect(c.combined.length).toBeGreaterThan(0);
      expect(c.parts.length).toBeGreaterThan(0);
      for (const f of [...c.combined, ...c.parts]) {
        expect(f.glyphs.length).toBeGreaterThan(0);
        expect(f.frameHeight).toBeGreaterThan(0);
        expect(f.glyphs.every((g) => g.w > 0 && g.h > 0)).toBe(true);
      }
    }
    expect(new Set(ALL_COMPOSITIONS.map((c) => c.reading)).size).toBe(11);
  });

  it('mark the γοργόν and δίγοργον rows and draw their sign; the base rows have no accent', () => {
    expect(GORGO_COMPOSITIONS.every((c) => c.emphasis === 'GORGON' && drawn(c).includes('GORGON'))).toBe(true);
    expect(DIGORGO_COMPOSITIONS.every((c) => c.emphasis === 'DIGORGON' && drawn(c).includes('DIGORGON'))).toBe(true);
    expect(SIMPLE_COMPOSITIONS.every((c) => c.emphasis === 'NONE')).toBe(true);
  });

  it('list the nine signs of the legend, each with a meaning in both languages', () => {
    expect(CLIMBING_LEGEND.map((i) => i.neume)).toEqual([
      'OLIGON',
      'ISON',
      'APOSTROPHOS',
      'KENTIMATA',
      'YPORROI',
      'GORGON',
      'DIGORGON',
      'APLI',
      'KLASMA',
    ]);
    for (const strings of Object.values(LANGUAGES)) {
      expect(CLIMBING_LEGEND.filter((i) => typeof strings[i.meaning] !== 'string')).toEqual([]);
      expect(ALL_COMPOSITIONS.filter((c) => typeof strings[c.reading] !== 'string')).toEqual([]);
    }
  });

  it('size a tile by its widest glyph and 32 more, within 80 … 134', () => {
    expect(climbingTileWidth(form(18, glyph('OLIGON', 70, 18)))).toBe(102);
    expect(climbingTileWidth(form(18, glyph('GORGON', 18, 9)))).toBe(80);
    expect(climbingTileWidth(form(18, glyph('ISON', 120, 18)))).toBe(134);
  });
});

/** The native `ClimbingDigorgonTimingTest`: the δίγοργον is timed by the time rules, ⅓ each. */
describe('the δίγοργον of the climbing compositions', () => {
  const durations = rhythmDurations(DIGORGO_RHYTHM);

  it('is a plain δίγοργον on the κεντήματα, read as three notes the rules time with no problem', () => {
    const example = DIGORGO_COMPOSITIONS[0];
    expect(drawn(example)).toContain('DIGORGON');
    expect(drawn(example).some((n) => n.startsWith('DIGORGON_DOT'))).toBe(false);
    expect(DIGORGO_RHYTHM).toHaveLength(example.parts.length);
    expect([...DIGORGO_RHYTHM[1].signs].map((s) => s.name)).toEqual(['DIGORGON']);
    expect(rhythmProblems(DIGORGO_RHYTHM)).toEqual([]);
    expect(durations).toEqual([beatsOf(1, 3), beatsOf(1, 3), beatsOf(1, 3)]);
  });

  it('shows on its strip what the rules give, in both languages', () => {
    for (const strings of Object.values(LANGUAGES)) {
      const share = (key: string): number => SHARES[strings[key] as string];
      expect(DIGORGO_TIMING_PARTS.map(share)).toEqual(durations);
      expect(DIGORGO_TIMING_COMBINED.map(share)).toEqual([durations[0], durations[1] + durations[2]]);
    }
  });

  it('says ⅓ and no other share in every sentence about it', () => {
    const sentences = [
      'climbing_legend_digorgo',
      'digorgo_section_intro',
      'climbing_digorgo_badge',
      'climbing_reading_digorgo_1',
    ];
    for (const strings of Object.values(LANGUAGES)) {
      for (const key of sentences) {
        const text = strings[key] as string;
        expect(text).toContain('⅓');
        expect([...text].filter((ch) => ch in SHARES && ch !== '⅓')).toEqual([]);
      }
    }
  });
});
