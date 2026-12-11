import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../music/base-shift';
import { MODES, modeOf } from '../music/mode';
import { Phthong } from '../music/phthong';

import type { PageAssignment } from './page-assignments';
import { MAX_PAGE_INDEX, decodePages, encodePages } from './pages-codec';

/** From the native `LecternPagesCodecTest` (ClickUp 1amndjntq9e, PR 5). */
describe('the stored page → ήχος map', () => {
  const page = (pageIndex: number, key: string, baseShiftMoria = 0, isonChoice: Phthong | null = null) =>
    ({ pageIndex, mode: modeOf(key), baseShiftMoria, isonChoice }) satisfies PageAssignment;
  const map = [
    page(0, 'first'),
    page(4, 'plagal_first', -3, new Phthong('PA')),
    page(12, 'plagal_second', BASE_SHIFT_MAX_MORIA, new Phthong('ZO')),
    page(MAX_PAGE_INDEX, 'varys', BASE_SHIFT_MIN_MORIA),
  ];

  it('what is written reads back exactly, every ήχος included', () => {
    expect(decodePages(encodePages(map))).toEqual(map);
    for (const mode of MODES) expect(decodePages(encodePages([page(3, mode.key, 2)]))).toEqual([page(3, mode.key, 2)]);
    expect(decodePages(null)).toEqual([]);
    expect(decodePages(encodePages([]))).toEqual([]);
  });

  it('the text is the native app’s, whatever order it was given in', () => {
    expect(encodePages([map[1], map[0]])).toBe(
      '{"schemaVersion":1,"assignments":[{"pageIndex":0,"mode":"first","shiftMoria":0},' +
        '{"pageIndex":4,"mode":"plagal_first","shiftMoria":-3,"ison":{"phthong":"PA","octave":0}}]}',
    );
  });

  it('a newer version is left alone, not read as damage', () => {
    expect(decodePages(encodePages(map).replace('"schemaVersion":1', '"schemaVersion":2'))).toBe('newer');
  });

  it('a value without a usable version is not one of ours', () => {
    const versions = ['0', '-1', '"1"', '1.5', 'null'].map((version) =>
      encodePages(map).replace('"schemaVersion":1', `"schemaVersion":${version}`),
    );
    const others = ['', 'not json', '[]', '{}', '{"schemaVersion":1}', '{"schemaVersion":1,"assignments":{}}'];
    for (const text of [...versions, ...others]) expect(decodePages(text), text).toBe('unreadable');
  });

  it('one damaged entry refuses the whole map rather than half of it', () => {
    const damaged = [
      '{"pageIndex":-1,"mode":"first","shiftMoria":0}',
      `{"pageIndex":${MAX_PAGE_INDEX + 1},"mode":"first","shiftMoria":0}`,
      '{"pageIndex":"3","mode":"first","shiftMoria":0}',
      '{"pageIndex":3,"mode":"ninth","shiftMoria":0}',
      '{"pageIndex":3,"mode":"first"}',
      '{"pageIndex":3,"mode":"first","shiftMoria":1.5}',
      '{"pageIndex":3,"mode":"first","shiftMoria":0,"ison":"PA"}',
      '{"pageIndex":3,"mode":"first","shiftMoria":0,"ison":{"phthong":"XX","octave":0}}',
      '{"pageIndex":3,"mode":"first","shiftMoria":0,"ison":{"phthong":"PA"}}',
      '7',
      // A page set twice.
      '{"pageIndex":0,"mode":"second","shiftMoria":0}',
    ];
    for (const entry of damaged) {
      const text = `{"schemaVersion":1,"assignments":[{"pageIndex":0,"mode":"first","shiftMoria":0},${entry}]}`;
      expect(decodePages(text), entry).toBe('unreadable');
    }
  });

  it('reading gives the app’s own view: the shift in range, and the base for itself or an unknown φθόγγος', () => {
    const stored =
      '{"schemaVersion":1,"assignments":[' +
      '{"pageIndex":5,"mode":"second","shiftMoria":400,"ison":{"phthong":"DI","octave":0}},' +
      '{"pageIndex":1,"mode":"plagal_first","shiftMoria":-400,"ison":{"phthong":"PA","octave":7}},' +
      '{"pageIndex":3,"mode":"third","shiftMoria":0,"ison":null}]}';
    expect(decodePages(stored)).toEqual([
      page(1, 'plagal_first', BASE_SHIFT_MIN_MORIA),
      page(3, 'third'),
      page(5, 'second', BASE_SHIFT_MAX_MORIA),
    ]);
  });
});
