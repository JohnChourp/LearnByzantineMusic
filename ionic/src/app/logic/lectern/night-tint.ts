/**
 * The reader's night tint, from the native `LecternNightTint` (ClickUp 1amndjntq9e, PR 4): the page dark and the ink
 * light, so a lit phone in a dim church does not glare.
 *
 * Not a plain inversion, which would turn the red signs cyan: the lightness is inverted and the hue turned half a
 * circle back, so red stays red. The ink is then dimmed a little and warmed, as full white on black is its own glare.
 */
const DIM = [0.9, 0.87, 0.8];

/** Invert, then turn the hue by 180°, without the offset of 1 that each row adds. */
const INVERT_KEEPING_HUE = [
  [0.574, -1.43, -0.144],
  [-0.426, -0.43, -0.144],
  [-0.426, -1.43, 0.856],
];

/** The 4 × 5 matrix of an SVG `feColorMatrix`, row by row: channels and offsets from 0 to 1. */
export const NIGHT_MATRIX: readonly (readonly number[])[] = [
  ...INVERT_KEEPING_HUE.map((row, i) => [...row.map((value) => value * DIM[i]), 0, DIM[i]]),
  [0, 0, 0, 1, 0],
];
