import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { formatAndroid } from './android-format';
import { PORT_STRINGS } from './port-strings';
import el from './strings/el.json';
import en from './strings/en.json';

type Strings = Record<string, string | Record<string, string>>;

/** The arguments [text] takes, filled with a value of the right kind: what a screen passes to getString. */
function sampleArgs(text: string): unknown[] {
  const args: unknown[] = [];
  let ordinary = 0;
  for (const [, index, conversion] of text.matchAll(/%(?:(\d+)\$)?[+]?([sd%])/g)) {
    if (conversion === '%') continue;
    const position = index ? Number(index) : ++ordinary;
    args[position - 1] = conversion === 'd' ? position : `«${position}»`;
  }
  return Array.from(args, (arg) => arg ?? 'unused');
}

/** Every placeholder of [text], whole, with the number Java's Formatter gives its argument: `1:s`, `2:+d`; not `%%`. */
function placeholders(text: string): string[] {
  let ordinary = 0;
  return [...text.matchAll(/%(?:(\d+)\$)?([-#+ 0,(]*\d*(?:\.\d+)?[a-zA-Z%])/g)]
    .filter(([, , what]) => !what.endsWith('%'))
    .map(([, index, what]) => `${index ?? ++ordinary}:${what}`)
    .sort();
}

/**
 * The app's texts, `strings/{el,en}.json`, in Android's format syntax (`%1$s`, `%2$d`, `%%`). They came from the native
 * `strings.xml` (ClickUp 1amndjntq98) and are written here since 1amndjntq9k: both languages whole, alike in keys and
 * arguments, and every one of them formats. A new text raises the number below; the ones of theory have tests of their
 * own (`logic/modes/theory-texts.spec.ts`, `logic/modes/apichima-texts.spec.ts`, `logic/theory/sign-names.spec.ts`).
 */
describe('the app texts', () => {
  const languages: [string, Strings][] = [
    ['el', el],
    ['en', en],
  ];

  it('has every string and plural in both languages', () => {
    for (const [, strings] of languages) {
      const values = Object.values(strings);
      expect(values.filter((v) => typeof v === 'string')).toHaveLength(1522);
      const plurals = values.filter((v) => typeof v !== 'string');
      expect(plurals.map((plural) => Object.keys(plural))).toEqual(Array(2).fill(['one', 'other']));
    }
    expect(Object.keys(en)).toEqual(Object.keys(el));
  });

  // JSON keeps the last of two equal keys and says nothing, where the native build refused the second.
  it('has each key once in its file, a plural’s too', () => {
    for (const [lang, strings] of languages) {
      const file = readFileSync(resolve(process.cwd(), `src/app/i18n/strings/${lang}.json`), 'utf8');
      expect(
        [...file.matchAll(/^ +"([^"]+)":/gm)].map(([, key]) => key),
        lang,
      ).toEqual(
        Object.entries(strings).flatMap(([key, value]) =>
          typeof value === 'string' ? [key] : [key, ...Object.keys(value)],
        ),
      );
    }
  });

  // The native `StringsParityTest`: one that differs shows a wrong sentence, or throws, in one language only.
  it('has the same placeholders in both languages, in every plural too', () => {
    const shape = (value: Strings[string]) =>
      typeof value === 'string'
        ? placeholders(value)
        : Object.fromEntries(Object.entries(value).map(([quantity, text]) => [quantity, placeholders(text)]));
    for (const key of Object.keys(el)) expect(shape((en as Strings)[key]), key).toEqual(shape((el as Strings)[key]));
  });

  // The rule of the native `OneOctaveMarkPerDirectionTest` for the texts: `,` below and `΄` (U+0384) above a φθόγγος,
  // never a mark that only looks like them, as `͵`, `′`, `ʹ`, `´` or `’`.
  it('marks the octave of a φθόγγος with one mark only', () => {
    const foreign =
      /(?<!\p{L})(?:Νη|Πα|Βου|Γα|Δι|Κε|Ζω|Ni|Pa|Vou|Bou|Ga|Di|Ke|Zo)[\u0375\u2032\u02b9\u0374\u00b4\u2019]/u;
    expect('Ni\u2032').toMatch(foreign);
    expect('Νη\u0384, Πα, Α\u2019 Ήχος, don\u2019t').not.toMatch(foreign);
    for (const [, strings] of languages) {
      const texts = Object.values(strings).flatMap((value) =>
        typeof value === 'string' ? [value] : Object.values(value),
      );
      expect(texts.some((text) => text.includes('\u0384'))).toBe(true);
      expect(texts.filter((text) => foreign.test(text))).toEqual([]);
    }
  });

  it('formats every text with the arguments it takes', () => {
    for (const [lang, strings] of languages) {
      for (const [key, value] of Object.entries(strings)) {
        for (const text of typeof value === 'string' ? [value] : Object.values(value)) {
          expect(() => formatAndroid(text, sampleArgs(text)), `${lang} ${key}`).not.toThrow();
        }
      }
    }
  });

  it('keeps the spaces, line breaks and quotes that the native texts had', () => {
    expect(el['recordings_manage_breadcrumb_template']).toBe('%1$s %2$s');
    expect(el['weekly_mode_calendar_celebration_extra_row']).toBe('• %1$s\n %2$s');
    expect(en['duotrio_tip_body']).toContain('"1-2" for disimos');
    expect(el['analysis_steps_up']).toEqual({ one: '%d σκαλί πάνω', other: '%d σκαλιά πάνω' });
  });
});

describe('the texts of the port itself', () => {
  it('are in both languages and never stand in for a native key', () => {
    expect(Object.keys(PORT_STRINGS.en)).toEqual(Object.keys(PORT_STRINGS.el));
    for (const key of Object.keys(PORT_STRINGS.el)) {
      expect(key).toMatch(/^port_/);
      expect(key in el).toBe(false);
    }
  });
});
