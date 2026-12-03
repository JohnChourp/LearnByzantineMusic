import fixture from '../fixtures/music-modes.json';
import { scaleOf } from '../modes/scales';

import {
  BASE_SHIFT_DEFAULT_MORIA,
  BASE_SHIFT_MAX_MORIA,
  BASE_SHIFT_MIN_MORIA,
  clampBaseShift,
  combinedBaseShift,
} from './base-shift';
import * as profile from './intonation-profile';
import { MODES, modeFromKey, modeOfToneIndex } from './mode';

/** `ModeTest`, `BaseShiftRangeTest`, `IntonationProfileTest`, `OneToleranceOnEveryScreenTest`. */
describe('modes, base shift and intonation against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the eight modes, their frozen keys and folders, and their scales', () => {
    expect(MODES.map((m) => ({ ...m, genus: scaleOf(m).genus }))).toEqual(data.modes);
    expect(data.fromKey.map(([key]) => [key, modeFromKey(key)?.name ?? null])).toEqual(data.fromKey);
    expect(data.ofToneIndex.map(([index]) => [index, modeOfToneIndex(index as number).name])).toEqual(data.ofToneIndex);
  });

  it('clamps and combines the «Μεταφορά βάσης» the same way', () => {
    const shift = data.baseShift;
    expect([BASE_SHIFT_MIN_MORIA, BASE_SHIFT_MAX_MORIA, BASE_SHIFT_DEFAULT_MORIA]).toEqual([
      shift.MIN_MORIA,
      shift.MAX_MORIA,
      shift.DEFAULT_MORIA,
    ]);
    expect(shift.clamp.map(([m]) => [m, clampBaseShift(m)])).toEqual(shift.clamp);
    expect(shift.combined.map(([a, b]) => [a, b, combinedBaseShift(a, b)])).toEqual(shift.combined);
  });

  it('keeps one intonation profile with the same tolerances and conversions', () => {
    const into = data.intonation;
    const constants = Object.fromEntries(
      Object.keys(into.constants).map((k) => [k, profile[k as keyof typeof profile]]),
    );
    expect(constants).toEqual(into.constants);
    expect(into.waitTolerance.map(([l]) => [l, profile.waitTolerance(l)])).toEqual(into.waitTolerance);
    expect(
      into.nextWaitLevel.map(([l, skipless]) => [l, skipless, profile.nextWaitLevel(l as number, skipless as boolean)]),
    ).toEqual(into.nextWaitLevel);
    expect(into.isInTune.map(([d, t]) => [d, t, profile.isInTune(d as number, t as number)])).toEqual(into.isInTune);
    expect(into.samplesIn.map(([ms, rate]) => [ms, rate, profile.samplesIn(ms, rate)])).toEqual(into.samplesIn);
    expect(into.framesIn.map(([ms, hop]) => [ms, hop, profile.framesIn(ms, hop)])).toEqual(into.framesIn);
  });
});
