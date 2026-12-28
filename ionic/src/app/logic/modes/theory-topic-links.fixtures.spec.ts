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
  // Pattern by pattern, as findTopicLinks gives them: each name has its own, Greek before English.
  const linked = (text: string, excluded: string | null = null) =>
    findTopicLinks(text, excluded).map((l) => [text.slice(l.start, l.endExclusive), l.topicKey]);

  it('takes each name, in every case it is written, as a whole word', () => {
    expect(linked('Στον Α΄ ήχο το Κλιτόν είναι από τις συνηθισμένες μεταβολές.')).toEqual([['Κλιτόν', 'chroai']]);
    expect(linked('Διάλεξε Ζυγό, Κλιτόν ή Σπάθη')).toEqual([
      ['Ζυγό', 'chroai'],
      ['Κλιτόν', 'chroai'],
      ['Σπάθη', 'chroai'],
    ]);
    expect(linked('του Ζυγού, του Κλιτού, της Σπάθης, ω Ζυγέ')).toEqual([
      ['Ζυγού', 'chroai'],
      ['Ζυγέ', 'chroai'],
      ['Κλιτού', 'chroai'],
      ['Σπάθης', 'chroai'],
    ]);
    expect(linked('In the First Mode, Kliton is one of the usual modulations; Zygos and SPATHI too.')).toEqual([
      ['Zygos', 'chroai'],
      ['Kliton', 'chroai'],
      ['SPATHI', 'chroai'],
    ]);
  });

  it('takes a heading in capitals, with or without accents, and a name with its accent written apart', () => {
    expect(linked('ΖΥΓΟΣ, ΚΛΙΤΟΝ, ΣΠΑΘΗ, ΖΥΓΌΣ')).toEqual([
      ['ΖΥΓΟΣ', 'chroai'],
      ['ΖΥΓΌΣ', 'chroai'],
      ['ΚΛΙΤΟΝ', 'chroai'],
      ['ΣΠΑΘΗ', 'chroai'],
    ]);
    const decomposed = 'Ζυγός και Σπάθη'.normalize('NFD');
    expect(linked(decomposed).map(([text]) => String(text).normalize('NFC'))).toEqual(['Ζυγός', 'Σπάθη']);
    expect(linked('Ζυγὸς')).toEqual([['Ζυγὸς', 'chroai']]);
  });

  it('leaves longer words, everyday words in lower case and its own page alone', () => {
    expect(linked('Ζυγίζω, Ζυγαριά, αΖυγός, Σπαθί, Klitonic')).toEqual([]);
    expect(linked('ο ζυγός της ζυγαριάς, μια σπάθη, το κλιτόν, zygos')).toEqual([]);
    expect(linked('Ο Ζυγός μπαίνει πάντα στον Δι', 'chroai')).toEqual([]);
  });

  it('comes after the native patterns, so a native link keeps its place', () => {
    expect(linked('διαπασών Κλιτόν «Κλίμακα»')).toEqual([
      ['«Κλίμακα»', 'scale'],
      ['διαπασών', 'octave_diapason'],
      ['Κλιτόν', 'chroai'],
    ]);
  });
});

/** The title of the Ionic-only page of the accidentals, in quotes, opens it (ClickUp 1amndjnwyba). */
describe('links to «Υφέσεις και διέσεις»', () => {
  it('takes the title in quotes alone, not the words, nor on its own page', () => {
    const linked = (text: string, excluded: string | null = null) =>
      findTopicLinks(text, excluded).map((l) => [text.slice(l.start, l.endExclusive), l.topicKey]);
    expect(linked('δες «Υφέσεις και διέσεις».')).toEqual([['«Υφέσεις και διέσεις»', 'yfeseis_dieseis']]);
    expect(linked('see “Yfeseis and dieseis”.')).toEqual([['“Yfeseis and dieseis”', 'yfeseis_dieseis']]);
    expect(linked('Βου: δίεση 2 μόρια. Ζω: ύφεση 6 μόρια. Υφέσεις και διέσεις.')).toEqual([]);
    expect(linked('«Υφέσεις και διέσεις»', 'yfeseis_dieseis')).toEqual([]);
  });
});

/** So does the one of the φθορές (ClickUp 1amndjnwyan). */
describe('links to «Φθορές»', () => {
  it('takes the title in quotes alone, not the word, nor the name of its card, nor on its own page', () => {
    const linked = (text: string, excluded: string | null = null) =>
      findTopicLinks(text, excluded).map((l) => [text.slice(l.start, l.endExclusive), l.topicKey]);
    expect(linked('Όλα τα σημάδια: «Φθορές».')).toEqual([['«Φθορές»', 'phthores']]);
    expect(linked('All the signs: “Phthores”.')).toEqual([['“Phthores”', 'phthores']]);
    expect(linked('Οι φθορές, μια φθορά, Φθορές. Η κάρτα «Φθορά». Phthores, «Phthora».')).toEqual([]);
    expect(linked('«Φθορές»', 'phthores')).toEqual([]);
  });
});
