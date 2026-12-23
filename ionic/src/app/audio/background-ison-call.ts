import { choiceAt, indexOfChoice, isonChoicesByPitch } from '../logic/modes/background-ison';
import { CHROAI } from '../logic/modes/chroai';
import { EIGHT_MODES } from '../logic/modes/eight-modes';
import { type IsonRequest, heldIson, isonBase, isonLadder, requestChoices } from '../logic/modes/ison-drone';
import { secondScaleOf } from '../logic/modes/second-scales';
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
  const choices = requestChoices(ison);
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
 * names neither its scale, nor its shift, nor its χρόα, so they are read from its pitches: the scale and the χρόα are
 * the ones whose ladder gives them all, on the same φθόγγοι, and the shift is how far the base sits from where that
 * ladder has it (one μόριο is 1/72 of an octave).
 */
export function isonOfCall(call: BackgroundIsonRequest | null): IsonRequest | null {
  const mode = modeFromKey(call?.modeKey);
  const baseHz = call?.choices[call.baseIndex]?.frequencyHz;
  if (!call || !mode || baseHz === undefined) return null;
  const ladders = (secondScaleOf(mode) ? [false, true] : [false]).flatMap((second) =>
    [null, ...CHROAI.map((chroa) => chroa.name)].map((chroa) => ({ second, chroa })),
  );
  const read = ladders.map(({ second, chroa }) => {
    const unshiftedHz = heldIson({ mode, baseShiftMoria: 0, chroa, second })!.frequencyHz;
    const ison: IsonRequest = {
      mode,
      baseShiftMoria: Math.round(moriaBetween(unshiftedHz, baseHz)) || 0,
      ...(chroa && { chroa }),
      ...(second && { second }),
    };
    const choices = requestChoices(ison);
    return { ison, byPitch: choices ? isonChoicesByPitch(choices, isonLadder(ison)) : [] };
  });
  const { ison, byPitch } =
    read.find(
      ({ byPitch: steps }) =>
        steps.length === call.choices.length &&
        steps.every(
          (step, i) =>
            step.phthong.label === call.choices[i].label &&
            Math.abs(moriaBetween(step.frequencyHz, call.choices[i].frequencyHz)) < 0.1,
        ),
    ) ?? read[0];
  const choice = choiceAt(byPitch, isonBase(mode, ison.second), call.index);
  return choice === undefined ? null : { ...ison, choice };
}

function moriaBetween(fromHz: number, toHz: number): number {
  return 72 * Math.log2(toHz / fromHz);
}
