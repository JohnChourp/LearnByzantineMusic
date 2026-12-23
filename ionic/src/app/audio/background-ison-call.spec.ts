import { sameIson } from '../logic/lectern/background-sync';
import { CHROAI, chroaFits } from '../logic/modes/chroai';
import { allIsonChoices, heldIson, isonChoices } from '../logic/modes/ison-drone';
import { modeLadder, scaleOf } from '../logic/modes/scales';
import { modeScale, secondScaleOf } from '../logic/modes/second-scales';
import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../logic/music/base-shift';
import { MODES, modeOf } from '../logic/music/mode';
import { Phthong } from '../logic/music/phthong';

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
            const back = isonOfCall(call)!;
            // Two ladders of one ήχος can hold every φθόγγος at the same pitch; then either name is right.
            expect(heldIson(back)!.frequencyHz, at).toBeCloseTo(call.choices[call.index].frequencyHz, 6);
            expect(back.baseShiftMoria, at).toBe(shift);
            if (chroa === null) expect(sameIson(back, ison), at).toBe(true);
          }
        }
      }
    }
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
