import { fixtureMismatches, ulpDistance } from './fixture-match';

describe('fixtureMismatches', () => {
  it('measures ulps across zero and between neighbours', () => {
    expect(ulpDistance(1, 1)).toBe(0);
    expect(ulpDistance(1, 1 + Number.EPSILON)).toBe(1);
    expect(ulpDistance(-0, 0)).toBe(0);
    expect(ulpDistance(Number.MIN_VALUE, -Number.MIN_VALUE)).toBe(2);
  });

  it('allows a few ulps on non-integers but nothing on integers, text or shape', () => {
    expect(fixtureMismatches([0.1 + 0.2, 'Νη', 3], [0.3, 'Νη', 3])).toEqual([]);
    expect(fixtureMismatches([0.1 + 0.2], [0.3], { maxUlp: 0 })).toHaveLength(1);
    expect(fixtureMismatches(0.04058582243687, 0.0405858224368671, { absolute: 1e-12 })).toEqual([]);
    expect(fixtureMismatches({ a: 4 }, { a: 5 })).toEqual(['$.a: 4 ≠ 5']);
    expect(fixtureMismatches(['Πα'], ['Πα΄'])).toEqual(['$[0]: "Πα" ≠ "Πα΄"']);
    expect(fixtureMismatches([1, 2], [1])).toEqual(['$: length 2 ≠ 1']);
    expect(fixtureMismatches({ a: 1 }, { a: 1, b: null })).toEqual(['$.b: undefined ≠ null']);
    expect(fixtureMismatches(0.5, 0.5 + 1e-9)).toHaveLength(1);
  });
});
