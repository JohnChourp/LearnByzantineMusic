import { type ParsedCalendarDataset, parseCalendarDataset } from '../logic/calendar/celebrations';

/** What the page sends the dataset worker: the dataset's full address (a worker has no page to resolve it against). */
export interface CalendarDatasetRequest {
  readonly url: string;
}

/** What the worker answers: the parsed dataset, or why there is none. */
export type CalendarDatasetReply =
  { kind: 'done'; dataset: ParsedCalendarDataset } | { kind: 'failed'; message: string };

/** The dataset at [url], read and parsed as the native `CalendarCelebrationsRepository.parseDataset` parses it. */
export async function readCalendarDataset(url: string): Promise<ParsedCalendarDataset> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`The calendar dataset could not be read: HTTP ${response.status}`);
  }
  return parseCalendarDataset(await response.text());
}
