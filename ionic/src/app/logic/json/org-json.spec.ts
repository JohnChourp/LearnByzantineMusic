import { decodePracticeLog } from '../practice/practice-log-codec';

import { javaParseDouble, optInt, parseOrgJson } from './org-json';

/**
 * What Android's `org.json` does and the JVM's `org.json:json` (the fixtures' exporter) does not, so no
 * fixture can show it: `JSONTokener` skips a leading byte-order mark, and `optInt` reads text with
 * `Double.parseDouble` and casts it to `int` (libcore `JSON.toInteger`).
 */
describe('org.json as Android reads it', () => {
  it('reads text numbers the way Double.parseDouble does, cast to int', () => {
    const cases: [string, number][] = [
      ['3', 3],
      [' 3', 3],
      ['\t4\n', 4],
      ['+5', 5],
      ['.5', 0],
      ['5.', 5],
      ['5d', 5],
      ['7.9f', 7],
      ['-2.5', -2],
      ['1e1', 10],
      ['2.5E-1', 0],
      ['NaN', 0],
      ['-Infinity', -(2 ** 31)],
      ['1e10', 2 ** 31 - 1],
      ['0x1p3', 8],
      ['0x.8p1', 1],
      ['-0x10P0', -16],
    ];
    const actual = cases.map(([text]) => [text, optInt({ value: text }, 'value', -1)]);
    expect(actual).toEqual(cases);
  });

  it('keeps the fallback for text Java cannot read as a number', () => {
    for (const text of ['', ' ', 'x', '1_0', '1,5', '0x10', 'Infinityd', '--1', '1e', '.', 'e5', 'nan', '١']) {
      expect(javaParseDouble(text), text).toBeNull();
      expect(optInt({ value: text }, 'value', -1), text).toBe(-1);
    }
  });

  it('casts numbers to int, truncating and saturating', () => {
    const cases: [number, number][] = [
      [2.9, 2],
      [-2.9, -2],
      [3e9, 2 ** 31 - 1],
      [-3e9, -(2 ** 31)],
    ];
    expect(cases.map(([value]) => [value, optInt({ value }, 'value', -1)])).toEqual(cases);
    expect(optInt({ value: true }, 'value', -1)).toBe(-1);
    expect(optInt({}, 'value', -1)).toBe(-1);
  });

  it('skips one leading byte-order mark, as JSONTokener does', () => {
    expect(parseOrgJson('﻿{"a":1}')).toEqual({ a: 1 });
    expect(() => parseOrgJson('﻿﻿{"a":1}')).toThrow();
    const log = decodePracticeLog('﻿{"schemaVersion":1,"days":[{"date":"2026-09-20","sessions":"+2","minutes":" 5"}]}');
    expect([...log.days]).toEqual([['2026-09-20', { sessions: 2, minutes: 5 }]]);
  });
});
