import { turnForSwipe, turnForTap, turnedPage } from './page-turns';

/** The native `LecternPageTurnsTest` (ClickUp 1amndjntq9e, PR 4); its keys are in `LecternKeysTest.kt`. */
describe('the turns of a page', () => {
  it('read a tap: the left third back, the right third on, the middle the bars', () => {
    expect([0, 299, 300, 450, 600, 601, 900].map((x) => turnForTap(x, 900))).toEqual([
      -1,
      -1,
      'bars',
      'bars',
      'bars',
      1,
      1,
    ]);
    // A page not laid out yet turns nothing.
    expect(turnForTap(10, 0)).toBe('bars');
  });

  it('read a swipe: right to left is on, and a short drag turns nothing', () => {
    expect([-56, -300, 56, 300, -55, 55, 0].map((x) => turnForSwipe(x, 0))).toEqual([1, 1, -1, -1, null, null, null]);
  });

  it('leave a drag that goes more up or down than sideways', () => {
    expect([turnForSwipe(-70, -300), turnForSwipe(100, 200), turnForSwipe(-60, 60)]).toEqual([null, null, null]);
    expect([turnForSwipe(-100, 60), turnForSwipe(100, -99)]).toEqual([1, -1]);
  });

  it('stop at the first and the last page', () => {
    expect(turnedPage(0, 1, 10)).toBe(1);
    expect(turnedPage(0, -1, 10)).toBe(0);
    expect(turnedPage(9, 1, 10)).toBe(9);
    expect(turnedPage(9, -1, 10)).toBe(8);
    expect(turnedPage(0, 1, 1)).toBe(0);
    expect(turnedPage(3, 1, 0)).toBe(0);
  });
});
