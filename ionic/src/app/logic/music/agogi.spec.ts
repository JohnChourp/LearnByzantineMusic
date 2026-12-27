import { MAX_BPM as METRONOME_MAX, MIN_BPM as METRONOME_MIN } from '../../audio/metronome-schedule';
import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MAX_BPM, MIN_BPM } from '../trainer/melody-sequence';

import { AGOGES, agogesAt } from './agogi';

const names = (bpm: number) => agogesAt(bpm).map(({ name }) => name.replace('agogi_', ''));

describe('the αγωγές of the 1881 Committee (§ 10, p. 34)', () => {
  it('have in every language the same name in a line and on their own', () => {
    for (const strings of [el, en] as unknown as Readonly<Record<string, string>>[]) {
      for (const { name, title } of AGOGES) {
        // In English what it means follows in brackets, in the table alone: the line stays short beside a slider.
        expect(strings[title].split(' (')[0].toLowerCase(), title).toBe(strings[name]);
      }
    }
  });

  it('are five, with the numbers as printed, the χύμα up to twice the ταχεία', () => {
    expect(AGOGES.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['agogi_vradeia', 56, 80],
      ['agogi_mesi', 80, 100],
      ['agogi_metria', 100, 168],
      ['agogi_tacheia', 168, 208],
      ['agogi_chyma', 208, 416],
    ]);
  });

  it('give a tempo its name, both names at a shared number, and none under 56', () => {
    expect([56, 79, 81, 99, 101, 167, 169, 207, 209].map(names)).toEqual([
      ['vradeia'],
      ['vradeia'],
      ['mesi'],
      ['mesi'],
      ['metria'],
      ['metria'],
      ['tacheia'],
      ['tacheia'],
      ['chyma'],
    ]);
    expect([80, 100, 168, 208].map(names)).toEqual([
      ['vradeia', 'mesi'],
      ['mesi', 'metria'],
      ['metria', 'tacheia'],
      ['tacheia', 'chyma'],
    ]);
    expect([30, 40, 55].map(names)).toEqual([[], [], []]);
  });

  it('name every tempo that the metronome and the trainer reach from 56 up', () => {
    for (let bpm = Math.min(METRONOME_MIN, MIN_BPM); bpm <= Math.max(METRONOME_MAX, MAX_BPM); bpm++) {
      expect(agogesAt(bpm).length > 0, `${bpm}`).toBe(bpm >= 56);
    }
  });
});
