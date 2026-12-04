import fixture from '../fixtures/trainer-evaluators.json';
import type { LadderStep } from '../music/mode-ladder';
import { Phthong, type PhthongName } from '../music/phthong';
import { fixtureMismatches } from '../testing/fixture-match';

import { DEFAULT_MIN_STABLE_FRAMES, PitchGreeningEvaluator } from './pitch-greening-evaluator';
import { pitchMatch } from './pitch-table';
import { type PlannedNoteEvent } from './playback-planner';
import {
  DEFAULT_DURATION_TOLERANCE_RATIO,
  DEFAULT_MIN_DURATION_TOLERANCE_MILLIS,
  DEFAULT_ONSET_TOLERANCE_MILLIS,
  RHYTHM_COUNTDOWN_SECONDS,
  RhythmTimingEvaluator,
} from './rhythm-timing-evaluator';
import { DEFAULT_TRACE_WINDOW_MILLIS, PracticeCursor, VoiceTrace, inTunePhthong } from './trainer-helpers';
import { phthongRow, scaleOfKey, stepRow } from './trainer.testing';
import {
  SLOW_MEDIAN_MS,
  WaitModeEvaluator,
  isOnTarget,
  medianLockMillis,
  readTarget,
  waitModeStars,
} from './wait-mode-evaluator';

type Row = readonly unknown[];

/** The rung of [ladder] the fixture names by φθόγγος and octave: the same object, as the native data class equals. */
function stepOn(steps: readonly LadderStep[], row: Row): LadderStep {
  const step = steps.find((s) => s.phthong.equals(new Phthong(row[0] as PhthongName, Number(row[1]))));
  if (!step) {
    throw new Error(`no rung ${String(row)}`);
  }
  return step;
}

/** `PitchGreeningEvaluatorTest`, `RhythmTimingEvaluatorTest`, `WaitModeEvaluatorTest`, `WaitModeScoreTest`, … */
describe('the trainer evaluators against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the native defaults', () => {
    expect([
      DEFAULT_MIN_STABLE_FRAMES,
      DEFAULT_ONSET_TOLERANCE_MILLIS,
      DEFAULT_DURATION_TOLERANCE_RATIO,
      DEFAULT_MIN_DURATION_TOLERANCE_MILLIS,
      RHYTHM_COUNTDOWN_SECONDS,
      SLOW_MEDIAN_MS,
      DEFAULT_TRACE_WINDOW_MILLIS,
    ]).toEqual(data.defaults);
  });

  it('greens the voice check frame by frame as the native evaluator', () => {
    const runs = data.greening.map((run) => {
      const evaluator = new PitchGreeningEvaluator(run.targets as PhthongName[], run.tolerance, run.minStableFrames);
      const results = (run.frames as unknown[]).map((frame) => {
        if (frame === 'reset') {
          evaluator.reset();
          return 'reset';
        }
        const parts = frame as [PhthongName, number] | null;
        const result = evaluator.onFrame(parts && pitchMatch(parts[0], parts[1]));
        return result && [result.targetIndex, result.matched, result.sungPhthong];
      });
      return { ...run, results, end: [evaluator.currentTargetIndex, evaluator.isComplete, evaluator.currentTarget()] };
    });
    expect(fixtureMismatches(runs, data.greening)).toEqual([]);
  });

  it('judges the rhythm exercise frame by frame as the native evaluator', () => {
    const runs = data.rhythm.map((run) => {
      const plan: PlannedNoteEvent[] = (run.plan as Row[]).map(
        ([index, phthong, frequencyHz, startMillis, durationMillis]) => ({
          index: Number(index),
          phthong: phthong as PhthongName,
          frequencyHz: Number(frequencyHz),
          startMillis: Number(startMillis),
          durationMillis: Number(durationMillis),
        }),
      );
      const evaluator = new RhythmTimingEvaluator(plan, run.requirePitch);
      const verdict = (v: ReturnType<RhythmTimingEvaluator['finish']>) =>
        v && [v.noteIndex, v.matched, v.onsetErrorMillis, v.durationErrorMillis];
      const verdicts = (run.frames as Row[]).map(([t, voiced, pitch]) =>
        verdict(evaluator.onFrame(Number(t), Boolean(voiced), pitch as PhthongName | null)),
      );
      const finished = verdict(evaluator.finish(run.finishAt));
      const active = (run.active as Row[]).map(([t]) => [t, evaluator.activeNoteIndex(Number(t))]);
      return { ...run, verdicts, finish: finished, complete: evaluator.isComplete, active };
    });
    expect(fixtureMismatches(runs, data.rhythm)).toEqual([]);
  });

  it('waits on each note as the native «Παραλλαγή με αναμονή»', () => {
    const runs = data.wait.map((run) => {
      const ladder = scaleOfKey(run.scale as unknown[]).ladder;
      const targets = (run.targets as Row[]).map((row) => stepOn(ladder.steps, row));
      const evaluator = new WaitModeEvaluator(targets, ladder, run.tolerance);
      const results = (run.frames as unknown[]).map((frame) => {
        if (frame === 'skip') {
          return evaluator.skip();
        }
        const [frequency, at] = frame as [number | null, number];
        const f = evaluator.onFrame(frequency, at);
        return [
          f.targetIndex,
          f.reading && [
            phthongRow(f.reading.target.phthong),
            phthongRow(f.reading.nearest.phthong),
            f.reading.offsetMoria,
          ],
          f.onTarget,
          f.heldMillis,
          f.advanced,
        ];
      });
      const result = evaluator.result();
      return {
        ...run,
        targets: targets.map(stepRow),
        results,
        end: [
          evaluator.isComplete,
          evaluator.currentIndex,
          evaluator.skips,
          evaluator.cursor.index,
          evaluator.cursor.round,
        ],
        run: [
          result.noteCount,
          result.skips,
          result.lockMillis,
          medianLockMillis(result.lockMillis),
          waitModeStars(result),
        ],
      };
    });
    expect(fixtureMismatches(runs, data.wait, { absolute: 1e-9 })).toEqual([]);
  });

  it('reads a voice against a target and scores a run as the native code', () => {
    const readings = data.readings.map(([key, target, frequency]) => {
      const ladder = scaleOfKey(key as unknown[]).ladder;
      const step = stepOn(ladder.steps, target as Row);
      const reading = readTarget(step, ladder, Number(frequency));
      return [
        key,
        stepRow(step),
        frequency,
        reading && [stepRow(reading.nearest), reading.offsetMoria, isOnTarget(reading, 3), isOnTarget(reading, 1)],
      ];
    });
    expect(fixtureMismatches(readings, data.readings, { absolute: 1e-9 })).toEqual([]);
    expect(data.medians.map(([lock]) => [lock, medianLockMillis(lock as number[])])).toEqual(data.medians);
    const stars = data.stars.map(([noteCount, skips, lockMillis]) => [
      noteCount,
      skips,
      lockMillis,
      waitModeStars({ noteCount: Number(noteCount), skips: Number(skips), lockMillis: lockMillis as number[] }),
    ]);
    expect(stars).toEqual(data.stars);
  });

  it('moves the practice cursor and keeps the voice trace as the native helpers', () => {
    const scripts = data.cursor.map(([count]) => {
      let cursor = PracticeCursor.start(Number(count));
      return [
        count,
        ...Array.from({ length: 8 }, () => {
          cursor = cursor.advance();
          return [cursor.index, cursor.round, cursor.current, cursor.isOnLastNote];
        }),
      ];
    });
    expect(scripts).toEqual(data.cursor);
    const at = data.cursorAt.map(([count, round, index]) => {
      try {
        const cursor = PracticeCursor.start(Number(count)).at(Number(round), Number(index));
        return [count, round, index, [cursor.index, cursor.round]];
      } catch {
        return [count, round, index, null];
      }
    });
    expect(at).toEqual(data.cursorAt);

    const trace = new VoiceTrace();
    const steps = data.trace.map(([time, offset]) => {
      trace.add(Number(time), offset as number | null);
      return [time, offset, trace.points().map((p) => [p.x, p.offsetMoria])];
    });
    expect(fixtureMismatches(steps, data.trace, { maxUlp: 0 })).toEqual([]);
    const short = new VoiceTrace(7);
    const shortSteps = data.shortTrace.map(([time]) => {
      short.add(Number(time), Number(time) / 2);
      return [time, short.points().map((p) => [p.x, p.offsetMoria])];
    });
    expect(fixtureMismatches(shortSteps, data.shortTrace, { maxUlp: 0 })).toEqual([]);
  });

  it('lets only an in-tune φθόγγος through the combined mode', () => {
    const combo = data.combo.map(([match, tolerance]) => {
      const parts = match as [PhthongName, number, number] | null;
      return [match, tolerance, inTunePhthong(parts && pitchMatch(parts[0], parts[1], parts[2]), Number(tolerance))];
    });
    expect(fixtureMismatches(combo, data.combo)).toEqual([]);
  });
});
