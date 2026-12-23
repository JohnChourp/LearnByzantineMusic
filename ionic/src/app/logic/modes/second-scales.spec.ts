import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MODES, modeOf } from '../music/mode';

import { CHROAI, chroaFits } from './chroai';
import { allIsonChoices, heldIson, isonBase, isonChoices, requestChoices } from './ison-drone';
import { ENHARMONIC, HARD_CHROMATIC, modeLadder, scaleOf } from './scales';
import { modeOfScaleKey, modeScale, modeScaleKey, secondScaleOf } from './second-scales';

describe('the second scales of the 1881 Committee (1amndjnwyb3, 8, 55, 56)', () => {
  /** Each φθόγγος of the middle octave, in μόρια from Νη. */
  const places = (key: string, second: boolean): Record<string, number> =>
    Object.fromEntries(
      modeLadder(modeScale(modeOf(key), second), 0)
        .steps.filter((step) => step.phthong.octave === 0)
        .map((step) => [step.phthong.name, step.moriaFromNi]),
    );

  it('has one for Πλ. Α΄, Πλ. Β΄ and Βαρύς, and the mode’s own for the rest', () => {
    expect(MODES.filter((mode) => secondScaleOf(mode)).map((mode) => mode.key)).toEqual([
      'plagal_first',
      'plagal_second',
      'varys',
    ]);
    for (const mode of MODES) {
      expect(modeScale(mode)).toBe(scaleOf(mode));
      if (!secondScaleOf(mode)) expect(modeScale(mode, true)).toBe(scaleOf(mode));
    }
  });

  it('fills the octave, and each tetrachord its 30 μόρια (§ 43, p. 46)', () => {
    for (const key of ['plagal_first', 'plagal_second']) {
      const { intervals } = modeScale(modeOf(key), true);
      expect(intervals.reduce((a, b) => a + b, 0)).toBe(72);
      expect(intervals[0] + intervals[1] + intervals[2]).toBe(30);
    }
    // Πλ. Α΄: the second from Κε to Πα΄; Πλ. Β΄: from Δι to Νη΄, joined to the first.
    expect(modeScale(modeOf('plagal_first'), true).intervals.slice(4)).toEqual([6, 12, 12]);
    expect(modeScale(modeOf('plagal_second'), true).intervals.slice(3, 6)).toEqual([12, 10, 8]);
  });

  it('Πλ. Α΄: diatonic up to Κε, and over it the φθόγγοι of Γ΄ (§ 88, p. 56; § 73, p. 53)', () => {
    const own = places('plagal_first', false);
    const second = places('plagal_first', true);
    for (const name of ['NI', 'PA', 'VOU', 'GA', 'DI', 'KE']) expect(second[name], name).toBe(own[name]);
    const third = places('third', false);
    expect(ENHARMONIC.intervals.slice(5)).toEqual([6, 12]);
    expect(second['ZO']).toBe(third['ZO']);
  });

  it('Πλ. Β΄: chromatic up to Δι, and from there the φθόγγοι of Δ΄ (note of § 96, p. 57)', () => {
    const own = places('plagal_second', false);
    const second = places('plagal_second', true);
    expect(modeScale(modeOf('plagal_second'), true).intervals.slice(0, 3)).toEqual(
      HARD_CHROMATIC.intervals.slice(0, 3),
    );
    for (const name of ['PA', 'VOU', 'GA', 'DI']) expect(second[name], name).toBe(own[name]);
    const fourth = places('fourth', false);
    for (const name of ['NI', 'DI', 'KE', 'ZO']) expect(second[name], name).toBe(fourth[name]);
  });

  it('Βαρύς: the diatonic φθόγγοι, on the low Ζω, with the papadic δεσπόζοντες (§ 103–106, pp. 58–59)', () => {
    const varys = modeOf('varys');
    expect(places('varys', true)).toEqual(places('first', false));
    expect(isonBase(varys, true).label).toBe('Ζω,');
    expect(isonBase(varys).label).toBe('Γα');
    const choices = requestChoices({ mode: varys, baseShiftMoria: 0, second: true })!;
    expect(choices.dominants.map((phthong) => phthong.label)).toEqual(['Πα', 'Γα', 'Δι']);
    expect(heldIson({ mode: varys, baseShiftMoria: 0, second: true })!.moriaFromNi).toBe(-8);
  });

  it('holds every φθόγγος of the ison, and every χρόα fits', () => {
    for (const mode of MODES.filter((m) => secondScaleOf(m))) {
      const scale = modeScale(mode, true);
      const choices = isonChoices(mode, modeLadder(scale, 0), true)!;
      expect(new Set(allIsonChoices(choices).map((phthong) => phthong.name)).size, mode.key).toBe(7);
      for (const chroa of CHROAI) expect(chroaFits(scale, chroa), `${mode.key} ${chroa.name}`).toBe(true);
    }
  });

  it('goes to the phone’s own code and back as one key', () => {
    const keys = MODES.flatMap((mode) =>
      (secondScaleOf(mode) ? [false, true] : [false]).map((s) => modeScaleKey(mode, s)),
    );
    expect(new Set(keys).size).toBe(11);
    expect(modeOfScaleKey('varys:second')).toEqual({ mode: modeOf('varys'), second: true });
    expect(modeOfScaleKey(modeScaleKey(modeOf('varys')))).toEqual({ mode: modeOf('varys'), second: false });
    // A plain key, from the home or the daily practice, says no scale; nor does one that the mode has not.
    for (const key of ['varys', 'varys:third']) expect(modeOfScaleKey(key)).toEqual({ mode: modeOf('varys') });
    expect(modeOfScaleKey(modeScaleKey(modeOf('first'), true))).toEqual({ mode: modeOf('first') });
    expect(modeOfScaleKey('first:second')).toEqual({ mode: modeOf('first') });
    for (const key of [null, undefined, '', 'ninth', 'ninth:second']) expect(modeOfScaleKey(key)).toBeNull();
  });

  it('names only strings that exist, in Greek and in English', () => {
    for (const strings of [el, en] as Record<string, unknown>[]) {
      for (const second of MODES.flatMap((mode) => secondScaleOf(mode) ?? [])) {
        const keys = [second.ownLabel, second.label, second.note, second.selectorGenus ?? second.label];
        for (const key of keys) expect(typeof strings[key], key).toBe('string');
        expect(strings[second.ownLabel]).not.toBe(strings[second.label]);
      }
    }
  });
});
