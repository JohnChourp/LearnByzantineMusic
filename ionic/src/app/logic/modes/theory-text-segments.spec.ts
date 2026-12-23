import { theoryMatchRanges } from '../search/theory-search';

import { theoryTextPieces } from './theory-text-segments';
import { findTopicLinks } from './theory-topic-links';

describe('theoryTextPieces', () => {
  it('cuts a text into its links and plain text, marking the search inside both', () => {
    const text = 'Ο τροχός, «Κλίμακα» και η διαπασών.';
    const pieces = theoryTextPieces(text, findTopicLinks(text), theoryMatchRanges(text, 'τροχος, «κλιμ'));

    expect(pieces.map((p) => [p.topicKey, p.runs.map((r) => (r.marked ? `[${r.text}]` : r.text)).join('')])).toEqual([
      [null, 'Ο [τροχός, ]'],
      ['scale', '[«Κλίμ]ακα»'],
      [null, ' και η '],
      ['octave_diapason', 'διαπασών'],
      [null, '.'],
    ]);
    expect(pieces.flatMap((p) => p.runs.map((r) => r.text)).join('')).toBe(text);
  });

  it('gives the whole text as one plain run when there is nothing to cut', () => {
    expect(theoryTextPieces('Κλίμακα', [], [])).toEqual([
      { topicKey: null, runs: [{ text: 'Κλίμακα', marked: false }] },
    ]);
  });
});
