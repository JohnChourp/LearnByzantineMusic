import { NIGHT_MATRIX } from './night-tint';

/** What the tint makes of an opaque colour, 0–255, clamped as the browser clamps it. */
function tinted(...colour: [number, number, number]): number[] {
  return NIGHT_MATRIX.slice(0, 3).map((row) => {
    const value = colour.reduce((sum, channel, i) => sum + row[i] * channel, row[4] * 255);
    return Math.min(Math.max(Math.round(value), 0), 255);
  });
}

/** The native `LecternNightTintTest` (ClickUp 1amndjntq9e, PR 4). */
describe('the night tint', () => {
  it('leaves the transparency alone', () => {
    expect(NIGHT_MATRIX.map((row) => row.length)).toEqual([5, 5, 5, 5]);
    expect(NIGHT_MATRIX.map((row) => row[3])).toEqual([0, 0, 0, 1]);
    expect(NIGHT_MATRIX[3]).toEqual([0, 0, 0, 1, 0]);
  });

  it('turns white paper black, and black ink light and warm rather than full white', () => {
    expect(tinted(255, 255, 255)).toEqual([0, 0, 0]);
    const [red, green, blue] = tinted(0, 0, 0);
    expect(blue).toBeGreaterThanOrEqual(190);
    expect(red).toBeLessThan(255);
    expect(red >= green && green >= blue).toBe(true);
  });

  it('keeps red ink red, where a plain inversion makes it cyan', () => {
    const [red, green, blue] = tinted(200, 30, 30);
    expect(red).toBeGreaterThan(green + 60);
    expect(red).toBeGreaterThan(blue + 60);
  });

  it('turns lighter tones darker, in order', () => {
    const greys = Array.from({ length: 18 }, (_, i) => tinted(i * 15, i * 15, i * 15)[0]);
    expect(greys).toEqual([...greys].sort((a, b) => b - a));
  });
});
