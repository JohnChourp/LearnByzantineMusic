import { sameIson } from '../logic/lectern/background-sync';
import { CHROAI, chroaFits } from '../logic/modes/chroai';
import { allIsonChoices, heldIson, isonBase, isonChoices } from '../logic/modes/ison-drone';
import { PHTHORAI } from '../logic/modes/phthorai';
import { modeLadder, scaleOf } from '../logic/modes/scales';
import { modeScale, secondScaleOf } from '../logic/modes/second-scales';
import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../logic/music/base-shift';
import { MODES, modeOf } from '../logic/music/mode';
import { PHTHONG_NAMES, Phthong } from '../logic/music/phthong';

import { backgroundIsonCall, isonOfCall } from './background-ison-call';

describe('an ison as the background service takes it', () => {
  it('comes back as the same ison: every ήχος, shift and φθόγγος', () => {
    for (const mode of MODES) {
      for (let shift = BASE_SHIFT_MIN_MORIA; shift <= BASE_SHIFT_MAX_MORIA; shift++) {
        for (const choice of allIsonChoices(isonChoices(mode, modeLadder(mode, shift))!)) {
          const ison = { mode, baseShiftMoria: shift, choice };
          const call = backgroundIsonCall(ison, 'CLEAN', (key) => key)!;
          expect(call.choices[call.index].frequencyHz).toBe(heldIson(ison)!.frequencyHz);
          // Through the phone's own JSON.
          expect(sameIson(isonOfCall(JSON.parse(JSON.stringify(call))), ison), `${mode.key} ${shift} ${choice}`).toBe(
            true,
          );
        }
      }
    }
  });

  it('comes back with its χρόα, and the shift it was sent with, even when the χρόα moves the base (1amndjnu38p)', () => {
    for (const mode of MODES) {
      for (const chroa of CHROAI.filter((c) => chroaFits(scaleOf(mode), c)).map((c) => c.name)) {
        for (const shift of [BASE_SHIFT_MIN_MORIA, -6, 0, 6, BASE_SHIFT_MAX_MORIA]) {
          const on = { mode, baseShiftMoria: shift, chroa };
          for (const choice of allIsonChoices(isonChoices(mode, modeLadder(mode, shift))!)) {
            const ison = { ...on, choice };
            const call = JSON.parse(JSON.stringify(backgroundIsonCall(ison, 'CLEAN', (key) => key)));
            expect(call.choices[call.index].frequencyHz).toBe(heldIson(ison)!.frequencyHz);
            expect(sameIson(isonOfCall(call), ison), `${mode.key} ${chroa} ${shift} ${choice}`).toBe(true);
            expect(sameIson(isonOfCall(call), { ...ison, chroa: null })).toBe(false);
          }
        }
      }
    }
  });

  it('comes back on the second scale it was sent on, with its χρόα and its own base (1amndjnwyb3, 8, 55, 56)', () => {
    for (const mode of MODES.filter((m) => secondScaleOf(m))) {
      const scale = modeScale(mode, true);
      const chroas = CHROAI.filter((c) => chroaFits(scale, c)).map((c) => c.name);
      for (const chroa of [null, ...chroas]) {
        for (const shift of [BASE_SHIFT_MIN_MORIA, -6, 0, 6, BASE_SHIFT_MAX_MORIA]) {
          for (const choice of allIsonChoices(isonChoices(mode, modeLadder(scale, shift), true)!)) {
            const ison = { mode, baseShiftMoria: shift, chroa, choice, second: true };
            const call = JSON.parse(JSON.stringify(backgroundIsonCall(ison, 'CLEAN', (key) => key)));
            const at = `${mode.key} ${chroa} ${shift} ${choice}`;
            expect(call.choices[call.index].frequencyHz, at).toBe(heldIson(ison)!.frequencyHz);
            expect(sameIson(isonOfCall(call), ison), at).toBe(true);
            expect(sameIson(isonOfCall(call), { ...ison, second: false }), at).toBe(false);
          }
        }
      }
    }
  });

  it('comes back sounding as it was sent, with its φθορά or another of the same ladder (1amndjnwyan)', () => {
    const pitches = (call: { choices: readonly { frequencyHz: number }[] }) => call.choices.map((c) => c.frequencyHz);
    for (const mode of MODES) {
      for (const { name } of PHTHORAI) {
        for (const on of PHTHONG_NAMES) {
          const ison = { mode, baseShiftMoria: 6, phthora: { phthora: name, on }, choice: isonBase(mode) };
          const call = JSON.parse(JSON.stringify(backgroundIsonCall(ison, 'CLEAN', (key) => key)));
          const at = `${mode.key} ${name} ${on}`;
          expect(call.choices[call.index].frequencyHz, at).toBe(heldIson(ison)!.frequencyHz);
          const back = isonOfCall(call)!;
          expect((back.choice ?? isonBase(mode)).equals(ison.choice), at).toBe(true);
          const again = pitches(backgroundIsonCall(back, 'CLEAN', (key) => key)!);
          pitches(call).forEach((hz, i) => expect(again[i], at).toBeCloseTo(hz, 6));
        }
      }
    }
    const placed = { mode: modeOf('first'), baseShiftMoria: 0, phthora: { phthora: 'DIATONIC_NI', on: 'GA' } } as const;
    const back = isonOfCall(backgroundIsonCall(placed, 'CLEAN', (key) => key));
    expect(sameIson(back, placed)).toBe(true);
    expect(sameIson(back, { ...placed, phthora: null })).toBe(false);
  });

  it('is none off the ladder, and none from a call that is not one', () => {
    const ison = { mode: modeOf('first'), baseShiftMoria: 0 };
    expect(backgroundIsonCall({ ...ison, choice: new Phthong('PA', 7) }, 'CLEAN', (key) => key)).toBeNull();
    const call = backgroundIsonCall(ison, 'SOFT', (key) => key)!;
    expect(isonOfCall(null)).toBeNull();
    expect(isonOfCall({ ...call, modeKey: 'ninth' })).toBeNull();
    expect(isonOfCall({ ...call, index: 99 })).toBeNull();
  });
});
