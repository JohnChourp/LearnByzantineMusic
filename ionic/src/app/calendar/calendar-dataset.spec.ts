import { TestBed } from '@angular/core/testing';

import type { CalendarCelebration, ParsedCalendarDataset } from '../logic/calendar/celebrations';
import { localDate } from '../logic/calendar/local-date';

import { CALENDAR_DATASET_PATH, CalendarDataset } from './calendar-dataset';

const FEAST: CalendarCelebration = {
  title: 'Πρωτοχρονιά',
  type: 'public_holiday',
  isOfficialNonWorking: true,
  isHalfDay: false,
  description: '',
  priority: 1,
};
const PARSED: ParsedCalendarDataset = {
  celebrationsByDate: new Map([['2026-01-01', [FEAST]]]),
  readingsByDate: new Map(),
};

describe('CalendarDataset', () => {
  function setUp(reader = vi.fn(async (_url: string) => PARSED)) {
    const dataset = TestBed.inject(CalendarDataset);
    dataset.useReader(reader);
    return { dataset, reader };
  }

  it('reads the copied native asset once, and every screen gets a repository of it', async () => {
    const { dataset, reader } = setUp();

    const [first, second] = await Promise.all([dataset.load(), dataset.load()]);
    const third = await dataset.load();

    expect(reader).toHaveBeenCalledTimes(1);
    expect(reader).toHaveBeenCalledWith(new URL(CALENDAR_DATASET_PATH, document.baseURI).href);
    for (const repository of [first, second, third]) {
      expect(repository.celebrations(localDate(2026, 1, 1))).toEqual([FEAST]);
    }
  });

  it('reads nothing before a screen asks', () => {
    const { reader } = setUp();

    expect(reader).not.toHaveBeenCalled();
  });

  it('tries again after a read that failed', async () => {
    const reader = vi.fn(async (_url: string) => PARSED);
    reader.mockRejectedValueOnce(new Error('HTTP 404'));
    const { dataset } = setUp(reader);

    await expect(dataset.load()).rejects.toThrow('HTTP 404');
    expect((await dataset.load()).celebrations(localDate(2026, 1, 1))).toEqual([FEAST]);
    expect(reader).toHaveBeenCalledTimes(2);
  });
});
