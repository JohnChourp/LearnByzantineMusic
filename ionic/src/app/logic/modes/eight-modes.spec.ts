import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';

import {
  EIGHT_MODES,
  MIN_SEGMENT_PX,
  MODE_THEORY,
  PILL_HEIGHT_PX,
  boundaries,
  eightModeScale,
  eightModesIndexOf,
  genusAccent,
  indexForY,
  moriaFromNearestBaseBelow,
  segmentHeights,
  tonicIndices,
} from './eight-modes';
import { modeLadder } from './scales';

const strings = [el, en] as unknown as Record<string, string>[];

describe('the «8 Ήχοι» catalogue (native EightModeUiModels, ModeTheoryCatalog)', () => {
  it('lists the eight modes grouped by γένος, not in the order of the cycle', () => {
    expect(EIGHT_MODES.map((row) => row.mode.key)).toEqual([
      'first',
      'fourth',
      'plagal_first',
      'plagal_fourth',
      'third',
      'varys',
      'second',
      'plagal_second',
    ]);
    expect(EIGHT_MODES.map((row) => genusAccent(eightModeScale(row).genus).accent)).toEqual([
      'gold',
      'gold',
      'gold',
      'gold',
      'orange',
      'orange',
      'purple',
      'blue',
    ]);
  });

  it('finds a row by its key, never by a tone index', () => {
    expect(eightModesIndexOf('second')).toBe(6);
    expect(eightModesIndexOf('plagal_fourth')).toBe(3);
    expect(eightModesIndexOf('nope')).toBeNull();
    expect(eightModesIndexOf(null)).toBeNull();
  });

  it('only the Δ΄ has an alternative απήχημα', () => {
    expect(EIGHT_MODES.filter((row) => row.apichimaAlternative).map((row) => row.mode.key)).toEqual(['fourth']);
  });

  it('names only strings that exist, in Greek and in English', () => {
    const keys = EIGHT_MODES.flatMap((row) => [
      row.selectorName,
      row.selectorGenus,
      row.apichima,
      row.apichimaSyllables,
      ...[row.apichimaAlternative, row.apichimaAlternativeSyllables].filter((key): key is string => key !== null),
    ]);
    for (const theory of Object.values(MODE_THEORY)) {
      keys.push(theory.modulations, theory.attractions, theory.phthores);
      for (const style of theory.styleRows) keys.push(style.styleName, style.system, style.dominantsCadences);
    }
    for (const table of strings) {
      expect(keys.filter((key) => !(key in table))).toEqual([]);
    }
    expect(Object.keys(MODE_THEORY).sort()).toEqual(EIGHT_MODES.map((row) => row.mode.key).sort());
  });

  it('gives the Γ΄ its φθορές and the Βαρύς no eirmologic dominants, as the native table', () => {
    expect(MODE_THEORY['third'].phthores).toBe('mode_theory_phthores_third');
    expect(MODE_THEORY['first'].phthores).toBe('mode_theory_not_specified');
    expect(MODE_THEORY['varys'].styleRows[0].dominantsCadences).toBe('mode_theory_not_specified');
    expect(MODE_THEORY['plagal_fourth'].styleRows.map((row) => row.system)).toEqual([
      'mode_theory_system_octave',
      'mode_theory_system_tetrachord',
      'mode_theory_not_specified',
    ]);
  });
});

describe('the ladder geometry (native ModeScaleDiagram)', () => {
  it('draws the μόρια 4 px each, with a floor for the number', () => {
    expect(segmentHeights([12, 10, 4])).toEqual([48, 40, MIN_SEGMENT_PX]);
    expect(boundaries([48, 40])).toEqual([PILL_HEIGHT_PX / 2, 61, 101]);
  });

  it('maps a touch to the nearest φθόγγος, and past an end to none', () => {
    const centres = [13, 61, 101];
    expect(indexForY(0, centres, 114)).toBe(0);
    expect(indexForY(40, centres, 114)).toBe(1);
    expect(indexForY(90, centres, 114)).toBe(2);
    expect(indexForY(-1, centres, 114)).toBe(-1);
    expect(indexForY(115, centres, 114)).toBe(-1);
  });

  it('marks the base in every octave of the three', () => {
    const scale = eightModeScale(EIGHT_MODES[0]);
    const ladder = modeLadder(scale, 0);
    expect(ladder.labels).toHaveLength(22);
    expect([...tonicIndices(ladder, scale)]).toEqual([0, 7, 14, 21]);
    expect(ladder.steps[0].phthong.name).toBe('PA');
    expect(ladder.steps[21].phthong.name).toBe('PA');
  });

  it('measures each φθόγγος from the base below it', () => {
    const intervals = [10, 8, 12];
    expect(moriaFromNearestBaseBelow(intervals, new Set([3]))).toEqual([30, 20, 12, 0]);
    expect(moriaFromNearestBaseBelow(intervals, new Set([0]))).toEqual([0, null, null, null]);
  });
});
