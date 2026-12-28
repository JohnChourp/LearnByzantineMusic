import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import theoryFixture from '../fixtures/modes-theory.json';
import { MODES } from '../music/mode';

import {
  EIGHT_MODES,
  MIN_SEGMENT_PX,
  MODE_THEORY,
  PILL_HEIGHT_PX,
  baseIndices,
  boundaries,
  eightModeScale,
  eightModesIndexOf,
  genusAccent,
  indexForY,
  moriaFromNearestBaseBelow,
  rungsOf,
  segmentHeights,
} from './eight-modes';
import { LADDER_OCTAVES, modeLadder, scaleOf } from './scales';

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
      keys.push(theory.modulations, theory.attractions, theory.phthores, 'mode_theory_phthores_rule');
      for (const style of theory.styleRows) keys.push(...Object.values(style));
    }
    for (const table of strings) {
      expect(keys.filter((key) => !(key in table))).toEqual([]);
    }
    expect(Object.keys(MODE_THEORY).sort()).toEqual(EIGHT_MODES.map((row) => row.mode.key).sort());
  });

  it('reads for every field of every ήχος the string the native table reads, but the base and the range, which the native card has not', () => {
    const read = Object.entries(MODE_THEORY).map(([mode, theory]) => ({
      mode,
      styles: theory.styleRows.map((row) => [
        row.styleName,
        row.system,
        row.dominants,
        row.cadences,
        row.finalCadences,
      ]),
      modulations: theory.modulations,
      attractions: theory.attractions,
      phthores: theory.phthores,
      phthoraSigns: theory.phthoraSigns.map((sign) => sign.codePointAt(0)!.toString(16)),
    }));
    const byMode = (rows: { mode: string }[]) => [...rows].sort((a, b) => (a.mode < b.mode ? -1 : 1));
    expect(byMode(read)).toEqual(byMode(theoryFixture.data.modes));
  });

  it('gives each of the three fields its own text (1amndjnwybd)', () => {
    // Until 2026-12-23 the dominants were shown as the cadences and the final cadences too.
    const third = MODE_THEORY['third'].styleRows[1];
    const greek = strings[0];
    expect([third.dominants, third.cadences, third.finalCadences].map((key) => greek[key])).toEqual([
      'Γα, Κε',
      'Ατελείς: Γα, Κε\nΕντελείς: Πα, Κε',
      'Γα',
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

  it('marks the φθόγγος of the ison in every octave of the three, as the native ladder', () => {
    // Top → bottom. The ladder starts and ends on the φθόγγος its scale is built from ([rungsOf] its base), so a base
    // that is another one has a rung less.
    const marked = MODES.map((mode) => {
      const ladder = modeLadder(mode, 0);
      expect(ladder.labels).toHaveLength(22);
      expect([...rungsOf(ladder, scaleOf(mode).base)]).toEqual([0, 7, 14, 21]);
      return [mode.key, [...baseIndices(mode, ladder)].map((index) => ladder.labels[index]).join(' ')];
    });
    expect(Object.fromEntries(marked)).toEqual({
      first: 'Πα΄΄ Πα΄ Πα Πα,',
      second: 'Δι΄ Δι Δι,',
      third: 'Γα΄ Γα Γα,',
      fourth: 'Δι΄ Δι Δι,',
      plagal_first: 'Κε΄ Κε Κε,',
      plagal_second: 'Πα΄΄ Πα΄ Πα Πα,',
      varys: 'Γα΄ Γα Γα,',
      plagal_fourth: 'Νη΄΄ Νη΄ Νη',
    });
  });

  it('measures each φθόγγος from the base below it', () => {
    const intervals = [10, 8, 12];
    expect(moriaFromNearestBaseBelow(intervals, new Set([3]))).toEqual([30, 20, 12, 0]);
    // Under every base: from the base an octave lower, since the ladder repeats; a whole octave under, nothing.
    expect(moriaFromNearestBaseBelow(intervals, new Set([0]))).toEqual([0, 62, 54, 42]);
    expect(moriaFromNearestBaseBelow([40, 32, 10], new Set([0]))).toEqual([0, 32, null, null]);
    expect(moriaFromNearestBaseBelow(intervals, new Set())).toEqual([null, null, null, null]);
  });

  it('tells a screen reader the same distance for a φθόγγος in every octave', () => {
    for (const mode of MODES) {
      const ladder = modeLadder(mode, 0);
      const intervals = scaleOf(mode).repeatedIntervals(LADDER_OCTAVES).reverse();
      const distances = moriaFromNearestBaseBelow(intervals, baseIndices(mode, ladder));
      const byName = new Map<string, Set<number | null>>();
      ladder.steps.forEach(({ phthong }, i) =>
        byName.set(phthong.name, (byName.get(phthong.name) ?? new Set()).add(distances[i])),
      );
      for (const [name, found] of byName) {
        expect(found.size, `${mode.key} ${name}`).toBe(1);
        expect([...found][0], `${mode.key} ${name}`).not.toBeNull();
      }
    }
  });
});
