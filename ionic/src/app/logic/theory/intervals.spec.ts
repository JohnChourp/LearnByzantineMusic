import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';

import {
  ASCENT_CHARACTERS,
  DESCENT_CHARACTERS,
  INTERVAL_LESSONS,
  LEAPING_ASCENTS,
  LEAPING_DESCENTS,
  type Leap,
  formBase,
  intervalLesson,
  maxVoices,
  voicesLabelKey,
} from './intervals';
import { NEUMES, type Neume } from './neume';

const neumes = (leap: Leap, form = 0): Neume[] => leap.forms[form].glyphs.map((g) => g.neume);
const leap = (leaps: readonly Leap[], voices: number): Leap => leaps.find((l) => l.voices === voices)!;

/** The native `AscentCharacterTest` and `DescentCharacterTest` (ClickUp 1amndjntq9b). */
describe('the simple characters', () => {
  it('rise Ίσον 0, Ολίγον, Πεταστή and Κεντήματα 1, Κέντημα 2 and Υψηλή 4', () => {
    expect(ASCENT_CHARACTERS.map((c) => c.neume)).toEqual([
      'ISON',
      'OLIGON',
      'PETASTI',
      'KENTIMATA',
      'KENTIMA',
      'YPSILI',
    ]);
    expect(ASCENT_CHARACTERS.map((c) => c.voices)).toEqual([0, 1, 1, 1, 2, 4]);
    expect(maxVoices(ASCENT_CHARACTERS)).toBe(4);
  });

  it('fall Απόστροφος 1, Ελαφρόν and Υπορροή 2 and Χαμηλή 4', () => {
    expect(DESCENT_CHARACTERS.map((c) => c.neume)).toEqual(['APOSTROPHOS', 'ELAFRON', 'YPORROI', 'CHAMILI']);
    expect(DESCENT_CHARACTERS.map((c) => c.voices)).toEqual([1, 2, 2, 4]);
    expect(maxVoices(DESCENT_CHARACTERS)).toBe(4);
  });

  it('define only the Πεταστή, the Κεντήματα and the Υπορροή', () => {
    expect(ASCENT_CHARACTERS.filter((c) => c.definition).map((c) => c.neume)).toEqual(['PETASTI', 'KENTIMATA']);
    expect(DESCENT_CHARACTERS.filter((c) => c.definition).map((c) => c.neume)).toEqual(['YPORROI']);
  });

  it('draw the simple Ολίγον flat, 70 × 8, and every other sign at its own size', () => {
    expect(ASCENT_CHARACTERS[1]).toMatchObject({ width: 70, height: 8 });
    expect(ASCENT_CHARACTERS[5]).toMatchObject({ width: 42, height: 36 });
    expect(DESCENT_CHARACTERS[3]).toMatchObject({ width: 58, height: 36 });
  });

  it('first pick the Ολίγον going up and the Απόστροφος going down', () => {
    expect(INTERVAL_LESSONS.UP.firstPicked).toBe('OLIGON');
    expect(INTERVAL_LESSONS.DOWN.firstPicked).toBe('APOSTROPHOS');
  });
});

/** The native `LeapingAscentTest` and `LeapingDescentTest`. */
describe('the leaps', () => {
  it('go +2 … +15 and −2 … −15, in order, as the table of § 19 (1881 Committee, p. 37)', () => {
    expect(LEAPING_ASCENTS.map((l) => l.voices)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(LEAPING_DESCENTS.map((l) => l.voices)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(INTERVAL_LESSONS.UP.leapMax).toBe(15);
    expect(INTERVAL_LESSONS.DOWN.leapMax).toBe(15);
  });

  it('keep every authored form: three for +2, two for every other rise, one for every fall', () => {
    expect(leap(LEAPING_ASCENTS, 2).forms).toHaveLength(3);
    expect(LEAPING_ASCENTS.filter((l) => l.voices !== 2).every((l) => l.forms.length === 2)).toBe(true);
    expect(LEAPING_ASCENTS.reduce((n, l) => n + l.forms.length, 0)).toBe(29);
    expect(LEAPING_DESCENTS.every((l) => l.forms.length === 1)).toBe(true);
  });

  it('give every form glyphs, a height and sizes', () => {
    for (const l of [...LEAPING_ASCENTS, ...LEAPING_DESCENTS]) {
      for (const f of l.forms) {
        expect(f.glyphs.length).toBeGreaterThan(0);
        expect(f.frameHeight).toBeGreaterThan(0);
        expect(f.glyphs.every((g) => g.w > 0 && g.h > 0)).toBe(true);
      }
    }
  });

  it('build each rise on an Ολίγον or a Πεταστή, the first form on the Ολίγον and the second on the Πεταστή', () => {
    for (const l of LEAPING_ASCENTS.filter((x) => x.voices > 2)) {
      expect(l.forms.map(formBase)).toEqual(['OLIGON', 'PETASTI']);
    }
    expect(leap(LEAPING_ASCENTS, 2).forms.map(formBase)).toEqual(['OLIGON', 'OLIGON', 'PETASTI']);
  });

  it('tell +4 from +5 only by where the υψηλή sits', () => {
    const dx = (l: Leap): number => l.forms[0].glyphs.find((g) => g.neume === 'YPSILI')!.dx;
    expect(neumes(leap(LEAPING_ASCENTS, 4))).toEqual(neumes(leap(LEAPING_ASCENTS, 5)));
    expect(dx(leap(LEAPING_ASCENTS, 4))).not.toBe(dx(leap(LEAPING_ASCENTS, 5)));
  });

  it('write the falls with the four descending signs only, −5 as a χαμηλή and an απόστροφος', () => {
    const allowed = new Set<Neume>(['APOSTROPHOS', 'ELAFRON', 'ELAFRON_APOSTROPHOS', 'CHAMILI']);
    expect(LEAPING_DESCENTS.every((l) => neumes(l).every((n) => allowed.has(n)))).toBe(true);
    expect(neumes(leap(LEAPING_DESCENTS, 5))).toEqual(['CHAMILI', 'APOSTROPHOS']);
  });

  // Held to the table of § 19, p. 37, of the 1881 Committee, read enlarged (ClickUp 1amndjnwyc0 and 1amndjnwyc1).
  it('write +14 with a κέντημα before the second of three level υψηλές, on both bases', () => {
    for (const { glyphs } of leap(LEAPING_ASCENTS, 14).forms) {
      const high = glyphs.filter((g) => g.neume === 'YPSILI');
      const [kentima] = glyphs.filter((g) => g.neume === 'KENTIMA');
      expect(high).toHaveLength(3);
      expect(new Set(high.map((g) => `${g.align} ${g.h} ${g.dy}`)).size).toBe(1);
      expect(high.map((g) => g.dx)).toEqual([...high.map((g) => g.dx)].sort((a, b) => a - b));
      expect(kentima.dx).toBeGreaterThan(high[0].dx);
      expect(kentima.dx).toBeLessThan(high[1].dx);
    }
  });

  it('write −5 with the απόστροφος to the right of the χαμηλή, and −9 with it under them', () => {
    const [chamili, apostrophos] = leap(LEAPING_DESCENTS, 5).forms[0].glyphs;
    expect([chamili.align, apostrophos.align]).toEqual(['CENTER', 'CENTER']);
    expect(apostrophos.dx - apostrophos.w / 2).toBeGreaterThanOrEqual(chamili.dx + chamili.w / 2 - 12);
    expect(leap(LEAPING_DESCENTS, 9).forms[0].glyphs.at(-1)).toMatchObject({ neume: 'APOSTROPHOS', dx: 0 });
  });

  it('write +15 as the +13 with a κέντημα at its end, and as the +14 with an ολίγον over the πεταστή', () => {
    const [onOligon, onPetasti] = leap(LEAPING_ASCENTS, 15).forms;
    const at = (glyphs: typeof onOligon.glyphs) => glyphs.map((g) => `${g.neume} ${g.dx}`);
    expect(at(onOligon.glyphs.slice(0, -1))).toEqual(at(leap(LEAPING_ASCENTS, 13).forms[0].glyphs));
    const end = onOligon.glyphs.at(-1)!;
    expect(end.neume).toBe('KENTIMA');
    expect(end.dx).toBeGreaterThan(35);
    expect(neumes(leap(LEAPING_ASCENTS, 15), 1)).toEqual(['PETASTI', ...neumes(leap(LEAPING_ASCENTS, 14))]);
    const [flyer, oligon] = onPetasti.glyphs;
    expect(flyer.dy).toBeGreaterThan(oligon.dy);
  });

  it('fall by what their signs give together, all but the last one a χαμηλή from −9 on', () => {
    const falls = (n: Neume) => -(NEUMES[n] as { voices: number }).voices;
    for (const l of LEAPING_DESCENTS) {
      expect(
        neumes(l).reduce((sum, n) => sum + falls(n), 0),
        String(l.voices),
      ).toBe(l.voices);
    }
    for (const [voices, last] of [
      [13, 'APOSTROPHOS'],
      [14, 'ELAFRON'],
      [15, 'ELAFRON_APOSTROPHOS'],
    ] as const) {
      const { frameHeight, glyphs } = leap(LEAPING_DESCENTS, voices).forms[0];
      expect(glyphs.map((g) => g.neume)).toEqual(['CHAMILI', 'CHAMILI', 'CHAMILI', last]);
      // Under the three χαμηλές, and whole inside the frame.
      const sign = glyphs[3];
      expect(frameHeight / 2 + sign.dy - sign.h / 2).toBeGreaterThan(glyphs[2].dy + 18);
      expect(frameHeight / 2 + sign.dy + sign.h / 2).toBeLessThanOrEqual(frameHeight);
    }
  });

  it('stack two χαμηλή or more for −8 … −15, set apart by their place', () => {
    for (const l of LEAPING_DESCENTS.filter((x) => x.voices >= 8)) {
      expect(neumes(l).filter((n) => n === 'CHAMILI').length).toBeGreaterThanOrEqual(2);
    }
    const [a, b] = leap(LEAPING_DESCENTS, 8).forms[0].glyphs;
    expect(a.align !== b.align || a.dy !== b.dy).toBe(true);
  });
});

describe('the φωνές labels', () => {
  it('name 0 … +15 and −1 … −15 with keys both languages have', () => {
    expect(voicesLabelKey('UP', 0)).toBe('zero_voice');
    expect(voicesLabelKey('UP', 15)).toBe('add_fifteen_voice');
    expect(voicesLabelKey('DOWN', 15)).toBe('minus_fifteen_voice');
    const keys = [
      ...Array.from({ length: 16 }, (_, v) => voicesLabelKey('UP', v)),
      ...Array.from({ length: 15 }, (_, v) => voicesLabelKey('DOWN', v + 1)),
    ];
    for (const strings of [el, en] as Record<string, unknown>[]) {
      expect(keys.filter((k) => typeof strings[k] !== 'string')).toEqual([]);
    }
  });

  it('have none for a fall of 0 or past fifteen', () => {
    expect(() => voicesLabelKey('DOWN', 0)).toThrow();
    expect(() => voicesLabelKey('DOWN', 16)).toThrow();
    expect(() => voicesLabelKey('UP', 16)).toThrow();
  });
});

describe('intervalLesson', () => {
  it('gives the lesson of a route direction and refuses anything else', () => {
    expect(intervalLesson('UP')).toBe(INTERVAL_LESSONS.UP);
    expect(intervalLesson('DOWN')).toBe(INTERVAL_LESSONS.DOWN);
    expect(() => intervalLesson('up')).toThrow(/direction up/);
    expect(() => intervalLesson(undefined)).toThrow();
  });
});
