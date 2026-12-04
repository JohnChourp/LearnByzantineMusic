import { type TheoryTopicKey } from './theory-topics';

/**
 * The words and figure numbers inside a theory text that open another page, ported from the native
 * `TheoryTopicLinks.findTopicLinks` (ClickUp 1amndjntq97).
 *
 * The native patterns are Java regexes with Unicode case-insensitivity. Two things differ in JavaScript
 * and are spelled out here: `\s` is ASCII whitespace in Java ([S]), and Java's case-insensitive match also
 * takes `İ` and `ı` for `i`, which JavaScript's case folding does not.
 */
export interface TopicLink {
  readonly start: number;
  readonly endExclusive: number;
  readonly topicKey: TheoryTopicKey;
}

const S = '[ \\t\\n\\x0B\\f\\r]';
const I = '[iİı]';

const pattern = (source: string, topicKey: TheoryTopicKey) => ({ regex: new RegExp(source, 'giu'), topicKey });

/** In the native order: an earlier pattern's match wins over a later one that overlaps it. */
export const LINK_PATTERNS: readonly { readonly regex: RegExp; readonly topicKey: TheoryTopicKey }[] = [
  pattern('\\(2\\)', 'trochos'),
  pattern('\\(6\\)', 'middle_acute_grave_diapason'),
  pattern('\\(4\\)', 'scale'),
  pattern('\\(9\\)', 'testimonies'),
  pattern('\\(44\\)', 'pentachord_trochos'),
  pattern(`Σχήμα${S}+XV${I}`, 'figure_xvi'),
  pattern(`F${I}gure${S}+XV${I}`, 'figure_xvi'),
  pattern(`οκτάχορδ\\p{L}*(?:${S}+ή${S}+διαπασών)?|διαπασών`, 'octave_diapason'),
  pattern(`octave(?:${S}+or${S}+d${I}apason)?|d${I}apason`, 'octave_diapason'),
  pattern(`πεντάχορδ\\p{L}*(?:${S}+ή${S}+(?:τον${S}+)?τροχ\\p{L}*)?`, 'pentachord_trochos'),
  pattern(`pentachord\\p{L}*(?:${S}+or${S}+trochos)?`, 'pentachord_trochos'),
];

/** The links in [text], pattern by pattern, skipping any that overlaps one already taken and [excludedTopicKey]'s. */
export function findTopicLinks(text: string, excludedTopicKey: string | null = null): TopicLink[] {
  const links: TopicLink[] = [];
  for (const { regex, topicKey } of LINK_PATTERNS) {
    if (topicKey === excludedTopicKey) {
      continue;
    }
    for (const match of text.matchAll(regex)) {
      const start = match.index;
      const endExclusive = start + match[0].length;
      if (endExclusive > start && !links.some((l) => start < l.endExclusive && l.start < endExclusive)) {
        links.push({ start, endExclusive, topicKey });
      }
    }
  }
  return links;
}
