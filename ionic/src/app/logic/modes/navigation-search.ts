import { theoryMatches } from '../search/theory-search';

/** A row of the pages menu: what it shows and the text its search looks in (title and body). */
export interface NavigationEntry {
  readonly key: string;
  readonly title: string;
  readonly searchableText: string;
  readonly topicKey?: string | null;
}

/** The rows matching [query], through the same rule as the highlight on the page a row opens. */
export function filterNavigationEntries<T extends NavigationEntry>(entries: readonly T[], query: string): T[] {
  return entries.filter((entry) => theoryMatches(entry.searchableText, query));
}
