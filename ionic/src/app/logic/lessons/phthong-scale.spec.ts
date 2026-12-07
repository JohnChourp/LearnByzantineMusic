import { PHTHONG_DISPLAY } from '../music/phthong';

import { BY_ALPHABET, OCTAVE, STAIRCASE_TOP, nextStaircaseStep, phthongAt, phthongNameKey } from './phthong-scale';

/** The native `PhthongScaleTest` and the staircase of «Ονόματα Φθόγγων» (ClickUp 1amndjntq9b). */
describe('the phthong scale', () => {
  it('has the seven phthongs in scale order, and in the order of the alphabet', () => {
    expect(OCTAVE).toEqual(['NI', 'PA', 'VOU', 'GA', 'DI', 'KE', 'ZO']);
    expect(BY_ALPHABET.map((p) => PHTHONG_DISPLAY[p].sourceLetter)).toEqual(['Α', 'Β', 'Γ', 'Δ', 'Ε', 'Ζ', 'Η']);
  });

  it('wraps across octaves in both directions', () => {
    expect(phthongAt(0)).toBe('NI');
    expect(phthongAt(6)).toBe('ZO');
    expect(phthongAt(7)).toBe('NI');
    expect(phthongAt(8)).toBe('PA');
    expect(phthongAt(-1)).toBe('ZO');
    expect(phthongAt(-7)).toBe('NI');
    expect(phthongAt(-8)).toBe('ZO');
  });

  it('names each phthong by its theory-prose key', () => {
    expect(OCTAVE.map(phthongNameKey)).toEqual([
      'phthong_ni',
      'phthong_pa',
      'phthong_bou',
      'phthong_ga',
      'phthong_di',
      'phthong_ke',
      'phthong_zo',
    ]);
  });

  it('climbs the staircase to the top, comes down to the bottom, and climbs again', () => {
    let state = { step: 0, ascending: true };
    const seen: number[] = [];
    for (let i = 0; i < 2 * STAIRCASE_TOP + 1; i++) {
      state = nextStaircaseStep(state.step, state.ascending);
      seen.push(state.step);
    }
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0, 1]);
    expect(state.ascending).toBe(true);
  });
});
