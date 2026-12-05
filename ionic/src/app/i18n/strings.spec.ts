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

/**
 * The texts generated from `strings.xml` (`scripts/convert-strings.mjs`, checked against aapt2 in
 * ClickUp 1amndjntq98): both languages whole, alike in keys and arguments, and every one of them formats.
 */
describe('the app texts from strings.xml', () => {
  const languages: [string, Strings][] = [
    ['el', el],
    ['en', en],
  ];

  it('has every native string and plural in both languages', () => {
    for (const [, strings] of languages) {
      const values = Object.values(strings);
      expect(values.filter((v) => typeof v === 'string')).toHaveLength(1409);
      expect(values.filter((v) => typeof v !== 'string')).toHaveLength(2);
    }
    expect(Object.keys(en)).toEqual(Object.keys(el));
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

  it('keeps what aapt2 makes of whitespace, escapes and entities', () => {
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
