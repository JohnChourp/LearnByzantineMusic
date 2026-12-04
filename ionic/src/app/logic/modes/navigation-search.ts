import { theoryMatches } from '../search/theory-search';

import { HOME_ENTRY_KEY, THEORY_TOPICS, type TheoryTopic, orderByFavorites } from './theory-topics';

/** A row of the pages menu: what it shows and the text its search looks in (title and body). */
export interface NavigationEntry {
  readonly key: string;
  readonly title: string;
  readonly searchableText: string;
  readonly topicKey?: string | null;
}

/** The texts of a page, as the strings give them: its title and, for a page that has one, its body. */
export interface TopicTexts {
  title(topic: TheoryTopic): string;
  body(topic: TheoryTopic): string;
}

/**
 * The menu rows, ported from the native `EightModesNavigation.buildEntries`: the home row, searching its
 * texts joined by a space, then the pages with the starred ones first, each searching `title body` (a page
 * with no body searches its title and a space).
 */
export function buildNavigationEntries(
  homeTitle: string,
  homeSearchParts: readonly string[],
  favorites: ReadonlySet<string>,
  texts: TopicTexts,
): NavigationEntry[] {
  const byKey = new Map(THEORY_TOPICS.map((t) => [t.key as string, t]));
  const ordered = orderByFavorites(
    THEORY_TOPICS.map((t) => t.key),
    favorites,
  ).map((key) => byKey.get(key) as TheoryTopic);
  return [
    { key: HOME_ENTRY_KEY, title: homeTitle, searchableText: homeSearchParts.join(' '), topicKey: null },
    ...ordered.map((topic) => {
      const body = topic.hasBody ? texts.body(topic) : '';
      const title = texts.title(topic);
      return { key: topic.key, title, searchableText: `${title} ${body}`, topicKey: topic.key };
    }),
  ];
}

/** The rows matching [query], through the same rule as the highlight on the page a row opens. */
export function filterNavigationEntries<T extends NavigationEntry>(entries: readonly T[], query: string): T[] {
  return entries.filter((entry) => theoryMatches(entry.searchableText, query));
}
