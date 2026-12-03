import fixture from '../fixtures/calendar-opening.json';
import { fixtureMismatches } from '../testing/fixture-match';

import { formatLocalDate, formatYearMonth, parseLocalDate } from './local-date';
import { resolveCalendarOpening } from './opening-selection';

/** `CalendarOpeningSelectionTest`, with every way `LocalDate.parse` and `YearMonth.parse` refuse text. */
describe('the calendar’s opening selection against the Kotlin fixtures', () => {
  it('resolves every saved date and month the native way', () => {
    const actual = fixture.data.cases.map(([date, month, today]) => {
      const selection = resolveCalendarOpening(date, month, parseLocalDate(String(today)) ?? fail());
      return [date, month, today, formatLocalDate(selection.date), formatYearMonth(selection.month)];
    });
    expect(fixtureMismatches(actual, fixture.data.cases)).toEqual([]);
  });
});

function fail(): never {
  throw new Error('fixture today does not parse');
}
