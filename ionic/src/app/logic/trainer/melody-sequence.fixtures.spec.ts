import fixture from '../fixtures/trainer-sequence.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  DEFAULT_BPM,
  LENGTH_STEP_BEATS,
  MAX_BPM,
  MAX_LENGTH_BEATS,
  MAX_NOTES,
  MIN_BPM,
  MIN_LENGTH_BEATS,
  MelodySequence,
  MelodyTempo,
  clampBpm,
} from './melody-sequence';
import {
  type PlannedNoteEvent,
  guideGain,
  planMelody,
  planRound,
  roundLength,
  totalDurationMillis,
} from './playback-planner';
import { TIMING_RULES_HELP, beatsLabel } from './trainer-helpers';
import { trainerNote } from './trainer-note';
import { noteOf, noteRow, scaleOfKey } from './trainer.testing';

function events(plan: readonly PlannedNoteEvent[]): unknown[] {
  return plan.map((e) => [e.index, e.phthong, e.frequencyHz, e.startMillis, e.durationMillis]);
}

/** `MelodySequence*Test`, `MelodyTempoTest`, `MelodyPlaybackPlannerTest`, `BeatsLabelTest`, `TimingRulesHelpTest`. */
describe('the melody sequence and its playback plan against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the input rules and the tempo range', () => {
    expect([MIN_LENGTH_BEATS, MAX_LENGTH_BEATS, LENGTH_STEP_BEATS, MAX_NOTES]).toEqual(data.limits);
    const canAdd = data.canAddNote.map(([size]) => [
      size,
      new MelodySequence(Array.from({ length: Number(size) }, () => trainerNote('NI'))).canAddNote(),
    ]);
    expect(canAdd).toEqual(data.canAddNote);
    expect([MIN_BPM, MAX_BPM, DEFAULT_BPM]).toEqual(data.tempo);
    const clamped = data.clampBpm.map(([bpm]) => [bpm, clampBpm(bpm), new MelodyTempo(bpm).millisPerBeat]);
    expect(fixtureMismatches(clamped, data.clampBpm)).toEqual([]);
    const millis = data.beatsToMillis.map(([bpm, ticks]) => [bpm, ticks, new MelodyTempo(bpm).beatsToMillis(ticks)]);
    expect(fixtureMismatches(millis, data.beatsToMillis)).toEqual([]);
    expect([0, 1, 2, 3, 4, 5].map(guideGain)).toEqual(data.guideGain);
  });

  it('times, checks, normalises and plans every melody as the native sequence does', () => {
    const cases = data.cases.map((c) => {
      const notes = (c.notes as unknown[][]).map(noteOf);
      const sequence = new MelodySequence(notes);
      const tempo = MelodyTempo.of(c.bpm);
      const scale = scaleOfKey(c.scale);
      const frequencyOf = scale.frequencyHz.bind(scale);
      const indices = Array.from({ length: notes.length + 2 }, (_, i) => i - 1);
      return {
        notes: notes.map(noteRow),
        bpm: tempo.beatsPerMinute,
        scale: c.scale,
        durations: sequence.durations(),
        total: sequence.total(),
        problems: sequence.problems().map((p) => [p.noteIndex, p.sign.name, p.reason]),
        isValid: sequence.isValid,
        canToggleGorgon: indices.map((i) => sequence.canToggleGorgon(i)),
        canChangeLength: indices.map((i) => sequence.canChangeLength(i)),
        normalised: sequence.normalised().notes.map(noteRow),
        roundLength: roundLength(sequence),
        plan: events(planMelody(sequence, tempo)),
        scalePlan: events(planMelody(sequence, tempo, frequencyOf)),
        totalMillis: totalDurationMillis(planMelody(sequence, tempo)),
        rounds: [0, 1, 2, 7].map((round) => {
          const planned = planRound(sequence, tempo, round, frequencyOf);
          return [
            planned.index,
            planned.startMillis,
            planned.melodyEndMillis,
            planned.endMillis,
            planned.guideGain,
            events(planned.notes),
            planned.ticks.map((t) => [t.startMillis, t.downbeat]),
          ];
        }),
      };
    });
    expect(fixtureMismatches(cases, data.cases)).toEqual([]);
  });

  it('prints lengths and the timing rules as the native help does', () => {
    const labels = data.labels.map(([ticks]) => [
      ticks,
      beatsLabel(Number(ticks), ','),
      beatsLabel(Number(ticks), '.'),
    ]);
    expect(labels).toEqual(data.labels);
    const rules = TIMING_RULES_HELP;
    expect([rules.defaultLength, rules.gorgonNote, rules.gorgonTakes, rules.klasmaAdds]).toEqual(data.timingRules);
  });
});
