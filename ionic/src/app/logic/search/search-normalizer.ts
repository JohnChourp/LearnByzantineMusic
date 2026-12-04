import { kotlinTrim } from '../text/kotlin-text';

/**
 * The one rule for turning text into its searchable form, ported from the native `SearchNormalizer`
 * (ClickUp 1amndjntq97): the theory pages and the notes both go through it, so a word findable in one is
 * findable the same way in the other.
 *
 * Lowercases, decomposes (NFD) and drops the combining marks, so «πεταστή» is found by `πεταστη`; then
 * folds `ς` into `σ`, the one sigma a keyboard types. `%`, `_` and `\` stay ordinary characters.
 */
export function normalizeSearchText(value: string): string {
  return kotlinTrim(normalizeSearchTextUntrimmed(value));
}

/**
 * [normalizeSearchText] without the trim. It turns each character into zero or more and never reorders,
 * so the theory search can run it one character at a time and keep an index back to the source.
 */
export function normalizeSearchTextUntrimmed(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}+/gu, '')
    .replaceAll('ς', 'σ');
}
