import { type TheoryTopicKey } from './theory-topics';

/**
 * The words and the titles in quotes inside a theory text that open another page, ported from the native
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

/** A page's title in quotes, exactly as the strings have it: `theory-texts.spec.ts` holds the two together. */
const titleInQuotes = (source: string, topicKey: TheoryTopicKey) => ({ regex: new RegExp(source, 'gu'), topicKey });

type LinkPattern = { readonly regex: RegExp; readonly topicKey: TheoryTopicKey };

/** In the native order: an earlier pattern's match wins over a later one that overlaps it. */
export const LINK_PATTERNS: readonly LinkPattern[] = [
  titleInQuotes('«Κλίμακα»|“Scale”', 'scale'),
  titleInQuotes('«Υπάτη, Μέση, Νήτη»|“Ypati, Mesi, Niti”', 'middle_acute_grave_diapason'),
  titleInQuotes('«Μαρτυρίες των φθόγγων»|“Testimonies of the phthongs”', 'testimonies'),
  pattern(`οκτάχορδ\\p{L}*(?:${S}+ή${S}+διαπασών)?|διαπασών`, 'octave_diapason'),
  pattern(`octave(?:${S}+or${S}+d${I}apason)?|d${I}apason`, 'octave_diapason'),
  pattern(`πεντάχορδ\\p{L}*(?:${S}+ή${S}+(?:τον${S}+)?τροχ\\p{L}*)?`, 'pentachord_trochos'),
  pattern(`pentachord\\p{L}*(?:${S}+or${S}+trochos)?`, 'pentachord_trochos'),
];

/** A whole word: no letter right before or after it. */
const word = (source: string) => `(?<!\\p{L})(?:${source})(?!\\p{L})`;

/** The forms of [base] with a sharp or grave accent: the tonos, the polytonic oxia and the varia, as one character. */
function accentedForms(base: string): string[] {
  const forms = [`${base}\u0301`, `${base}\u0300`].map((form) => form.normalize('NFC'));
  for (let code = 0x1f70; code <= 0x1f7d; code += 1) {
    const char = String.fromCharCode(code);
    if ([`${base}\u0301`, `${base}\u0300`].includes(char.normalize('NFD'))) forms.push(char);
  }
  return forms.filter((form) => form.length === 1);
}

/**
 * One of [bases] in either case, with or without a sharp or grave accent, as one character or as a combining mark
 * after it. The χρόες's patterns match case by hand, without the `i` flag, so their first letter can stay a capital.
 */
const letter = (bases: string) => {
  const chars = [...bases].flatMap((base) => [base, ...accentedForms(base)]);
  return `[${[...new Set([...chars, ...chars.map((c) => c.toUpperCase())])].join('')}]\\p{M}*`;
};

/**
 * The names of the χρόες open the Ionic-only «Χρόες» page (ClickUp 1amndjnu39d), after every native pattern. The
 * native has neither the page nor these patterns, so its fixtures are checked against [LINK_PATTERNS] alone.
 *
 * Only a name that starts with a capital, as a name is written, links: «ο ζυγός της ζυγαριάς» or «σπάθη» as a
 * sword stay plain words. The rest of the word may be in any case and with or without accents, as in a heading
 * in capitals (ΚΛΙΤΟΝ).
 */
export const IONIC_ONLY_LINK_PATTERNS: readonly LinkPattern[] = [
  ...[
    // Ζυγός, Ζυγού, Ζυγό, Ζυγέ
    `Ζ${letter('υ')}${letter('γ')}(?:${letter('ο')}(?:${letter('ςσ')}|${letter('υ')})?|${letter('ε')})`,
    // Κλιτόν, Κλιτού
    `Κ${letter('λ')}${letter('ι')}${letter('τ')}${letter('ο')}(?:${letter('ν')}|${letter('υ')})`,
    // Σπάθη, Σπάθης
    `Σ${letter('π')}${letter('α')}${letter('θ')}${letter('η')}(?:${letter('ςσ')})?`,
    `Z${letter('y')}${letter('g')}${letter('o')}${letter('s')}`,
    `K${letter('l')}${letter('i')}${letter('t')}${letter('o')}${letter('n')}`,
    `S${letter('p')}${letter('a')}${letter('t')}${letter('h')}${letter('i')}`,
  ].map((source) => ({ regex: new RegExp(word(source), 'gu'), topicKey: 'chroai' as const })),
  // The Ionic-only pages of the accidentals (ClickUp 1amndjnwyba) and of the φθορές (1amndjnwyan), by their titles, as the
  // cards' attractions and φθορές name them.
  titleInQuotes('«Υφέσεις και διέσεις»|“Yfeseis and dieseis”', 'yfeseis_dieseis'),
  titleInQuotes('«Φθορές»|“Phthores”', 'phthores'),
];

const ALL_LINK_PATTERNS: readonly LinkPattern[] = [...LINK_PATTERNS, ...IONIC_ONLY_LINK_PATTERNS];

/** The links in [text], pattern by pattern, skipping any that overlaps one already taken and [excludedTopicKey]'s. */
export function findTopicLinks(
  text: string,
  excludedTopicKey: string | null = null,
  patterns: readonly LinkPattern[] = ALL_LINK_PATTERNS,
): TopicLink[] {
  const links: TopicLink[] = [];
  for (const { regex, topicKey } of patterns) {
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
