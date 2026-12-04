import { type CalendarCelebration, CalendarRepository } from './celebrations';
import { lengthOfMonth, localDate } from './local-date';

/** `CalendarMonthCoverageTest`'s hand-built repositories, through `CalendarRepository.of`. */
describe('a repository built from dates', () => {
  const feast: CalendarCelebration = {
    title: 'x',
    type: 'religious_observance',
    isOfficialNonWorking: false,
    isHalfDay: false,
    description: '',
    priority: 0,
  };
  const covering = (...days: [number, number, number][]) =>
    CalendarRepository.of(days.map(([y, m, d]) => [localDate(y, m, d), [feast]] as const));
  const fullMonth = (year: number, month: number): [number, number, number][] =>
    Array.from({ length: lengthOfMonth(year, month) }, (_, i) => [year, month, i + 1]);

  it('finds a day by its date', () => {
    const repository = covering([2025, 1, 5]);
    expect(repository.celebrations(localDate(2025, 1, 5))).toEqual([feast]);
    expect(repository.hasSpecialCelebration(localDate(2025, 1, 5))).toBe(true);
  });

  it('tells none, partial and complete months apart, with February’s own length', () => {
    expect(covering([2025, 1, 5]).monthCoverage({ year: 1975, month: 6 })).toBe('NONE');
    expect(covering([1975, 6, 24], [1975, 6, 29]).monthCoverage({ year: 1975, month: 6 })).toBe('PARTIAL');
    expect(covering(...fullMonth(2024, 2)).monthCoverage({ year: 2024, month: 2 })).toBe('COMPLETE');
    expect(covering(...fullMonth(2024, 2).slice(0, 28)).monthCoverage({ year: 2024, month: 2 })).toBe('PARTIAL');
    expect(covering(...fullMonth(2024, 2)).isOrdinaryDayKnown(localDate(2024, 2, 10))).toBe(true);
  });
});
