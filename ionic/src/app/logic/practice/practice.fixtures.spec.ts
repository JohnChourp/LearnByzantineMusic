import { compareDates, formatLocalDate, parseLocalDate } from '../calendar/local-date';
import codecFixture from '../fixtures/practice-codec.json';
import completionFixture from '../fixtures/practice-completion.json';
import sessionFixture from '../fixtures/practice-daily-session.json';
import logFixture from '../fixtures/practice-log.json';
import reminderFixture from '../fixtures/practice-reminder.json';
import summaryFixture from '../fixtures/practice-summary.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  NO_TONE_FALLBACK,
  type PracticeStep,
  type SessionMove,
  dailySessionPlan,
  onEndSession,
  onNextStep,
} from './daily-session';
import {
  EMPTY_PRACTICE_LOG,
  MAX_SESSION_MINUTES,
  type PracticeLog,
  completeSession,
  localDateAt,
  practisedDays,
  recordPractice,
  sessionMinutes,
} from './practice-log';
import { PRACTICE_LOG_SCHEMA_VERSION, decodePracticeLog, encodePracticeLog } from './practice-log-codec';
import { DEFAULT_REMINDER_TIME, shouldNotifyPractice } from './practice-reminder-policy';
import { PRACTICE_WEEK_DAYS, practiceSummary } from './practice-summary';

type Row = readonly [string, number, number];

/** A log as the fixtures write it: [date, sessions, minutes], oldest first. */
function rows(log: PracticeLog): Row[] {
  return [...log.days]
    .map(([key, day]) => [key, day.sessions, day.minutes] as const)
    .sort((a, b) => compareDates(date(a[0]), date(b[0])));
}

function logOf(fixtureRows: readonly (readonly unknown[])[]): PracticeLog {
  return {
    days: new Map(
      fixtureRows.map(([key, sessions, minutes]) => [
        String(key),
        { sessions: Number(sessions), minutes: Number(minutes) },
      ]),
    ),
  };
}

function date(text: string) {
  const parsed = parseLocalDate(text);
  if (parsed == null) {
    throw new Error(`${text} is not a date`);
  }
  return parsed;
}

/**
 * `PracticeLogCodecTest`, `PracticeStreakTest`, `PracticeWeekTest`, `DailySessionTest` and the pure part of
 * `PracticeReminderPolicyTest`: the log, its stored JSON, the streak and chart, and the daily session.
 */
describe('practice against the Kotlin fixtures', () => {
  it('records sessions and counts their minutes the native way', () => {
    expect(MAX_SESSION_MINUTES).toBe(logFixture.data.maxSessionMinutes);
    let log = EMPTY_PRACTICE_LOG;
    const records = logFixture.data.records.map(([day, minutes]) => {
      log = recordPractice(log, date(String(day)), Number(minutes));
      return [day, minutes, rows(log), [...practisedDays(log)].sort((a, b) => compareDates(date(a), date(b)))];
    });
    expect(fixtureMismatches(records, logFixture.data.records)).toEqual([]);
    const [fullRows, added, wrappedRows, wrappedDays] = logFixture.data.wrap as [
      unknown[][],
      number,
      unknown[][],
      string[],
    ];
    const wrapped = recordPractice(logOf(fullRows), date('2026-09-20'), added);
    expect(fixtureMismatches([rows(wrapped), [...practisedDays(wrapped)]], [wrappedRows, wrappedDays])).toEqual([]);
    const minutes = logFixture.data.sessionMinutes.map(([elapsed]) => [elapsed, sessionMinutes(elapsed)]);
    expect(fixtureMismatches(minutes, logFixture.data.sessionMinutes)).toEqual([]);
  });

  it('reads stored logs the way the native codec does', () => {
    expect(PRACTICE_LOG_SCHEMA_VERSION).toBe(codecFixture.data.schemaVersion);
    const decoded = codecFixture.data.decode.map(([text]) => [text, rows(decodePracticeLog(text as string | null))]);
    expect(fixtureMismatches(decoded, codecFixture.data.decode)).toEqual([]);
  });

  it('writes the same JSON, keys in the order Android writes them', () => {
    for (const [fixtureRows, kotlinText] of codecFixture.data.encode) {
      const text = encodePracticeLog(logOf(fixtureRows as unknown[][]));
      // The JVM's org.json does not promise Android's key order, so the content is compared parsed …
      expect(JSON.parse(text)).toEqual(JSON.parse(String(kotlinText)));
      // … and the order is the one `PracticeLogCodec.encode` puts them in, which Android's org.json keeps.
      const parsed = JSON.parse(text) as { days: object[] };
      expect(Object.keys(parsed)).toEqual(['schemaVersion', 'days']);
      parsed.days.forEach((day) => expect(Object.keys(day)).toEqual(['date', 'sessions', 'minutes']));
      expect(rows(decodePracticeLog(text))).toEqual(fixtureRows);
    }
  });

  it('computes the streak, the best run and the weekly chart for every case', () => {
    expect(PRACTICE_WEEK_DAYS).toBe(summaryFixture.data.weekDays);
    const actual = summaryFixture.data.cases.map(([fixtureRows, today]) => {
      const summary = practiceSummary(logOf(fixtureRows as unknown[][]), date(String(today)));
      return [
        fixtureRows,
        today,
        [
          summary.streak,
          summary.practisedToday,
          summary.bestStreak,
          summary.week.map((bar) => [formatLocalDate(bar.date), bar.minutes, bar.sessions]),
        ],
      ];
    });
    expect(fixtureMismatches(actual, summaryFixture.data.cases)).toEqual([]);
  });

  it('counts a completed session for the day on the clock, in its time zone', () => {
    const before = logOf(completionFixture.data.before);
    const actual = completionFixture.data.cases.map(([startedAt, now, zone]) => {
      const today = localDateAt(Number(now), String(zone));
      return [
        startedAt,
        now,
        zone,
        formatLocalDate(today),
        rows(completeSession(before, today, Number(startedAt), Number(now))),
      ];
    });
    expect(fixtureMismatches(actual, completionFixture.data.cases)).toEqual([]);
  });

  it('reminds only when switched on and not practised today', () => {
    const { hour, minute } = DEFAULT_REMINDER_TIME;
    expect(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`).toBe(
      reminderFixture.data.defaultTime,
    );
    const actual = reminderFixture.data.shouldNotify.map(([enabled, practised]) => [
      enabled,
      practised,
      shouldNotifyPractice(enabled, practised),
    ]);
    expect(fixtureMismatches(actual, reminderFixture.data.shouldNotify)).toEqual([]);
  });

  it('plans the daily session and moves through it the native way', () => {
    const step = (s: PracticeStep): unknown[] => {
      switch (s.kind) {
        case 'Apichima':
        case 'Voice':
          return [s.kind, s.minutes, s.mode.name, s.noToneThisWeek];
        case 'Rhythm':
          return [s.kind, s.minutes];
        case 'NextLesson':
          return [s.kind, s.minutes, s.lessonId];
      }
    };
    const move = (m: SessionMove): unknown => (m.kind === 'GoTo' ? ['GoTo', m.index] : m.kind);
    expect(NO_TONE_FALLBACK.name).toBe(sessionFixture.data.noToneFallback);
    const plans = sessionFixture.data.plans.map(([tone, lesson]) => [
      tone,
      lesson,
      dailySessionPlan(tone as number | null, lesson as string | null).map(step),
    ]);
    expect(fixtureMismatches(plans, sessionFixture.data.plans)).toEqual([]);
    const moves = sessionFixture.data.moves.map(([index, count]) => [
      index,
      count,
      move(onNextStep(Number(index), Number(count))),
      move(onEndSession(Number(index), Number(count))),
    ]);
    expect(fixtureMismatches(moves, sessionFixture.data.moves)).toEqual([]);
  });
});
