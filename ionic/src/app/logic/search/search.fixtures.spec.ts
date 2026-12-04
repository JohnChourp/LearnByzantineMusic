import { createHash } from 'node:crypto';

import normalizerFixture from '../fixtures/search-normalizer.json';
import notesFixture from '../fixtures/search-notes.json';
import theoryFixture from '../fixtures/search-theory.json';
import { filterNotes, indexNotes } from '../notes/notes-search';
import { fixtureMismatches } from '../testing/fixture-match';

import { normalizeSearchText, normalizeSearchTextUntrimmed } from './search-normalizer';
import { theoryMatchRanges, theoryMatches } from './theory-search';

/**
 * `TheorySearchTest`, `NotesSearchTest` and `OneSearchNormalizerTest`: the searchable form of every
 * character and of the app's theory texts, what each query matches and where, and what the notes box finds.
 */
describe('search against the Kotlin fixtures', () => {
  it('normalises every UTF-16 unit the JVM’s Unicode defines, alone, the native way', () => {
    const undefinedInJvm = new Set(
      normalizerFixture.data.undefined.flatMap(([first, last]) =>
        Array.from({ length: last - first + 1 }, (_, i) => first + i),
      ),
    );
    const units = Array.from({ length: 0x10000 }, (_, code) => code)
      // Lone surrogates are not text, and the JVM and Node encode them differently: both leave them out.
      .filter((code) => !undefinedInJvm.has(code) && (code < 0xd800 || code > 0xdfff))
      .map((code) => normalizeSearchTextUntrimmed(String.fromCharCode(code)));
    const joined = units.join('\u0000');
    expect(createHash('sha256').update(joined, 'utf8').digest('hex')).toBe(normalizerFixture.data.bmpSha256);
    const changed = normalizerFixture.data.changed.map(([code]) => [
      code,
      normalizeSearchTextUntrimmed(String.fromCharCode(Number(code))),
    ]);
    expect(fixtureMismatches(changed, normalizerFixture.data.changed)).toEqual([]);
  });

  it('normalises the theory texts and the edge texts, with and without the trim', () => {
    const actual = normalizerFixture.data.texts.map(([text]) => {
      const trimmed = normalizeSearchText(String(text));
      const untrimmed = normalizeSearchTextUntrimmed(String(text));
      return [text, trimmed, untrimmed === trimmed ? null : untrimmed];
    });
    expect(fixtureMismatches(actual, normalizerFixture.data.texts)).toEqual([]);
  });

  it('matches every query against every text and finds the same ranges', () => {
    const { texts, queries } = theoryFixture.data;
    const matches = texts.map((text) => queries.map((query) => (theoryMatches(text, query) ? '1' : '0')).join(''));
    expect(fixtureMismatches(matches, theoryFixture.data.matches)).toEqual([]);
    const ranges = texts.flatMap((text, t) =>
      queries.flatMap((query, q) => {
        const found = theoryMatchRanges(text, query);
        return found.length === 0 ? [] : [[t, q, found.map((r) => [r.first, r.last])]];
      }),
    );
    expect(fixtureMismatches(ranges, theoryFixture.data.ranges)).toEqual([]);
  });

  it('indexes the notes and finds the same notes in the same order', () => {
    const notes = notesFixture.data.notes.map(([id, title, body]) => ({ id, title, body }));
    const indexed = indexNotes(notes);
    expect(
      fixtureMismatches(
        indexed.map((n) => [n.note.id, n.title, n.body]),
        notesFixture.data.indexed,
      ),
    ).toEqual([]);
    const results = notesFixture.data.results.map(([query]) => [
      query,
      filterNotes(indexed, String(query)).map((n) => n.id),
    ]);
    expect(fixtureMismatches(results, notesFixture.data.results)).toEqual([]);
  });
});
