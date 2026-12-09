import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { CalendarRepository, type ParsedCalendarDataset } from '../logic/calendar/celebrations';
import { ParsedDatasetCache } from '../logic/calendar/parsed-dataset-cache';

import { type CalendarDatasetReply, type CalendarDatasetRequest, readCalendarDataset } from './calendar-dataset-read';

/** Reads and parses the dataset at a full address. */
export type CalendarDatasetReader = (url: string) => Promise<ParsedCalendarDataset>;

/** Where `scripts/copy-datasets.mjs` puts the native asset, from the page's base address. */
export const CALENDAR_DATASET_PATH = 'assets/datasets/calendar_celebrations_v1.json';

const inWorker: CalendarDatasetReader = (url) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./calendar-dataset.worker', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<CalendarDatasetReply>) => {
      worker.terminate();
      if (data.kind === 'done') resolve(data.dataset);
      else reject(new Error(data.message));
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'worker_failed'));
    };
    worker.postMessage({ url } satisfies CalendarDatasetRequest);
  });

/**
 * The offline εορτολόγιο for the screens (ClickUp 1amndjntq9d), as the native
 * `CalendarCelebrationsRepository.load`: read and parsed in a Web Worker the first time only, and shared after that.
 * Nothing is read before a screen asks.
 * Where there is no Worker (the unit tests), it is parsed in place.
 */
@Injectable({ providedIn: 'root' })
export class CalendarDataset {
  private readonly document = inject(DOCUMENT);
  private readonly cache = new ParsedDatasetCache<ParsedCalendarDataset>();
  private reader: CalendarDatasetReader = typeof Worker === 'undefined' ? readCalendarDataset : inWorker;

  /** For tests: the reading of the dataset. */
  useReader(reader: CalendarDatasetReader): void {
    this.reader = reader;
  }

  /** The shared repository. Rejects when the dataset cannot be read or parsed; the next call tries again. */
  async load(): Promise<CalendarRepository> {
    const url = new URL(CALENDAR_DATASET_PATH, this.document.baseURI).href;
    return CalendarRepository.fromDataset(await this.cache.get(() => this.reader(url)));
  }
}
