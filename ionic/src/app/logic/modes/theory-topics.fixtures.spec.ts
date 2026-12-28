import menuFixture from '../fixtures/search-menu-entries.json';
import fixture from '../fixtures/search-navigation.json';
import theoryFixture from '../fixtures/search-theory.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { buildNavigationEntries, filterNavigationEntries } from './navigation-search';
import {
  HOME_ENTRY_KEY,
  IONIC_ONLY_TOPIC_KEYS,
  THEORY_TOPICS,
  navigationEntryKeys,
  orderByFavorites,
  pathForLinkedTopic,
  pathForMenuTopic,
  resolveTopicPath,
  topicByKey,
} from './theory-topics';

/** The pages the native has too: the fixtures know only those (`IONIC_ONLY_TOPIC_KEYS`). */
const nativeOnly = (key: string) => !(IONIC_ONLY_TOPIC_KEYS as ReadonlySet<string>).has(key);
const NATIVE_TOPICS = THEORY_TOPICS.filter((t) => nativeOnly(t.key));

/** `TheoryTopicCatalogTest` and `TheoryTopicFavoritesTest`: the pages, their paths, the starred order and the menu filter. */
describe('theory pages and the pages menu against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('keeps the pages and their order', () => {
    expect(HOME_ENTRY_KEY).toBe(data.homeEntryKey);
    expect(NATIVE_TOPICS.map((t) => t.key)).toEqual(data.topics);
    expect(fixtureMismatches(navigationEntryKeys().filter(nativeOnly), data.entryKeys)).toEqual([]);
    expect(
      fixtureMismatches(
        data.byKey.map(([key]) => [key, topicByKey(key).key]),
        data.byKey,
      ),
    ).toEqual([]);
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
    const keys = NATIVE_TOPICS.map((t) => t.key);
    const actual = data.favoritesOrder.map(([favorites]) => [favorites, orderByFavorites(keys, new Set(favorites))]);
    expect(fixtureMismatches(actual, data.favoritesOrder)).toEqual([]);
  });

  it('builds the menu rows from each language’s strings, starred pages first', () => {
    for (const language of menuFixture.data.languages) {
      const texts = new Map(
        language.topics.map(([key, title, body]) => [key as string, { title: String(title), body }]),
      );
      const actual = language.entries.map(([stars]) => {
        const entries = buildNavigationEntries(
          language.homeTitle,
          language.homeSearchParts,
          new Set(stars as string[]),
          {
            title: (topic) => texts.get(topic.key)?.title ?? '',
            body: (topic) => String(texts.get(topic.key)?.body),
          },
        );
        return [
          stars,
          entries.filter((e) => nativeOnly(e.key)).map((e) => [e.key, e.title, e.searchableText, e.topicKey]),
        ];
      });
      expect(fixtureMismatches(actual, language.entries), language.folder).toEqual([]);
    }
  });

  it('filters the menu rows the same way for every query', () => {
    // The exporter's rows e0 … eN search the theory search fixture's texts.
    const entries = theoryFixture.data.texts.map((text, i) => ({ key: `e${i}`, title: `t${i}`, searchableText: text }));
    const actual = data.filterEntries.map(([query]) => [
      query,
      filterNavigationEntries(entries, String(query)).map((e) => e.key),
    ]);
    expect(fixtureMismatches(actual, data.filterEntries)).toEqual([]);
  });
});

/**
 * The Ionic-only pages, «Χρόες» (ClickUp 1amndjnu39d), «Υφέσεις και διέσεις» (1amndjnwyba) and «Φθορές» (1amndjnwyan):
 * last in the menu, starrable and searchable.
 */
describe('the Ionic-only pages', () => {
  it('come last, after every native page', () => {
    const ionicOnly = ['chroai', 'yfeseis_dieseis', 'phthores'];
    expect([...IONIC_ONLY_TOPIC_KEYS]).toEqual(ionicOnly);
    expect(THEORY_TOPICS.slice(-3).map((t) => t.key)).toEqual(ionicOnly);
    expect(ionicOnly.map((key) => topicByKey(key).key)).toEqual(ionicOnly);
    expect(navigationEntryKeys().slice(-3)).toEqual(ionicOnly);
  });

  it('are starred first like any page, and their menu row searches the title and the body', () => {
    const keys = THEORY_TOPICS.map((t) => t.key);
    expect(orderByFavorites(keys, new Set(['chroai']))[0]).toBe('chroai');
    const entries = buildNavigationEntries('8 Ήχοι', [], new Set(), {
      title: (topic) => `title ${topic.key}`,
      body: (topic) => (topic.key === 'chroai' ? 'Το Κλιτόν μπαίνει πάντα στον Δι' : ''),
    });
    const row = entries.find((e) => e.key === 'chroai');
    expect(row).toEqual({
      key: 'chroai',
      title: 'title chroai',
      searchableText: 'title chroai Το Κλιτόν μπαίνει πάντα στον Δι',
      topicKey: 'chroai',
    });
    expect(filterNavigationEntries(entries, 'κλιτον').map((e) => e.key)).toEqual(['chroai']);
  });

  it('open one level deeper from a link, as every page', () => {
    expect(pathForLinkedTopic(['scale'], 'chroai')).toEqual(['scale', 'chroai']);
    expect(resolveTopicPath(['chroai'], 'chroai')).toEqual(['chroai']);
  });
});
