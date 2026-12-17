import { choiceAt, indexOfChoice, isonChoicesByPitch } from '../logic/modes/background-ison';
import { CHROAI } from '../logic/modes/chroai';
import { EIGHT_MODES } from '../logic/modes/eight-modes';
import { type IsonRequest, heldIson, isonBase, isonChoices, isonLadder } from '../logic/modes/ison-drone';
import { modeLadder } from '../logic/modes/scales';
import { modeFromKey } from '../logic/music/mode';

import type { BackgroundIsonRequest } from './native/background-ison';
import type { ToneTimbreName } from './tone-voice';

/**
 * [ison] as the background service takes it: «Ίσον σε…»'s choices by pitch, the one held, and the notification's words
 * from [translate]. Null when the ladder does not hold it. The 8 Ήχοι page and the lectern both send this.
 */
export function backgroundIsonCall(
  ison: IsonRequest,
  timbre: ToneTimbreName,
  translate: (key: string) => string,
): BackgroundIsonRequest | null {
  const ladder = isonLadder(ison);
  const choices = isonChoices(ison.mode, modeLadder(ison.mode, ison.baseShiftMoria));
  const held = heldIson(ison);
  if (!choices || !held) return null;
  const byPitch = isonChoicesByPitch(choices, ladder);
  const index = indexOfChoice(byPitch, held.phthong);
  if (index < 0) return null;
  return {
    modeKey: ison.mode.key,
    modeName: translate(EIGHT_MODES.find((row) => row.mode === ison.mode)!.selectorName),
    choices: byPitch.map((step) => ({ label: step.phthong.label, frequencyHz: step.frequencyHz })),
    index,
    baseIndex: indexOfChoice(byPitch, choices.base),
    timbre,
    texts: {
      title: translate('eight_modes_ison_notification_title'),
      playing: translate('eight_modes_ison_notification_text'),
      stopped: translate('eight_modes_ison_notification_stopped'),
      lower: translate('eight_modes_ison_notification_lower'),
      higher: translate('eight_modes_ison_notification_higher'),
      stop: translate('eight_modes_ison_notification_stop'),
      play: translate('eight_modes_ison_notification_play'),
      channel: translate('eight_modes_ison_notification_channel'),
      channelDescription: translate('eight_modes_ison_notification_channel_description'),
    },
  };
}

/**
 * The ison a [call] of [backgroundIsonCall] holds, as the service hands it back; null when it is not one. The call
 * names neither its shift nor its χρόα, so both are read from its pitches: the χρόα is the one whose ladder gives them
 * all, and the shift is how far the base sits from where that ladder has it (one μόριο is 1/72 of an octave).
 */
export function isonOfCall(call: BackgroundIsonRequest | null): IsonRequest | null {
  const mode = modeFromKey(call?.modeKey);
  const baseHz = call?.choices[call.baseIndex]?.frequencyHz;
  if (!call || !mode || baseHz === undefined) return null;
  const read = [null, ...CHROAI.map((chroa) => chroa.name)].map((chroa) => {
    const unshiftedHz = heldIson({ mode, baseShiftMoria: 0, chroa })!.frequencyHz;
    const ison = { mode, baseShiftMoria: Math.round(moriaBetween(unshiftedHz, baseHz)) || 0, ...(chroa && { chroa }) };
    const ladder = isonLadder(ison);
    const choices = isonChoices(mode, modeLadder(mode, ison.baseShiftMoria));
    return { ison, byPitch: choices ? isonChoicesByPitch(choices, ladder) : [] };
  });
  const { ison, byPitch } =
    read.find(
      ({ byPitch: steps }) =>
        steps.length === call.choices.length &&
        steps.every((step, i) => Math.abs(moriaBetween(step.frequencyHz, call.choices[i].frequencyHz)) < 0.1),
    ) ?? read[0];
  const choice = choiceAt(byPitch, isonBase(mode), call.index);
  return choice === undefined ? null : { ...ison, choice };
}

function moriaBetween(fromHz: number, toHz: number): number {
  return 72 * Math.log2(toHz / fromHz);
}
