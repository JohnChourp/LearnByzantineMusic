import { sameIson } from '../logic/lectern/background-sync';
import { allIsonChoices, heldIson, isonChoices } from '../logic/modes/ison-drone';
import { modeLadder } from '../logic/modes/scales';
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

  it('is none off the ladder, and none from a call that is not one', () => {
    const ison = { mode: modeOf('first'), baseShiftMoria: 0 };
    expect(backgroundIsonCall({ ...ison, choice: new Phthong('PA', 7) }, 'CLEAN', (key) => key)).toBeNull();
    const call = backgroundIsonCall(ison, 'SOFT', (key) => key)!;
    expect(isonOfCall(null)).toBeNull();
    expect(isonOfCall({ ...call, modeKey: 'ninth' })).toBeNull();
    expect(isonOfCall({ ...call, index: 99 })).toBeNull();
  });
});
