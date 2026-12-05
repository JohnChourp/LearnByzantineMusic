import { TestBed } from '@angular/core/testing';

import { FAVORITE_TOPIC_IDS_KEY, TheoryFavorites } from '../modes/theory-favorites';
import type { KeyValueStore } from '../settings/app-language';

import { LEARNING_COMPLETED_STEP_IDS_KEY, LearningProgress } from './learning-progress';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    get: async ({ key }) => ({ value: values[key] ?? null }),
    set: async ({ key, value }) => {
      values[key] = value;
    },
  };
}

/** The native `LearningProgress` and `TheoryTopicFavorites` (ClickUp 1amndjntq9b), under the native keys. */
describe('LearningProgress', () => {
  it('records a path step once, under the native key, as the move of the native data stores a set', async () => {
    const store = memoryStore({ [LEARNING_COMPLETED_STEP_IDS_KEY]: '["time"]' });
    const progress = TestBed.inject(LearningProgress);
    progress.useStore(store);

    expect([...(await progress.markCompleted('ascents'))].sort()).toEqual(['ascents', 'time']);
    expect(store.values[LEARNING_COMPLETED_STEP_IDS_KEY]).toBe('["ascents","time"]');
    // Not a path step: nothing written.
    await progress.markCompleted('recordings');
    expect(store.values[LEARNING_COMPLETED_STEP_IDS_KEY]).toBe('["ascents","time"]');
  });

  it('reads an unreadable value as nothing done', async () => {
    const progress = TestBed.inject(LearningProgress);
    progress.useStore(memoryStore({ [LEARNING_COMPLETED_STEP_IDS_KEY]: 'not json' }));
    expect((await progress.completedSteps()).size).toBe(0);
  });
});

describe('TheoryFavorites', () => {
  it('stars and unstars a page, lists the known ones in catalog order, and refuses an unknown key', async () => {
    const store = memoryStore({ [FAVORITE_TOPIC_IDS_KEY]: '["gone","trochos"]' });
    const favorites = TestBed.inject(TheoryFavorites);
    favorites.useStore(store);

    expect(await favorites.toggle('octave_diapason')).toBe(true);
    expect(await favorites.favorites()).toEqual(['octave_diapason', 'trochos']);
    // A key missing from this build keeps its star in the store.
    expect(store.values[FAVORITE_TOPIC_IDS_KEY]).toBe('["gone","octave_diapason","trochos"]');
    expect(await favorites.toggle('trochos')).toBe(false);
    expect(await favorites.isFavorite('trochos')).toBe(false);
    expect(await favorites.toggle('nowhere')).toBe(false);
    expect(store.values[FAVORITE_TOPIC_IDS_KEY]).toBe('["gone","octave_diapason"]');
  });
});
