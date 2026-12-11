import { noteDate } from './note-date';

describe('noteDate (native formatEpoch)', () => {
  it('writes the local day and time with two digits each', () => {
    expect(noteDate(new Date(2026, 0, 9, 4, 5, 7).getTime())).toBe('09/01/2026 04:05:07');
    expect(noteDate(new Date(2026, 11, 31, 23, 59, 59).getTime())).toBe('31/12/2026 23:59:59');
  });
});
