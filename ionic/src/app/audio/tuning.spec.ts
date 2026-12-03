import { frequencyHz, moriaFromNi, moriaToCents } from './tuning';

describe('tuning', () => {
  it('puts Νη at 220 Hz and the octave at 72 μόρια', () => {
    expect(frequencyHz(0)).toBe(220);
    expect(frequencyHz(72)).toBeCloseTo(440, 10);
    expect(frequencyHz(-72)).toBeCloseTo(110, 10);
  });

  it('round-trips μόρια through frequency', () => {
    for (const m of [-12, -1, 0, 7, 12, 30, 42.5]) {
      expect(moriaFromNi(frequencyHz(m))).toBeCloseTo(m, 9);
    }
  });

  it('gives one μόριο as 1200/72 cents', () => {
    expect(moriaToCents(1)).toBeCloseTo(1200 / 72, 12);
  });
});
