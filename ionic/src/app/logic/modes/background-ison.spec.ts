import { modeOf } from '../music/mode';

import { choiceAt, indexOfChoice, isonChoicesByPitch } from './background-ison';
import { isonChoices } from './ison-drone';
import { modeLadder } from './scales';

describe('the background ison’s choices (native BackgroundIson.move)', () => {
  const mode = modeOf('first');
  const ladder = modeLadder(mode, 0);
  const choices = isonChoices(mode, ladder)!;
  const byPitch = isonChoicesByPitch(choices, ladder);

  it('has every choice on the ladder, lowest first', () => {
    expect(byPitch).toHaveLength(1 + choices.dominants.length + choices.others.length);
    const moria = byPitch.map((step) => step.moriaFromNi);
    expect(moria).toEqual([...moria].sort((a, b) => a - b));
  });

  it('reads an index back as the page’s choice: the base as no choice', () => {
    const base = indexOfChoice(byPitch, choices.base);
    expect(choiceAt(byPitch, choices.base, base)).toBeNull();
    const dominant = indexOfChoice(byPitch, choices.dominants[0]);
    expect(choiceAt(byPitch, choices.base, dominant)?.equals(choices.dominants[0])).toBe(true);
    expect(choiceAt(byPitch, choices.base, byPitch.length)).toBeUndefined();
    expect(choiceAt(byPitch, choices.base, -1)).toBeUndefined();
  });
});
