import { frequencyHz } from '../../audio/tuning';
import { PHTHONG_DISPLAY } from '../music/phthong';

import { DIATONIC, modeLadder } from './scales';
import { PENTACHORD, SYSTEM_SPANS, SYSTEM_STEP_MS, SYSTEMS_ROWS, systemCues } from './systems';

describe('the διαπασών and the τροχός of the 1881 Committee (ClickUp 1amndjnwybb)', () => {
  const labels = SYSTEMS_ROWS.map((row) => row.phthong.label);
  const row = (label: string) => SYSTEMS_ROWS[labels.indexOf(label)];

  it('three similar pentachords, Πα–Κε, one above it and one under it', () => {
    // § 49, note, pp. 47–48: Πα Βου Γα Δι Κε; § 56, pp. 49–50: 5, 4, 6 and 6 τμήματα, doubled.
    expect(PENTACHORD).toEqual([5, 4, 6, 6].map((tmimata) => 2 * tmimata));
    expect(labels).toEqual(
      ['Δι,', 'Κε,', 'Ζω,', 'Νη', 'Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω', 'Νη΄', 'Πα΄', 'Βου΄'], // prettier-ignore
    );
    const steps = SYSTEMS_ROWS.slice(1).map((next, i) => next.trochos - SYSTEMS_ROWS[i].trochos);
    expect(steps).toEqual([...PENTACHORD, ...PENTACHORD, ...PENTACHORD]);
    // The pentachord in the middle is the scale's own.
    for (const name of ['Πα', 'Βου', 'Γα', 'Δι', 'Κε']) expect(row(name).trochos, name).toBe(row(name).diapason);
  });

  it('the διαπασών is the ladder of the 8 Ήχοι', () => {
    const ladder = modeLadder(DIATONIC, 0);
    for (const { phthong, diapason } of SYSTEMS_ROWS) {
      expect(diapason, phthong.label).toBe(ladder.stepFor(phthong)!.moriaFromNi);
    }
  });

  it('each φθόγγος is taken as the book says', () => {
    const taken = SYSTEMS_ROWS.map(({ takenAs }) => takenAs && PHTHONG_DISPLAY[takenAs].displayName);
    // The note of § 49: over Κε, Κε is Πα; under Πα, Πα is Κε. The note of § 80, p. 54: the high Πα is Δι.
    expect(taken).toEqual(['Πα', 'Βου', 'Γα', 'Δι', 'Κε', null, null, null, 'Πα', 'Βου', 'Γα', 'Δι', 'Κε']);
  });

  it('three φθόγγοι stand elsewhere', () => {
    const moved = SYSTEMS_ROWS.filter((each) => each.trochos !== each.diapason);
    expect(moved.map((each) => [each.phthong.label, each.trochos - each.diapason])).toEqual([
      ['Κε,', -2],
      ['Ζω,', -4],
      ['Βου΄', 2],
    ]);
  });

  it('the part that repeats goes from Πα to Πα΄ and from Πα to Κε', () => {
    const ends = (system: 'diapason' | 'trochos') => SYSTEM_SPANS[system].map((index) => labels[index]);
    expect([ends('diapason'), ends('trochos')]).toEqual([
      ['Πα', 'Πα΄'],
      ['Πα', 'Κε'],
    ]);
  });

  it('the heirmologic πλ. Α΄ goes down from Κε as a διαπασών, not as the τροχός', () => {
    // § 91–92, p. 56: from Κε as from Πα, up to Βου΄ «as Κε» and down to Γα «as Ζω». Ζω–Νη is 4 τμήματα, Νη–Πα 6.
    const { intervals } = DIATONIC;
    const underPa = -(intervals[6] + intervals[5]);
    const overPa = intervals.slice(0, 4).reduce((a, b) => a + b, 0);
    expect(row('Βου΄').trochos - row('Κε').trochos).toBe(overPa);
    expect([underPa, row('Γα').trochos - row('Κε').trochos]).toEqual([-20, -24]);
  });

  it('«Άκου» plays every φθόγγος from the lowest up and holds the last one twice as long', () => {
    for (const system of ['diapason', 'trochos'] as const) {
      const cues = systemCues(system);
      expect(cues.slice(0, -1)).toEqual(
        SYSTEMS_ROWS.map((each, note) => ({
          type: 'sound',
          atMillis: note * SYSTEM_STEP_MS,
          note,
          frequencyHz: frequencyHz(each[system]),
        })),
      );
      expect(cues.at(-1)).toEqual({ type: 'end', atMillis: 14 * SYSTEM_STEP_MS });
    }
  });
});
