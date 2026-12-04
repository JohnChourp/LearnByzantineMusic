import { androidString, formatAndroid, pluralQuantity } from './android-format';

/** `String.format` as `getString(id, args)` uses it, for the specifiers the app's texts have. */
describe('Android string formatting', () => {
  it('fills numbered and unnumbered arguments as Java does', () => {
    expect(formatAndroid('%1$s: %2$d', ['Πα', 3])).toBe('Πα: 3');
    expect(formatAndroid('%2$s %1$s', ['a', 'b'])).toBe('b a');
    expect(formatAndroid('%d σκαλιά, %1$s', [4])).toBe('4 σκαλιά, 4');
    expect(formatAndroid('%s and %s', ['x', 'y'])).toBe('x and y');
    expect(formatAndroid('%1$+d / %1$+d / %1$+d', [5])).toBe('+5 / +5 / +5');
    expect(formatAndroid('%1$+d %2$+d', [-2, 0])).toBe('-2 +0');
    expect(formatAndroid('%1$s', [null])).toBe('null');
    expect(formatAndroid('%1$d', [12345678])).toBe('12345678');
    expect(formatAndroid('100%%', [])).toBe('100%');
  });

  it('throws where String.format throws', () => {
    expect(() => formatAndroid('%2$s', ['a'])).toThrow();
    expect(() => formatAndroid('%d', [1.5])).toThrow();
    expect(() => formatAndroid('%d', ['1'])).toThrow();
    expect(() => formatAndroid('%.2f', [1])).toThrow();
  });

  it('leaves a text without arguments as it is, as getString(id) does', () => {
    expect(androidString('100%% και %1$s')).toBe('100%% και %1$s');
    expect(androidString('100%%', [])).toBe('100%');
  });

  it('picks the plural quantity Android picks in Greek and English', () => {
    expect([0, 1, 2, 11, 21].map(pluralQuantity)).toEqual(['other', 'one', 'other', 'other', 'other']);
  });
});
