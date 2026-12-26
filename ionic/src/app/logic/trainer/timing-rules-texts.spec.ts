import { formatAndroid } from '../../i18n/android-format';
import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';

import { TIMING_RULES_HELP, beatsLabel } from './trainer-helpers';

/**
 * The Trainer's «Κανόνες χρόνου» card prints the numbers of the rules, not numbers of its own: the native
 * `TimingRulesHelpTextTest` (ClickUp 869f5x29r, moved with the texts in 1amndjntq9k).
 */
describe('the «Κανόνες χρόνου» card', () => {
  /** Each sentence, with the lengths it takes. */
  const { defaultLength, gorgonNote, gorgonTakes, klasmaAdds } = TIMING_RULES_HELP;
  const sentences = {
    melody_trainer_rule_default_body: [defaultLength],
    melody_trainer_rule_gorgo_body: [gorgonNote, gorgonTakes],
    melody_trainer_rule_klasma_body: [klasmaAdds],
  } as const;
  type Sentence = keyof typeof sentences;
  const card = (strings: Record<Sentence, string>, key: Sentence, separator: string) =>
    formatAndroid(
      strings[key],
      sentences[key].map((ticks) => beatsLabel(ticks, separator)),
    );

  it('types no number, in any language', () => {
    for (const strings of [el, en]) {
      for (const [key, lengths] of Object.entries(sentences) as [Sentence, readonly number[]][]) {
        const text = strings[key];
        expect(text.replace(/%\d+\$s/g, ''), key).not.toMatch(/[\d½⅓⅔¼¾]/);
        expect(
          [...text.matchAll(/%(\d+)\$s/g)].map(([, index]) => Number(index)),
          key,
        ).toEqual(lengths.map((_, index) => index + 1));
      }
    }
  });

  it('reads as it always did, with the numbers of the rules', () => {
    expect(card(el, 'melody_trainer_rule_default_body', ',')).toBe('Κάθε φθόγγος κρατάει 1 χρόνο.');
    expect(card(el, 'melody_trainer_rule_gorgo_body', ',')).toBe(
      'Ο φθόγγος γίνεται μισός χρόνος (0,5) και «τραβάει» 0,5 από τον προηγούμενο — δύο φθόγγοι σε έναν χρόνο.',
    );
    expect(card(el, 'melody_trainer_rule_klasma_body', ',')).toBe('Προσθέτει 1 ολόκληρο χρόνο στον φθόγγο.');
    expect(card(en, 'melody_trainer_rule_gorgo_body', '.')).toBe(
      'The phthong becomes half a beat (0.5) and takes 0.5 from the previous one — two phthongi in one beat.',
    );
  });
});
