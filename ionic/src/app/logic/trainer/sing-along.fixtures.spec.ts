import fixture from '../fixtures/trainer-sing-along.json';
import {
  allIsonChoices,
  heldIson,
  isonBase,
  isonBaseLabelIndex,
  isonChoices,
  isonDominants,
  isonFrequencyHz,
  usualDominants,
} from '../modes/ison-drone';
import { DIATONIC, modeLadder } from '../modes/scales';
import { modeOf } from '../music/mode';
import { Phthong } from '../music/phthong';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  DEFAULT_SING_ALONG_VOLUMES,
  guidePercent,
  singAlongIsonFrequencyHz,
  singAlongIsonPhthong,
  singAlongLineLabel,
  singAlongVolumes,
} from './sing-along';
import { TrainerScale } from './trainer-scale';
import { noteOf, noteRow, phthongRow, scaleOfKey, stepRow } from './trainer.testing';

/** `SingAlongTest` and `IsonDrone*Test`: the ison under «Ψάλλε μαζί» and the ison picker of every mode. */
describe('«Ψάλλε μαζί» and the ison against the Kotlin fixtures', () => {
  const data = fixture.data;

  it('holds the ison where the native loop does', () => {
    const rows = data.scales.map(([key]) => {
      const scale = scaleOfKey(key as unknown[]);
      return [key, phthongRow(singAlongIsonPhthong(scale)), singAlongIsonFrequencyHz(scale)];
    });
    expect(fixtureMismatches(rows, data.scales)).toEqual([]);
  });

  it('labels the line, sets the guide and checks the volumes as the native loop', () => {
    const labels = data.lineLabel.map(([row, show]) => {
      const note = noteOf(row as unknown[]);
      return [noteRow(note), show, singAlongLineLabel(note, Boolean(show))];
    });
    expect(fixtureMismatches(labels, data.lineLabel)).toEqual([]);
    expect([0, 1, 2, 3, 4].map(guidePercent)).toEqual(data.guidePercent);
    const volumes = data.volumes.map(([melody, ison, metronome]) => {
      try {
        const v = singAlongVolumes(
          (melody as number | null) ?? Number.NaN,
          Number(ison),
          (metronome as number | null) ?? Number.NaN,
        );
        return [melody, ison, metronome, [v.melody, v.ison, v.metronome]];
      } catch {
        return [melody, ison, metronome, null];
      }
    });
    expect(fixtureMismatches(volumes, data.volumes, { maxUlp: 0 })).toEqual([]);
    const d = DEFAULT_SING_ALONG_VOLUMES;
    expect([d.melody, d.ison, d.metronome]).toEqual(data.defaultVolumes);
  });

  it('offers and holds the ison of every mode as the native picker', () => {
    const shifts = [-36, -5, 0, 13, 36];
    const small = DIATONIC.ladder(1, new Phthong('PA', 1), 0, 1);
    const choiceOptions = [null, new Phthong('NI'), new Phthong('ZO', -1), new Phthong('KE', 1), new Phthong('NI', 5)];
    const rows = data.ison.map(({ mode: key }) => {
      const mode = modeOf(key);
      const short = (choices: ReturnType<typeof isonChoices>) =>
        choices && [choices.dominants.map(phthongRow), choices.others.map(phthongRow)];
      return {
        mode: key,
        base: phthongRow(isonBase(mode)),
        dominants: isonDominants(mode).map(phthongRow),
        usualDominants: usualDominants(mode).map(phthongRow),
        choices: shifts.map((shift) => {
          const choices = isonChoices(mode, modeLadder(mode, shift));
          return (
            choices && [
              phthongRow(choices.base),
              choices.dominants.map(phthongRow),
              choices.others.map(phthongRow),
              allIsonChoices(choices).map(phthongRow),
            ]
          );
        }),
        trainerChoices: short(isonChoices(mode, new TrainerScale(mode).ladder)),
        smallChoices: short(isonChoices(mode, small)),
        held: shifts.map((shift) =>
          choiceOptions.map((choice) => stepRow(heldIson({ mode, baseShiftMoria: shift, choice }))),
        ),
      };
    });
    expect(fixtureMismatches(rows, data.ison)).toEqual([]);
    const labels = data.labels.map(([names, frequencies, base]) => [
      names,
      frequencies,
      base,
      isonBaseLabelIndex(names as string[], String(base)),
      isonFrequencyHz(names as string[], frequencies as number[], String(base)),
    ]);
    expect(labels).toEqual(data.labels);
  });
});
