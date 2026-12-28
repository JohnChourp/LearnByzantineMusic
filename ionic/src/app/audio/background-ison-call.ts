import { choiceAt, indexOfChoice, isonChoicesByPitch } from '../logic/modes/background-ison';
import { CHROAI } from '../logic/modes/chroai';
import { EIGHT_MODES } from '../logic/modes/eight-modes';
import { type IsonRequest, heldIson, isonBase, isonLadder, requestChoices } from '../logic/modes/ison-drone';
import { PHTHORAI } from '../logic/modes/phthorai';
import { modeOfScaleKey, modeScaleKey } from '../logic/modes/second-scales';
import { PHTHONG_NAMES } from '../logic/music/phthong';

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
    modeKey: modeScaleKey(ison.mode, ison.second),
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

/** What a ladder may have on it, nothing first: a χρόα, or a φθορά on each φθόγγος. */
const ON_THE_LADDER: readonly Pick<IsonRequest, 'chroa' | 'phthora'>[] = [
  {},
  ...CHROAI.map(({ name }) => ({ chroa: name })),
  ...PHTHORAI.flatMap(({ name }) => PHTHONG_NAMES.map((on) => ({ phthora: { phthora: name, on } }))),
];

/**
 * The ison a [call] of [backgroundIsonCall] holds, as the service hands it back; null when it is not one. The call
 * names its mode and scale, but neither its shift nor its χρόα or φθορά, so they are read from its pitches: the χρόα or
 * the φθορά is the first whose ladder gives them all, and the shift is how far the base sits from where that ladder has
 * it (one μόριο is 1/72 of an octave). Two φθορές can give one ladder, as Νη on Γα and Πα on Δι do: either sounds right.
 */
export function isonOfCall(call: BackgroundIsonRequest | null): IsonRequest | null {
  const on = modeOfScaleKey(call?.modeKey);
  const baseHz = call?.choices[call.baseIndex]?.frequencyHz;
  if (!call || !on || baseHz === undefined) return null;
  const { mode, second = false } = on;
  const read = (changed: (typeof ON_THE_LADDER)[number]) => {
    const unshiftedHz = heldIson({ mode, baseShiftMoria: 0, second, ...changed })!.frequencyHz;
    const ison: IsonRequest = {
      mode,
      baseShiftMoria: Math.round(moriaBetween(unshiftedHz, baseHz)) || 0,
      ...changed,
      ...(second && { second }),
    };
    const choices = requestChoices(ison);
    return { ison, byPitch: choices ? isonChoicesByPitch(choices, isonLadder(ison)) : [] };
  };
  const sounds = ({ byPitch: steps }: ReturnType<typeof read>): boolean =>
    steps.length === call.choices.length &&
    steps.every((step, i) => Math.abs(moriaBetween(step.frequencyHz, call.choices[i].frequencyHz)) < 0.1);
  // One at a time: the plain ladder, the first, is nearly always the one.
  let found: ReturnType<typeof read> | undefined;
  for (const changed of ON_THE_LADDER) {
    const each = read(changed);
    if (!sounds(each)) continue;
    found = each;
    break;
  }
  const { ison, byPitch } = found ?? read({});
  const choice = choiceAt(byPitch, isonBase(mode, second), call.index);
  return choice === undefined ? null : { ...ison, choice };
}

function moriaBetween(fromHz: number, toHz: number): number {
  return 72 * Math.log2(toHz / fromHz);
}
