import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { beatsOf } from '../music/beats';
import { rhythmDurations, rhythmProblems } from '../music/rhythm-mapper';

import {
  ALL_COMPOSITIONS,
  CARRIED_COMPOSITIONS,
  CLIMBING_LEGEND,
  type Composition,
  DIGORGO_COMPOSITIONS,
  DIGORGO_RHYTHM,
  DIGORGO_TIMING_COMBINED,
  DIGORGO_TIMING_PARTS,
  GORGO_COMPOSITIONS,
  LEAP_COMPOSITIONS,
  SIMPLE_COMPOSITIONS,
  STEPWISE_DESCENTS,
  climbingTileWidth,
} from './climbing-compositions';
import { LEAPING_ASCENTS } from './intervals';
import { NEUMES, type Neume } from './neume';
import { type NeumeForm, form, glyph } from './neume-form';

const drawn = (c: Composition): Neume[] => [...c.combined, ...c.parts].flatMap((f) => f.glyphs.map((g) => g.neume));
const names = (forms: readonly NeumeForm[]): Neume[] => forms.flatMap((f) => f.glyphs.map((g) => g.neume));
const voicesOf = (neume: Neume): number => (NEUMES[neume] as { voices?: number }).voices ?? 0;
const LANGUAGES = { el, en } as Record<string, Record<string, unknown>>;
const SHARES: Record<string, number> = {
  '½': beatsOf(1, 2),
  '⅓': beatsOf(1, 3),
  '⅔': beatsOf(2, 3),
  '¼': beatsOf(1, 4),
};

/** The native `ClimbingCompositionTest` (ClickUp 1amndjntq9b). */
describe('the climbing compositions', () => {
  it('have 5 base rows, 4 leaps, 7 with a character above, 5 with a γοργόν and 1 with a δίγοργον', () => {
    expect(SIMPLE_COMPOSITIONS).toHaveLength(5);
    expect(GORGO_COMPOSITIONS).toHaveLength(5);
    expect(DIGORGO_COMPOSITIONS).toHaveLength(1);
    expect(LEAP_COMPOSITIONS).toHaveLength(4);
    expect(CARRIED_COMPOSITIONS).toHaveLength(7);
    expect(ALL_COMPOSITIONS).toHaveLength(22);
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

  // The two numbers under each, on p. 37: β α, δ α, ε α, ϛ α.
  it('write a leap and then κεντήματα, the leap as «Ανιόντες» writes it over the ολίγον', () => {
    const written = LEAP_COMPOSITIONS.map((c) => names(c.combined).sort());
    expect(written).toEqual([
      ['KENTIMA', 'KENTIMATA', 'OLIGON'],
      ['KENTIMATA', 'OLIGON', 'YPSILI'],
      ['KENTIMATA', 'OLIGON', 'YPSILI'],
      ['KENTIMA', 'KENTIMATA', 'OLIGON', 'YPSILI'],
    ]);
    const sideOf = (f: NeumeForm, n: Neume) => Math.sign(f.glyphs.find((g) => g.neume === n)?.dx ?? 0);
    LEAP_COMPOSITIONS.forEach((c, i) => {
      const [leap, rise] = c.parts;
      const authored = LEAPING_ASCENTS.find((l) => l.voices === [2, 4, 5, 6][i])!.forms[0];
      expect(names([leap]).sort(), c.reading).toEqual(names([authored]).sort());
      expect(sideOf(leap, 'YPSILI'), c.reading).toBe(sideOf(authored, 'YPSILI'));
      expect(names([rise]), c.reading).toEqual(['KENTIMATA']);
      expect(c.parts).toHaveLength(2);
    });
    // Where the υψηλή of the compound sits is what tells the 4 from the 5.
    expect(LEAP_COMPOSITIONS.map((c) => sideOf(c.combined[0], 'YPSILI'))).toEqual([0, 1, -1, 1]);
  });

  // On p. 37: 0 and 0 with an ίσον, β α, 2 α, 2, γ, γ.
  it('move the voice by the character above the ολίγον or the πεταστή alone', () => {
    expect(CARRIED_COMPOSITIONS.map((c) => names(c.combined))).toEqual([
      ['OLIGON', 'ISON'],
      ['PETASTI', 'ISON'],
      ['OLIGON', 'ELAFRON', 'KENTIMATA'],
      ['OLIGON', 'YPORROI', 'KENTIMATA'],
      ['PETASTI', 'YPORROI'],
      ['OLIGON', 'ELAFRON_APOSTROPHOS'],
      ['PETASTI', 'ELAFRON_APOSTROPHOS'],
    ]);
    expect(CARRIED_COMPOSITIONS.map((c) => names(c.parts).map(voicesOf))).toEqual([
      [0],
      [0],
      [-2, 1],
      [-1, -1, 1],
      [-1, -1],
      [-3],
      [-3],
    ]);
    // Only the πεταστή is said to keep its quality.
    for (const c of CARRIED_COMPOSITIONS) {
      const onFlyer = names(c.combined).includes('PETASTI');
      expect(String(LANGUAGES['el'][c.reading]).includes('ποιότητα της πεταστής'), c.reading).toBe(onFlyer);
      expect(String(LANGUAGES['en'][c.reading]).includes('quality of the petasti'), c.reading).toBe(onFlyer);
    }
  });

  // On p. 37: 2, 3, 3, 4, 4, the plain numbers of a voice that goes down one by one.
  it('go down one φωνή after the other on «Κατιόντες», as many as their signs give', () => {
    expect(STEPWISE_DESCENTS.map((c) => names(c.combined))).toEqual([
      ['APOSTROPHOS', 'APOSTROPHOS'],
      ['APOSTROPHOS', 'YPORROI'],
      ['YPORROI', 'APOSTROPHOS'],
      ['APOSTROPHOS', 'YPORROI', 'APOSTROPHOS'],
      ['YPORROI', 'YPORROI'],
    ]);
    expect(STEPWISE_DESCENTS.map((c) => c.parts.length)).toEqual([2, 3, 3, 4, 4]);
    for (const c of STEPWISE_DESCENTS) {
      expect(new Set(names(c.parts))).toEqual(new Set(['APOSTROPHOS']));
      expect(
        names(c.combined).reduce((sum, n) => sum - voicesOf(n), 0),
        c.reading,
      ).toBe(c.parts.length);
      for (const strings of Object.values(LANGUAGES)) expect(typeof strings[c.reading]).toBe('string');
    }
  });

  it('leave the ολίγον and the πεταστή out of the breakdown exactly where they carry an ίσον or a fall (§ 19, p. 38)', () => {
    const written = ALL_COMPOSITIONS.flatMap((c) => c.combined.map((f) => ({ c, on: names([f]) })));
    const BASES: readonly Neume[] = ['OLIGON', 'PETASTI'];
    const onBase = written.filter(({ on }) => on.some((n) => BASES.includes(n)));
    expect(onBase).toHaveLength(20);
    for (const { c, on } of onBase) {
      const carries = on.some((n) => n === 'ISON' || voicesOf(n) < 0);
      expect(
        names(c.parts).some((n) => BASES.includes(n)),
        c.reading,
      ).toBe(!carries);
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
    expect(new Set(ALL_COMPOSITIONS.map((c) => c.reading)).size).toBe(22);
  });

  it('mark the γοργόν and δίγοργον rows and draw their sign; the base rows have no accent', () => {
    expect(GORGO_COMPOSITIONS.every((c) => c.emphasis === 'GORGON' && drawn(c).includes('GORGON'))).toBe(true);
    expect(DIGORGO_COMPOSITIONS.every((c) => c.emphasis === 'DIGORGON' && drawn(c).includes('DIGORGON'))).toBe(true);
    for (const c of [...SIMPLE_COMPOSITIONS, ...LEAP_COMPOSITIONS, ...CARRIED_COMPOSITIONS])
      expect(c.emphasis).toBe('NONE');
  });

  it('list every sign the compositions draw in the legend, each with a meaning in both languages', () => {
    expect(CLIMBING_LEGEND.map((i) => i.neume)).toEqual([
      'OLIGON',
      'PETASTI',
      'ISON',
      'APOSTROPHOS',
      'KENTIMATA',
      'KENTIMA',
      'YPSILI',
      'YPORROI',
      'ELAFRON',
      'GORGON',
      'DIGORGON',
      'APLI',
      'KLASMA',
    ]);
    // The ελαφρόν with an απόστροφος is one picture of two signs of the legend, and has no name of its own.
    const drawnAnywhere = new Set(ALL_COMPOSITIONS.flatMap(drawn));
    drawnAnywhere.delete('ELAFRON_APOSTROPHOS');
    expect(drawnAnywhere).toEqual(new Set(CLIMBING_LEGEND.map((i) => i.neume)));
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

  it('widen a tile that holds signs side by side, and leave every other as it was', () => {
    const [beside] = STEPWISE_DESCENTS[3].combined;
    // The απόστροφοι at ±29, 30 wide: 88, and 18 for the padding and the border.
    expect(climbingTileWidth(beside)).toBe(106);
    for (const f of [...SIMPLE_COMPOSITIONS, ...GORGO_COMPOSITIONS, ...DIGORGO_COMPOSITIONS].flatMap((c) => [
      ...c.combined,
      ...c.parts,
    ])) {
      expect(climbingTileWidth(f)).toBe(Math.max(80, Math.max(...f.glyphs.map((g) => g.w)) + 32));
    }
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
