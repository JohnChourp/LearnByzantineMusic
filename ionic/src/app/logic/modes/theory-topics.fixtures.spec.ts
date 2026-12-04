import fixture from '../fixtures/search-navigation.json';
import theoryFixture from '../fixtures/search-theory.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { filterNavigationEntries } from './navigation-search';
import {
  HOME_ENTRY_KEY,
  THEORY_TOPICS,
  navigationEntryKeys,
  orderByFavorites,
  pathForLinkedTopic,
  pathForMenuTopic,
  resolveTopicPath,
  topicByKey,
} from './theory-topics';

/** `TheoryTopicCatalogTest` and `TheoryTopicFavoritesTest`: the pages, their paths, the starred order and the menu filter. */
describe('theory pages and the pages menu against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the pages, their order and which have a body', () => {
    expect(HOME_ENTRY_KEY).toBe(data.homeEntryKey);
    expect(fixtureMismatches(THEORY_TOPICS.map((t) => [t.key, t.hasBody]), data.topics)).toEqual([]);
    expect(fixtureMismatches(navigationEntryKeys(), data.entryKeys)).toEqual([]);
    expect(fixtureMismatches(data.byKey.map(([key]) => [key, topicByKey(key).key]), data.byKey)).toEqual([]);
  });

  it('builds the same breadcrumb paths for the page, a link and the menu', () => {
    const actual = data.paths.map(([path, target]) => {
      const keys = path as string[];
      const key = target as string;
      return [keys, key, resolveTopicPath(keys, key), pathForLinkedTopic(keys, key), pathForMenuTopic(key)];
    });
    expect(fixtureMismatches(actual, data.paths)).toEqual([]);
  });

  it('puts starred pages first for every set of stars', () => {
    const keys = THEORY_TOPICS.map((t) => t.key);
    const actual = data.favoritesOrder.map(([favorites]) => [favorites, orderByFavorites(keys, new Set(favorites))]);
    expect(fixtureMismatches(actual, data.favoritesOrder)).toEqual([]);
  });

  it('filters the menu rows the same way for every query', () => {
    // The exporter's rows e0 … eN search the theory search fixture's texts.
    const entries = theoryFixture.data.texts.map((text, i) => ({ key: `e${i}`, title: `t${i}`, searchableText: text }));
    const actual = data.filterEntries.map(([query]) => [query, filterNavigationEntries(entries, String(query)).map((e) => e.key)]);
    expect(fixtureMismatches(actual, data.filterEntries)).toEqual([]);
  });
});
