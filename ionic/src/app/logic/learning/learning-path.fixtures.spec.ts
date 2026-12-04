import fixture from '../fixtures/learning-path.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  LEARNING_PATH_STEP_IDS,
  completedStepCount,
  isLearningPathStep,
  learningStepPosition,
  nextLearningStepId,
} from './learning-path';

/** `LearningPathTest`: the steps, their positions, and the progress for every set of finished steps. */
describe('the learning path against the Kotlin fixtures', () => {
  it('keeps the steps in order and finds each one', () => {
    expect(fixtureMismatches(LEARNING_PATH_STEP_IDS, fixture.data.stepIds)).toEqual([]);
    expect(LEARNING_PATH_STEP_IDS.length).toBe(fixture.data.size);
    const probes = fixture.data.probes.map(([id]) => [
      id,
      isLearningPathStep(String(id)),
      learningStepPosition(String(id)),
    ]);
    expect(fixtureMismatches(probes, fixture.data.probes)).toEqual([]);
  });

  it('counts the progress and the next step for every set of finished steps', () => {
    const actual = fixture.data.progress.map(([done]) => {
      const completed = new Set(done as string[]);
      return [done, completedStepCount(completed), nextLearningStepId(completed)];
    });
    expect(fixtureMismatches(actual, fixture.data.progress)).toEqual([]);
  });
});
