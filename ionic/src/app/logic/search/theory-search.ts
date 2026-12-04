import { normalizeSearchText, normalizeSearchTextUntrimmed } from './search-normalizer';

/**
 * The one rule for matching theory text, ported from the native `TheorySearch` (ClickUp 1amndjntq97,
 * rule from `869f4tph0`): the pages menu that finds a page and the page that highlights the term must
 * agree, so both go through here.
 */

/** An inclusive range of UTF-16 indices in the original text, as Kotlin's `IntRange`. */
export interface TextRange {
  readonly first: number;
  readonly last: number;
}

/** True when [haystack] contains [query] once both are normalised. A blank query matches everything. */
export function theoryMatches(haystack: string, query: string): boolean {
  const needle = normalizeSearchText(query);
  return needle === '' || normalizeSearchText(haystack).includes(needle);
}

/**
 * Where [query] occurs in [text], in [text]'s own indices, ignoring case and diacritics. The text is
 * normalised one UTF-16 unit at a time with an index back to the source, so a highlight never lands one
 * character off on accented Greek. Empty for a blank query or text.
 */
export function theoryMatchRanges(text: string, query: string): TextRange[] {
  const needle = normalizeSearchText(query);
  if (needle === '' || text === '') {
    return [];
  }
  let hay = '';
  const sourceIndex: number[] = [];
  for (let index = 0; index < text.length; index++) {
    const normalized = normalizeSearchTextUntrimmed(text[index]);
    hay += normalized;
    sourceIndex.push(...Array<number>(normalized.length).fill(index));
  }
  const ranges: TextRange[] = [];
  let from = 0;
  while (from <= hay.length - needle.length) {
    const at = hay.indexOf(needle, from);
    if (at < 0) {
      break;
    }
    ranges.push({ first: sourceIndex[at], last: sourceIndex[at + needle.length - 1] });
    from = at + needle.length;
  }
  return ranges;
}
