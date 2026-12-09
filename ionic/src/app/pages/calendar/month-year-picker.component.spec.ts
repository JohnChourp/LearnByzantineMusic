import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import type { YearMonth } from '../../logic/calendar/local-date';

import { MonthYearPickerComponent } from './month-year-picker.component';

/** The native `MonthYearPickerDialog`, on the component's own state; the e2e run opens the dialog itself. */
describe('MonthYearPickerComponent (native MonthYearPickerDialog)', () => {
  let fixture: ComponentFixture<MonthYearPickerComponent>;
  let picker: MonthYearPickerComponent;

  function open(opening: YearMonth | null): void {
    fixture.componentRef.setInput('opening', opening);
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MonthYearPickerComponent], providers: [provideAppTransloco()] });
    fixture = TestBed.createComponent(MonthYearPickerComponent);
    picker = fixture.componentInstance;
    fixture.componentRef.setInput('monthNames', []);
    fixture.componentRef.setInput('monthShortNames', []);
  });

  it('opens on the visible month', () => {
    open({ year: 2026, month: 12 });

    expect([picker.year(), picker.month()]).toEqual([2026, 12]);
  });

  it('forgets what was picked and not applied, the next time it opens', () => {
    const december: YearMonth = { year: 2026, month: 12 };
    open(december);
    picker.year.set(2030);
    picker.month.set(3);

    open(null);
    // While it closes it still shows what it had.
    expect([picker.year(), picker.month()]).toEqual([2030, 3]);

    // On the same month again, and then on another.
    open(december);
    expect([picker.year(), picker.month()]).toEqual([2026, 12]);
    open(null);
    open({ year: 2027, month: 1 });
    expect([picker.year(), picker.month()]).toEqual([2027, 1]);
  });

  it('offers the years 1900 to 2100, and opens inside them', () => {
    expect([picker.minYear, picker.maxYear]).toEqual([1900, 2100]);

    open({ year: 1850, month: 5 });
    expect([picker.year(), picker.month()]).toEqual([1900, 5]);

    open({ year: 2150, month: 6 });
    expect([picker.year(), picker.month()]).toEqual([2100, 6]);
  });
});
