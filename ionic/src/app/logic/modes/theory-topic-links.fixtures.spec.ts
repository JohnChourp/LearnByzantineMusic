import fixture from '../fixtures/search-links.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { LINK_PATTERNS, findTopicLinks } from './theory-topic-links';

/**
 * `TheoryTopicCatalogTest`'s link checks, over every theory text of both languages and the regex edge cases: the
 * native patterns alone, as the native has no «Χρόες» page.
 */
describe('links inside theory texts against the Kotlin fixtures', () => {
  it('finds the same links, in the same order, with each page excluded in turn', () => {
    const actual = fixture.data.cases.map(([text, excluded]) => [
      text,
      excluded,
      findTopicLinks(String(text), excluded as string | null, LINK_PATTERNS).map((l) => [
        l.start,
        l.endExclusive,
        l.topicKey,
      ]),
    ]);
    expect(fixtureMismatches(actual, fixture.data.cases)).toEqual([]);
  });
});

/** The names of the χρόες open the Ionic-only «Χρόες» page (ClickUp 1amndjnu39d). */
describe('links to «Χρόες»', () => {
  const linked = (text: string, excluded: string | null = null) =>
    findTopicLinks(text, excluded).map((l) => [text.slice(l.start, l.endExclusive), l.topicKey]);

  it('takes each name, in every case it is written, as a whole word', () => {
    expect(linked('Στον Α΄ ήχο το Κλιτόν είναι από τις συνηθισμένες μεταβολές.')).toEqual([['Κλιτόν', 'chroai']]);
    expect(linked('Διάλεξε Ζυγό, Κλιτόν ή Σπάθη')).toEqual([
      ['Ζυγό', 'chroai'],
      ['Κλιτόν', 'chroai'],
      ['Σπάθη', 'chroai'],
    ]);
    expect(linked('του Ζυγού, του κλιτού, της Σπάθης, ΖΥΓΌΣ')).toEqual([
      ['Ζυγού', 'chroai'],
      ['κλιτού', 'chroai'],
      ['Σπάθης', 'chroai'],
      ['ΖΥΓΌΣ', 'chroai'],
    ]);
    expect(linked('In the First Mode, Kliton is one of the usual modulations; Zygos and SPATHI too.')).toEqual([
      ['Kliton', 'chroai'],
      ['Zygos', 'chroai'],
      ['SPATHI', 'chroai'],
    ]);
  });

  it('leaves longer words, other words and its own page alone', () => {
    expect(linked('ζυγίζω, ζυγαριά, αζυγός, σπαθί, Klitonic')).toEqual([]);
    expect(linked('Ο Ζυγός μπαίνει πάντα στον Δι', 'chroai')).toEqual([]);
  });

  it('comes after the native patterns, so a native link keeps its place', () => {
    expect(linked('διαπασών Κλιτόν (2)')).toEqual([
      ['(2)', 'trochos'],
      ['διαπασών', 'octave_diapason'],
      ['Κλιτόν', 'chroai'],
    ]);
  });
});
