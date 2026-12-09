/// <reference lib="webworker" />

import { type CalendarDatasetReply, type CalendarDatasetRequest, readCalendarDataset } from './calendar-dataset-read';

/**
 * Reads and parses the εορτολόγιο off the page's thread (ClickUp 1amndjntq9d), as the native repository does on
 * `Dispatchers.IO`: the file is 5.9 MB, and the calendar is already drawn and answering while it is read.
 */
addEventListener('message', ({ data }: MessageEvent<CalendarDatasetRequest>) => {
  const reply = (message: CalendarDatasetReply) => postMessage(message);
  readCalendarDataset(data.url).then(
    (dataset) => reply({ kind: 'done', dataset }),
    (error: unknown) => reply({ kind: 'failed', message: error instanceof Error ? error.message : String(error) }),
  );
});
