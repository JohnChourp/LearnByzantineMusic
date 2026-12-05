import { fastOutSlowIn, fastOutSlowInInverse, revealSchedule } from './fast-out-slow-in';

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

describe('revealSchedule', () => {
  it('reads the curve backwards', () => {
    for (const share of [0.1, 1 / 3, 0.5, 0.9])
      expect(fastOutSlowIn(fastOutSlowInInverse(share))).toBeCloseTo(share, 4);
  });

  it('shows the «=» and the first parts early, as the eased native progress does, and ends at the total', () => {
    const { equalsMs, parts } = revealSchedule(600, 2);
    // ⅓ of the way is reached well before ⅓ of the time.
    expect(equalsMs).toBeLessThan(200);
    expect(parts[0]).toEqual({ delayMs: 0, durationMs: parts[1].delayMs });
    expect(parts[1].delayMs).toBeLessThan(300);
    expect(parts[1].delayMs + parts[1].durationMs).toBe(600);
  });
});
