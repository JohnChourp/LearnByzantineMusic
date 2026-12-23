import { heldIson } from '../modes/ison-drone';
import { misfitOnPlagalSecond } from '../modes/misfit-scale.testing';
import { modeOf } from '../music/mode';
import { PHTHONG_NAMES, type PhthongName } from '../music/phthong';

import { singAlongIsonFrequencyHz } from './sing-along';
import { trainerNote } from './trainer-note';
import { TrainerScale } from './trainer-scale';

/** The χρόα of a whole melody in the Melody Trainer (ClickUp 1amndjnu39n). */
describe('a χρόα on the Trainer scale', () => {
  const FIRST = modeOf('first');
  const moria = (higher: number, lower: number) => (72 * Math.log2(higher / lower)).toFixed(6);
  const hz = (scale: TrainerScale, name: PhthongName, octave = 0) => scale.frequencyHz(trainerNote(name, octave));

  it('plays Α΄ with Κλιτόν with Βου 4 and Γα 8 μόρια higher, and every other φθόγγος where it was', () => {
    const plain = new TrainerScale(FIRST);
    const kliton = plain.withChroa('KLITON');
    const moved = PHTHONG_NAMES.map((name) => [name, Number(moria(hz(kliton, name), hz(plain, name)))]);
    expect(moved).toEqual([
      ['NI', 0],
      ['PA', 0],
      ['VOU', 4],
      ['GA', 8],
      ['DI', 0],
      ['KE', 0],
      ['ZO', 0],
    ]);
  });

  it('hears a Γα sung with Κλιτόν as Γα in tune, where the plain scale takes it for Δι', () => {
    const plain = new TrainerScale(FIRST);
    const kliton = plain.withChroa('KLITON');
    const sung = hz(kliton, 'GA');
    const heard = kliton.match(sung)!;
    expect(heard.phthong).toBe('GA');
    expect(heard.deviationMoria).toBeCloseTo(0, 9);
    expect(plain.match(sung)?.phthong).toBe('DI');
  });

  it('keeps the centre at its pitch in every octave when the χρόα moves Νη (Ζυγός on Πλ. Β΄)', () => {
    const plain = new TrainerScale(modeOf('plagal_second'), 4, -2);
    const zygos = plain.withChroa('ZYGOS');
    for (const octave of [-1, 0, 1]) {
      expect(hz(zygos, 'DI', octave)).toBeCloseTo(hz(plain, 'DI', octave), 9);
    }
    expect(hz(zygos, 'NI')).not.toBeCloseTo(hz(plain, 'NI'), 3);
  });

  it('leaves the ήχος as it is with a χρόα that does not fit it', () => {
    onTestFinished(misfitOnPlagalSecond());
    const plain = new TrainerScale(modeOf('plagal_second'));
    const spathi = plain.withChroa('SPATHI');
    expect(spathi.ladder.steps.map((step) => step.frequencyHz)).toEqual(plain.ladder.steps.map((s) => s.frequencyHz));
  });

  it('holds the ison of «Ψάλλε μαζί» on the χρόα’s ladder, as the 8 Ήχοι page does', () => {
    const scale = new TrainerScale(modeOf('plagal_first'), 2, 0, 'SPATHI');
    const expected = heldIson({ mode: scale.mode!, baseShiftMoria: 2, chroa: 'SPATHI' })!.frequencyHz;
    expect(singAlongIsonFrequencyHz(scale)).toBe(expected);
  });

  it('has no χρόα on «Διατονικός», and tells scales apart by their χρόα', () => {
    expect(() => new TrainerScale(null, 0, 0, 'KLITON')).toThrow();
    const plain = new TrainerScale(FIRST);
    expect(plain.chroa).toBeNull();
    expect(plain.withChroa('KLITON').equals(plain)).toBe(false);
    expect(plain.withChroa('KLITON').equals(new TrainerScale(FIRST, 0, 0, 'KLITON'))).toBe(true);
    expect(plain.withChroa('KLITON').withChroa(null).equals(plain)).toBe(true);
  });
});
