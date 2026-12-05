import type { TextRange } from '../search/theory-search';

import type { TopicLink } from './theory-topic-links';
import type { TheoryTopicKey } from './theory-topics';

/** A run of a theory text: marked by the search that led here, or not. */
export interface MarkedRun {
  readonly text: string;
  readonly marked: boolean;
}

/** A piece of a theory text: a link to another page, or plain text, each in runs. */
export interface TextPiece {
  readonly topicKey: TheoryTopicKey | null;
  readonly runs: readonly MarkedRun[];
}

/**
 * [text] cut into its [links] and the plain text between them, each cut again where a [marks] range starts or ends:
 * the native page lays its highlight over its links, and a link keeps working under it (ClickUp 1amndjntq9b, rule from
 * `869f4tph0`).
 */
export function theoryTextPieces(text: string, links: readonly TopicLink[], marks: readonly TextRange[]): TextPiece[] {
  const sorted = [...links].sort((a, b) => a.start - b.start);
  const pieces: TextPiece[] = [];
  let at = 0;
  const plain = (end: number) => {
    if (end > at) pieces.push({ topicKey: null, runs: markedRuns(text, at, end, marks) });
  };
  for (const link of sorted) {
    plain(link.start);
    pieces.push({ topicKey: link.topicKey, runs: markedRuns(text, link.start, link.endExclusive, marks) });
    at = link.endExclusive;
  }
  plain(text.length);
  return pieces;
}

/** [text] from [start] to [end], cut where a mark begins or ends. */
function markedRuns(text: string, start: number, end: number, marks: readonly TextRange[]): MarkedRun[] {
  const cuts = new Set([start, end]);
  for (const mark of marks) {
    for (const cut of [mark.first, mark.last + 1]) if (cut > start && cut < end) cuts.add(cut);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const runs: MarkedRun[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [from, to] = [points[i], points[i + 1]];
    runs.push({ text: text.slice(from, to), marked: marks.some((m) => m.first <= from && to - 1 <= m.last) });
  }
  return runs;
}
