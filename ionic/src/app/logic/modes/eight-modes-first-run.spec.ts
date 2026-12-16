import { TOUR_STOPS, nextFirstRun } from './eight-modes-first-run';

describe('nextFirstRun (native EightModesFirstRun)', () => {
  it('offers the voice test first, then the tour, then nothing', () => {
    expect(nextFirstRun(false, false)).toBe('VOICE_TEST_OFFER');
    expect(nextFirstRun(false, true)).toBe('VOICE_TEST_OFFER');
    expect(nextFirstRun(true, false)).toBe('TOUR');
    expect(nextFirstRun(true, true)).toBe('NOTHING');
  });

  it('shows nothing on a page that opens busy', () => {
    expect(nextFirstRun(false, false, true)).toBe('NOTHING');
  });

  it('has the native four stops in order, and «Χρόα» after the ladder', () => {
    expect(TOUR_STOPS.map((stop) => stop.key)).toEqual(['mode', 'diagram', 'chroa', 'ison', 'mirror']);
  });
});
