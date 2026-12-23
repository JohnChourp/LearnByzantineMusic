import { modeOf } from '../music/mode';

import { indexForY, rungsOf } from './eight-modes';
import {
  KEY_END_PX,
  KEY_GAP_COLUMN_PX,
  KEY_MIN_GAP_PX,
  KEY_PX_PER_MORIA,
  defaultOctave,
  gapLabelTops,
  keyBands,
  keyCentres,
  keyboardHeight,
  keyboardOctaves,
  onKeys,
} from './mode-keyboard';
import { modeLadder, scaleOf } from './scales';

describe('the «Πληκτρολόγιο» geometry (ClickUp 869f4tqcn)', () => {
  it('splits a three-octave ladder into its octaves, top → bottom, between the φθόγγοι its scale is built from', () => {
    const scale = scaleOf(modeOf('first'));
    const ladder = modeLadder(scale, 0);
    const octaves = keyboardOctaves(rungsOf(ladder, scale.base));

    expect(octaves).toEqual([
      { from: 0, to: 7 },
      { from: 7, to: 14 },
      { from: 14, to: 21 },
    ]);
    expect(defaultOctave(octaves.length)).toBe(1);
    // Πα of the next octave up, down to the mode's own Πα (the octave marks stripped).
    expect(ladder.labels.slice(7, 15).map((label) => label.replace(/\u0384/g, ''))).toEqual([
      'Πα',
      'Νη',
      'Ζω',
      'Κε',
      'Δι',
      'Γα',
      'Βου',
      'Πα',
    ]);
  });

  it('has no octave without two ends, and starts on the first of two', () => {
    expect(keyboardOctaves(new Set([4]))).toEqual([]);
    expect(keyboardOctaves(new Set([9, 2]))).toEqual([{ from: 2, to: 9 }]);
    expect(defaultOctave(0)).toBe(0);
    expect(defaultOctave(2)).toBe(0);
  });

  it('spaces the keys by the μόρια, never closer than a finger needs', () => {
    expect(keyCentres([12, 8, 4])).toEqual([
      KEY_END_PX,
      KEY_END_PX + 12 * KEY_PX_PER_MORIA,
      KEY_END_PX + 12 * KEY_PX_PER_MORIA + 8 * KEY_PX_PER_MORIA,
      KEY_END_PX + 12 * KEY_PX_PER_MORIA + 8 * KEY_PX_PER_MORIA + KEY_MIN_GAP_PX,
    ]);
    expect(keyboardHeight([])).toBe(0);
  });

  it('gives every key a band that touches the next, so the key under a finger is the one that sounds', () => {
    const centres = keyCentres([12, 8, 10, 12, 12, 8, 10]);
    const height = keyboardHeight(centres);
    const bands = keyBands(centres);

    expect(bands[0].top).toBe(0);
    expect(bands[bands.length - 1].top + bands[bands.length - 1].height).toBe(height);
    bands.slice(1).forEach((band, i) => expect(band.top).toBeCloseTo(bands[i].top + bands[i].height));
    bands.forEach((band, i) => {
      expect(band.height).toBeGreaterThanOrEqual(KEY_MIN_GAP_PX);
      expect(indexForY(band.top + 1, centres, height)).toBe(i);
      expect(indexForY(band.top + band.height - 1, centres, height)).toBe(i);
    });
    expect(gapLabelTops(centres)).toEqual(bands.slice(1).map((band) => band.top));
  });

  it('takes a touch on the keys, not in the μόρια column beside them or past either side', () => {
    expect(onKeys(0, 400)).toBe(true);
    expect(onKeys(400 - KEY_GAP_COLUMN_PX, 400)).toBe(true);
    expect(onKeys(400 - KEY_GAP_COLUMN_PX + 1, 400)).toBe(false);
    expect(onKeys(-1, 400)).toBe(false);
  });
});
