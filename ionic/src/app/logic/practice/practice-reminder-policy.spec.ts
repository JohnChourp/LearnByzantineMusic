import { localDate } from '../calendar/local-date';

import { EMPTY_PRACTICE_LOG, type PracticeLog, recordPractice } from './practice-log';
import {
  DEFAULT_REMINDER_TIME,
  REMINDER_DAYS,
  nextReminderAt,
  reminderPlan,
  reminderTimeOf,
} from './practice-reminder-policy';

/** Runs [body] with the device in Athens, which changes its clocks in March and October. */
function inAthens(body: () => void): void {
  const zone = process.env['TZ'];
  process.env['TZ'] = 'Europe/Athens';
  try {
    body();
  } finally {
    if (zone === undefined) delete process.env['TZ'];
    else process.env['TZ'] = zone;
  }
}

function practised(...days: string[]): PracticeLog {
  return days.reduce((log, day) => {
    const [year, month, date] = day.split('-').map(Number);
    return recordPractice(log, localDate(year, month, date), 5);
  }, EMPTY_PRACTICE_LOG);
}

const at = (iso: string): number => new Date(iso).getTime();
const seven = { hour: 19, minute: 0 };

describe('reminderTimeOf', () => {
  it('reads a stored minute of the day, and the default for anything else, as the native time()', () => {
    expect(reminderTimeOf(null)).toEqual(DEFAULT_REMINDER_TIME);
    expect(reminderTimeOf(1140)).toEqual({ hour: 19, minute: 0 });
    expect(reminderTimeOf(0)).toEqual({ hour: 0, minute: 0 });
    expect(reminderTimeOf(1439)).toEqual({ hour: 23, minute: 59 });
    expect(reminderTimeOf(1440)).toEqual(DEFAULT_REMINDER_TIME);
    expect(reminderTimeOf(-1)).toEqual(DEFAULT_REMINDER_TIME);
    expect(reminderTimeOf(7.5)).toEqual(DEFAULT_REMINDER_TIME);
  });
});

// The cases of the native PracticeReminderPolicyTest.
describe('nextReminderAt', () => {
  it('is today while the time is still ahead, else tomorrow', () => {
    inAthens(() => {
      expect(nextReminderAt(new Date('2026-09-25T18:59+03:00'), seven).getTime()).toBe(at('2026-09-25T19:00+03:00'));
      expect(nextReminderAt(new Date('2026-09-25T19:00+03:00'), seven).getTime()).toBe(at('2026-09-26T19:00+03:00'));
      expect(nextReminderAt(new Date('2026-09-25T23:30+03:00'), seven).getTime()).toBe(at('2026-09-26T19:00+03:00'));
    });
  });

  it('keeps the local time across the spring change', () => {
    inAthens(() => {
      expect(nextReminderAt(new Date('2026-03-28T19:30+02:00'), seven).getTime()).toBe(at('2026-03-29T19:00+03:00'));
    });
  });

  it('moves a time the clocks skip later by the gap', () => {
    inAthens(() => {
      expect(nextReminderAt(new Date('2026-03-29T01:00+02:00'), { hour: 3, minute: 30 }).getTime()).toBe(
        at('2026-03-29T04:30+03:00'),
      );
    });
  });

  it('fires a time that happens twice at its first occurrence', () => {
    inAthens(() => {
      expect(nextReminderAt(new Date('2026-10-25T01:00+03:00'), { hour: 3, minute: 30 }).getTime()).toBe(
        at('2026-10-25T03:30+03:00'),
      );
    });
  });
});

describe('reminderPlan', () => {
  it('sets one a day for 30 days, each with the streak the native reminder would name then', () => {
    inAthens(() => {
      const plan = reminderPlan(practised('2026-12-07', '2026-12-08'), new Date('2026-12-09T10:00+02:00'), seven);

      expect(REMINDER_DAYS).toBe(30);
      expect(plan).toHaveLength(30);
      expect(plan[0]).toEqual({ at: new Date('2026-12-09T19:00+02:00'), streak: 2 });
      // Not practised on the 9th: from the 10th the run is over.
      expect(plan[1]).toEqual({ at: new Date('2026-12-10T19:00+02:00'), streak: 0 });
      expect(plan.slice(1).every((reminder) => reminder.streak === 0)).toBe(true);
      expect(plan[29].at).toEqual(new Date('2027-01-07T19:00+02:00'));
    });
  });

  it('leaves out today once it is practised, and counts today in tomorrow’s streak', () => {
    inAthens(() => {
      const log = practised('2026-12-08', '2026-12-09');

      const before = reminderPlan(log, new Date('2026-12-09T10:00+02:00'), seven);
      expect(before).toHaveLength(29);
      expect(before[0]).toEqual({ at: new Date('2026-12-10T19:00+02:00'), streak: 2 });
      expect(before[1].streak).toBe(0);

      const after = reminderPlan(log, new Date('2026-12-09T20:00+02:00'), seven);
      expect(after).toHaveLength(30);
      expect(after[0]).toEqual({ at: new Date('2026-12-10T19:00+02:00'), streak: 2 });
    });
  });

  it('starts tomorrow when today’s time has passed, and with no practice says no streak', () => {
    inAthens(() => {
      const plan = reminderPlan(EMPTY_PRACTICE_LOG, new Date('2026-12-09T19:00+02:00'), seven, 2);

      expect(plan).toEqual([
        { at: new Date('2026-12-10T19:00+02:00'), streak: 0 },
        { at: new Date('2026-12-11T19:00+02:00'), streak: 0 },
      ]);
    });
  });

  it('sets each at the minute itself, whatever the seconds of now', () => {
    inAthens(() => {
      const plan = reminderPlan(EMPTY_PRACTICE_LOG, new Date('2026-12-09T10:00:37.250+02:00'), seven, 2);

      expect(plan.map(({ at }) => at.getTime())).toEqual([
        new Date('2026-12-09T19:00:00.000+02:00').getTime(),
        new Date('2026-12-10T19:00:00.000+02:00').getTime(),
      ]);
    });
  });

  it('keeps each day’s local time across a clock change, the skipped hour included', () => {
    inAthens(() => {
      // Athens skips 03:00–04:00 on 28 March 2027.
      const plan = reminderPlan(EMPTY_PRACTICE_LOG, new Date('2027-03-27T12:00+02:00'), { hour: 3, minute: 30 }, 3);

      expect(plan.map((reminder) => reminder.at)).toEqual([
        new Date('2027-03-28T04:30+03:00'),
        new Date('2027-03-29T03:30+03:00'),
        new Date('2027-03-30T03:30+03:00'),
      ]);
    });
  });
});
