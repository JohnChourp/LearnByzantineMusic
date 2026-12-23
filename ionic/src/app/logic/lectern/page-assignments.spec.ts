import { isonBase } from '../modes/ison-drone';
import { modeLadder } from '../modes/scales';
import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../music/base-shift';
import { MODES, modeOf } from '../music/mode';
import { Phthong } from '../music/phthong';

import {
  type PageAssignment,
  assign,
  chooseIson,
  chooseMode,
  chooseShift,
  clearPage,
  holdingOn,
  isSetOn,
  isonOfPage,
  normalizedChoice,
} from './page-assignments';

/** From the native `PageAssignmentsTest` (ClickUp 1amndjntq9e, PR 5). */
describe('the page → ήχος map', () => {
  const page = (pageIndex: number, key: string, baseShiftMoria = 0, isonChoice: Phthong | null = null) =>
    ({ pageIndex, mode: modeOf(key), baseShiftMoria, isonChoice }) satisfies PageAssignment;
  const first = page(0, 'first');
  const plagalFirst = page(4, 'plagal_first', -3);
  const varys = page(9, 'varys', 5, new Phthong('DI'));
  const book = [first, plagalFirst, varys];

  it('a page uses the most recent assignment at or before it, whatever order the list is in', () => {
    const pages = [0, 1, 3, 4, 5, 8, 9, 10, 500];
    const expected = [first, first, first, plagalFirst, plagalFirst, plagalFirst, varys, varys, varys];
    expect(pages.map((at) => holdingOn(book, at))).toEqual(expected);
    expect(pages.map((at) => holdingOn([...book].reverse(), at))).toEqual(expected);
  });

  it('a page before the first assignment has none, and neither has an empty map', () => {
    const fromFour = [plagalFirst];
    expect([0, 3, 4].map((at) => holdingOn(fromFour, at))).toEqual([null, null, plagalFirst]);
    expect(holdingOn([], 0)).toBeNull();
  });

  it('assigning replaces that page only and keeps the list sorted', () => {
    expect(assign(book, page(4, 'second', 1))).toEqual([first, page(4, 'second', 1), varys]);
    expect(assign(book, page(6, 'third')).map((one) => one.pageIndex)).toEqual([0, 4, 6, 9]);
  });

  it('clearing a page makes it follow the pages before it again', () => {
    const cleared = clearPage(book, 4);
    expect([4, 8, 9].map((at) => holdingOn(cleared, at))).toEqual([first, first, varys]);
    expect([isSetOn(cleared, 4), isSetOn(book, 4), isSetOn(book, 5)]).toEqual([false, true, false]);
    expect(clearPage(book, 5)).toEqual(book);
  });

  it('a new ήχος starts on its base at the shift the user keeps for it, inside the range', () => {
    const chosen = chooseMode(book, 6, modeOf('second'), 7);
    expect([5, 6, 8, 9].map((at) => holdingOn(chosen, at))).toEqual([
      plagalFirst,
      page(6, 'second', 7),
      page(6, 'second', 7),
      varys,
    ]);
    expect(chooseMode([], 0, modeOf('first'), BASE_SHIFT_MAX_MORIA + 40)).toEqual([
      page(0, 'first', BASE_SHIFT_MAX_MORIA),
    ]);
  });

  it('choosing the ήχος that already holds keeps its shift and φθόγγος on this page', () => {
    expect(holdingOn(chooseMode(book, 11, modeOf('varys'), -12), 11)).toEqual({ ...varys, pageIndex: 11 });
  });

  it('moving the shift on a later page starts a new setting there and leaves the earlier pages alone', () => {
    const moved = chooseShift(book, 7, 2);
    expect([6, 7].map((at) => holdingOn(moved, at))).toEqual([plagalFirst, page(7, 'plagal_first', 2)]);
    expect(holdingOn(chooseShift(book, 7, -99), 7)?.baseShiftMoria).toBe(BASE_SHIFT_MIN_MORIA);
    expect(chooseShift([], 0, 3)).toEqual([]);
  });

  it('the ison φθόγγος is kept only when the ladder holds it, and the base is no choice', () => {
    const chosen = (choice: Phthong | null) => holdingOn(chooseIson(book, 4, choice), 4);
    expect(chosen(new Phthong('PA'))?.isonChoice).toEqual(new Phthong('PA'));
    expect(chosen(new Phthong('KE'))?.isonChoice).toBeNull();
    expect(chosen(new Phthong('PA', 5))).toEqual({ ...plagalFirst, isonChoice: null });
    expect(chooseIson([], 0, new Phthong('PA'))).toEqual([]);
  });

  it('a φθόγγος in an octave the ήχος does not offer is kept in the one it does', () => {
    // Until its base moved from Ζω to Γα, Βαρύς offered Νη΄ and Πα΄.
    const kept = (phthong: Phthong) => normalizedChoice(modeOf('varys'), 0, phthong);
    expect(kept(new Phthong('NI', 1))).toEqual(new Phthong('NI'));
    expect(kept(new Phthong('PA', 1))).toEqual(new Phthong('PA'));
    expect(kept(new Phthong('GA', 1))).toBeNull();
    // Until 2026-12-23 Πλ. Β΄ had Ζω among its dominants, above the base, and Β΄ offered the upper Νη.
    expect(normalizedChoice(modeOf('plagal_second'), 0, new Phthong('ZO'))).toEqual(new Phthong('ZO', -1));
    expect(normalizedChoice(modeOf('second'), 0, new Phthong('NI', 1))).toEqual(new Phthong('NI'));
    for (const mode of MODES) {
      for (const { phthong } of modeLadder(mode, 0).steps) {
        const once = normalizedChoice(mode, 0, phthong);
        expect(once?.name ?? isonBase(mode).name, `${mode.key} ${phthong.label}`).toBe(phthong.name);
        expect(normalizedChoice(mode, 0, once), `${mode.key} ${phthong.label}`).toEqual(once);
      }
    }
  });

  it('the voice’s global shift is added where the ison is built, inside the range', () => {
    expect(isonOfPage(varys, 4)).toEqual({ mode: modeOf('varys'), baseShiftMoria: 9, choice: new Phthong('DI') });
    expect(isonOfPage(varys, 400).baseShiftMoria).toBe(BASE_SHIFT_MAX_MORIA);
  });
});
