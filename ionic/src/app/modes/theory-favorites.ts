import { Injectable, inject } from '@angular/core';

import { THEORY_TOPICS, isKnownTopicKey } from '../logic/modes/theory-topics';
import { AppPrefStores } from '../prefs/pref-stores';
import { readStringSet, writeStringSet } from '../prefs/string-set';
import type { KeyValueStore } from '../settings/app-language';

/** The native `AppPrefs.FavoriteTopicIds`. */
export const FAVORITE_TOPIC_IDS_KEY = 'favorite_topic_ids';

/**
 * Starred theory pages, ported from the native `TheoryTopicFavorites` (ClickUp 1amndjntq9b). Keyed by the topic's
 * key, never its title. An unknown key is dropped when read, never when written: a page missing from one build keeps
 * its star for the next.
 */
@Injectable({ providedIn: 'root' })
export class TheoryFavorites {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  /** The starred keys the catalog has, in catalog order. */
  async favorites(): Promise<string[]> {
    const stored = await readStringSet(this.store, FAVORITE_TOPIC_IDS_KEY);
    return THEORY_TOPICS.map((topic) => topic.key).filter((key) => stored.has(key));
  }

  async isFavorite(topicKey: string): Promise<boolean> {
    return (await readStringSet(this.store, FAVORITE_TOPIC_IDS_KEY)).has(topicKey);
  }

  /** Flips the star and gives its new state; an unknown key is refused and stays unstarred. */
  async toggle(topicKey: string): Promise<boolean> {
    if (!isKnownTopicKey(topicKey)) return false;
    const stored = await readStringSet(this.store, FAVORITE_TOPIC_IDS_KEY);
    if (stored.has(topicKey)) stored.delete(topicKey);
    else stored.add(topicKey);
    await writeStringSet(this.store, FAVORITE_TOPIC_IDS_KEY, stored);
    return stored.has(topicKey);
  }
}
