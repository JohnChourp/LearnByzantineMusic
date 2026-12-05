import { fastOutSlowIn } from './fast-out-slow-in';

describe('fastOutSlowIn', () => {
  it('starts at 0, ends at 1 and never goes back', () => {
    expect(fastOutSlowIn(0)).toBe(0);
    expect(fastOutSlowIn(1)).toBe(1);
    let last = 0;
    for (let t = 0.05; t < 1; t += 0.05) {
      const v = fastOutSlowIn(t);
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('is ahead of a straight line at the middle, as cubic-bezier(0.4, 0, 0.2, 1)', () => {
    // The curve's own value at x = 0.5 is about 0.774.
    expect(fastOutSlowIn(0.5)).toBeCloseTo(0.774, 2);
  });
});
