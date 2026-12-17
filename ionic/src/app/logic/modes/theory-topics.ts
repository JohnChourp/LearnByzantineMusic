/**
 * The theory pages and the «8 Ήχοι» pages menu, ported from the native `TheoryTopicCatalog`,
 * `TheoryTopicFavorites` and `EightModesNavigation` (ClickUp 1amndjntq97). The pages' titles and bodies
 * are string resources: they come with i18n (04). What lives here is the keys, the paths and the order.
 */
export type TheoryTopicKey =
  | 'octave_diapason'
  | 'middle_acute_grave_diapason'
  | 'scale'
  | 'testimonies'
  | 'pentachord_trochos'
  | 'trochos'
  | 'figure_xvi'
  | 'chroai';

export interface TheoryTopic {
  readonly key: TheoryTopicKey;
  /** False for a page whose body is not written yet. */
  readonly hasBody: boolean;
}

/** In menu order. The key is what a star stores, never the title, which changes with wording and language. */
export const THEORY_TOPICS: readonly TheoryTopic[] = [
  { key: 'octave_diapason', hasBody: true },
  { key: 'middle_acute_grave_diapason', hasBody: false },
  { key: 'scale', hasBody: false },
  { key: 'testimonies', hasBody: false },
  { key: 'pentachord_trochos', hasBody: true },
  { key: 'trochos', hasBody: true },
  { key: 'figure_xvi', hasBody: false },
  { key: 'chroai', hasBody: true },
];

/**
 * Pages only the Ionic app has, so the native fixtures leave them out: «Χρόες» (ClickUp 1amndjnu39d), as the χρόες
 * themselves exist only here. The fixture tests compare the other pages and test these on their own.
 */
export const IONIC_ONLY_TOPIC_KEYS: ReadonlySet<TheoryTopicKey> = new Set<TheoryTopicKey>(['chroai']);

/** The menu row of the «8 Ήχοι» page itself. */
export const HOME_ENTRY_KEY = 'eight_modes_home';

/** The topic of [key], or the first one for an unknown or absent key. */
export function topicByKey(key: string | null | undefined): TheoryTopic {
  return THEORY_TOPICS.find((t) => t.key === key) ?? THEORY_TOPICS[0];
}

export function isKnownTopicKey(key: string): boolean {
  return THEORY_TOPICS.some((t) => t.key === key);
}

/** Starred keys first in catalog order, then the rest in catalog order: nothing hidden, nothing reshuffled. */
export function orderByFavorites(allKeys: readonly string[], favoriteKeys: ReadonlySet<string>): string[] {
  return [...allKeys.filter((k) => favoriteKeys.has(k)), ...allKeys.filter((k) => !favoriteKeys.has(k))];
}

export function navigationEntryKeys(): string[] {
  return [HOME_ENTRY_KEY, ...THEORY_TOPICS.map((t) => t.key)];
}

/** The breadcrumb path of a page: the known keys of [pathTopicKeys], ending in [currentTopicKey]. */
export function resolveTopicPath(pathTopicKeys: readonly string[], currentTopicKey: string): string[] {
  return appendUnlessLast(pathTopicKeys.filter(isKnownTopicKey), currentTopicKey);
}

/** Following a link inside a page goes one level deeper. */
export function pathForLinkedTopic(currentPathTopicKeys: readonly string[], targetTopicKey: string): string[] {
  return appendUnlessLast(currentPathTopicKeys.filter(isKnownTopicKey), targetTopicKey);
}

/** The menu jumps straight to a page. */
export function pathForMenuTopic(targetTopicKey: string): string[] {
  return [targetTopicKey];
}

function appendUnlessLast(path: readonly string[], key: string): string[] {
  return path.at(-1) === key ? [...path] : [...path, key];
}
