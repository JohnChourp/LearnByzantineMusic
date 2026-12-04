import fixture from '../fixtures/search-links.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { findTopicLinks } from './theory-topic-links';

/** `TheoryTopicCatalogTest`'s link checks, over every theory text of both languages and the regex edge cases. */
describe('links inside theory texts against the Kotlin fixtures', () => {
  it('finds the same links, in the same order, with each page excluded in turn', () => {
    const actual = fixture.data.cases.map(([text, excluded]) => [
      text,
      excluded,
      findTopicLinks(String(text), excluded as string | null).map((l) => [l.start, l.endExclusive, l.topicKey]),
    ]);
    expect(fixtureMismatches(actual, fixture.data.cases)).toEqual([]);
  });
});
