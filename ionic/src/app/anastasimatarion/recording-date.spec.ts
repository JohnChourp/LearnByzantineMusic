import { recordingDates } from './recording-date';

// 9 December 2026, five past two in the afternoon.
const AFTERNOON = new Date(2026, 11, 9, 14, 5).getTime();
const MORNING = new Date(2026, 5, 7, 9, 30).getTime();

/** The native `DateFormat.getDateTimeInstance(MEDIUM, SHORT)`, as Android 15 writes it. */
describe('recordingDates', () => {
  it('writes the time in twelve hours or in twenty-four, as the phone does', () => {
    expect(recordingDates('el', false)(AFTERNOON)).toBe('9 Δεκ 2026 2:05\u202fμ.μ.');
    expect(recordingDates('el', true)(AFTERNOON)).toBe('9 Δεκ 2026 14:05');
    expect(recordingDates('en', false)(AFTERNOON)).toBe('Dec 9, 2026 2:05\u202fPM');
    expect(recordingDates('en', true)(AFTERNOON)).toBe('Dec 9, 2026 14:05');
    expect(recordingDates('el', true)(MORNING)).toBe('7 Ιουν 2026 09:30');
  });

  it('writes the time as the language does in a browser', () => {
    expect(recordingDates('en', undefined)(AFTERNOON)).toBe('Dec 9, 2026 2:05\u202fPM');
  });
});
