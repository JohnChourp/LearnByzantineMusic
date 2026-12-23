import fixture from '../fixtures/modes-scales.json';
import { MODES } from '../music/mode';
import type { ModeLadder } from '../music/mode-ladder';
import { parsePhthong } from '../music/phthong';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  DIATONIC,
  ENHARMONIC,
  ENHARMONIC_VARYS,
  frequenciesTopToBottom,
  HARD_CHROMATIC,
  LADDER_OCTAVES,
  LOW_OCTAVE,
  type ModeScaleDefinition,
  SCALE_BY_MODE,
  singleOctavePhthongs,
  SOFT_CHROMATIC,
} from './scales';

/** `EightModeScaleDefinitionsTest`, `ModeScaleFrequenciesTest`, `ModeLadderTest`, `NearestRungFirstTest`. */
describe('the eight modes’ scales against the Kotlin fixtures', () => {
  const data = fixture.data;
  const SCALES: Record<string, ModeScaleDefinition> = {
    DIATONIC,
    SOFT_CHROMATIC,
    HARD_CHROMATIC,
    ENHARMONIC,
    ENHARMONIC_VARYS,
  };
  const steps = (ladder: ModeLadder): unknown[] =>
    ladder.steps.map((s) => [s.phthong.label, s.moriaFromNi, s.frequencyHz]);
  const orNull = <T>(f: () => T): T | null => {
    try {
      return f();
    } catch {
      return null;
    }
  };

  it('defines the same five scales and the same mode → scale table', () => {
    expect(fixtureMismatches([LOW_OCTAVE, LADDER_OCTAVES], [data.lowOctave, data.octaves])).toEqual([]);
    const actual = Object.entries(SCALES).map(([name, scale]) => ({
      name,
      genus: scale.genus,
      base: scale.base,
      basePhthong: scale.basePhthong,
      intervals: scale.intervals,
      upperBase: scale.upperBase,
      singleOctavePhthongs: singleOctavePhthongs(scale.base),
      intervalSummary: scale.intervalSummary(),
      ascendingPhthongs: [1, 2, 3].map((o) => scale.ascendingPhthongs(o)),
      referenceMoriaFromBottom: [1, 2, 3].map((o) =>
        ['Νη', 'Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω'].map((l) => [l, orNull(() => scale.referenceMoriaFromBottom(l, o))]),
      ),
    }));
    expect(fixtureMismatches(actual, data.scales)).toEqual([]);
    const nameOf = (scale: ModeScaleDefinition): string => Object.entries(SCALES).find(([, s]) => s === scale)![0];
    expect(
      fixtureMismatches(
        MODES.map((m) => [m.key, nameOf(SCALE_BY_MODE[m.name])]),
        data.scaleByMode,
      ),
    ).toEqual([]);
  });

  it('builds all 125 scale × transposition ladders to the same μόρια and Hz', () => {
    expect(data.ladders).toHaveLength(125);
    const actual = data.ladders.map((l) => {
      const scale = SCALES[l.scale];
      return {
        scale: l.scale,
        baseShift: l.baseShift,
        steps: steps(scale.ladder(LADDER_OCTAVES, parsePhthong('Νη')!, l.baseShift)),
        topToBottom: frequenciesTopToBottom(
          scale.repeatedIntervals(LADDER_OCTAVES),
          scale.referenceMoriaFromBottom('Νη', LADDER_OCTAVES),
          l.baseShift,
        ),
      };
    });
    expect(fixtureMismatches(actual, data.ladders)).toEqual([]);
  });

  it('builds shorter ladders from other references and octaves, refusing the same ones', () => {
    const actual = data.otherLadders.map((l) => ({
      ...l,
      steps: orNull(() => steps(SCALES[l.scale].ladder(l.octaves, parsePhthong(l.reference)!, 7, l.lowestOctave))),
    }));
    expect(fixtureMismatches(actual, data.otherLadders)).toEqual([]);
  });
});
