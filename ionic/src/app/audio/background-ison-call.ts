import { choiceAt, indexOfChoice, isonChoicesByPitch } from '../logic/modes/background-ison';
import { EIGHT_MODES } from '../logic/modes/eight-modes';
import { type IsonRequest, heldIson, isonBase, isonChoices } from '../logic/modes/ison-drone';
import { modeLadder } from '../logic/modes/scales';
import { modeFromKey } from '../logic/music/mode';

import type { BackgroundIsonRequest } from './native/background-ison';
import type { ToneTimbreName } from './tone-voice';

/**
 * [ison] as the background service takes it: «Ίσον σε…»'s choices by pitch, the one held, and the notification's words
 * from [translate]. Null when the ladder does not hold it. The 8 Ήχοι page and the lectern both send this; the page
 * passes its own [ladder], which carries its χρόα (ClickUp 1amndjnu38p), so the background keeps the pitch it hears.
 */
export function backgroundIsonCall(
  ison: IsonRequest,
  timbre: ToneTimbreName,
  translate: (key: string) => string,
  ladder = modeLadder(ison.mode, ison.baseShiftMoria),
): BackgroundIsonRequest | null {
  const choices = isonChoices(ison.mode, ladder);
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
 * names no shift, so it is read from the pitch of the base: one μόριο is 1/72 of an octave.
 */
export function isonOfCall(call: BackgroundIsonRequest | null): IsonRequest | null {
  const mode = modeFromKey(call?.modeKey);
  const baseHz = call?.choices[call.baseIndex]?.frequencyHz;
  if (!call || !mode || baseHz === undefined) return null;
  const unshiftedHz = heldIson({ mode, baseShiftMoria: 0 })!.frequencyHz;
  const baseShiftMoria = Math.round(72 * Math.log2(baseHz / unshiftedHz)) || 0;
  const ladder = modeLadder(mode, baseShiftMoria);
  const choices = isonChoices(mode, ladder);
  const choice = choices ? choiceAt(isonChoicesByPitch(choices, ladder), isonBase(mode), call.index) : undefined;
  return choice === undefined ? null : { mode, baseShiftMoria, choice };
}
