import el from './strings/el.json';
import en from './strings/en.json';

/** The sheet's texts that the «Χρόες» page repeats in its body, in this order of keys. */
const SHEET_KEYS = [
  'chroa_sheet_intro',
  'chroa_theory_zygos',
  'chroa_theory_kliton',
  'chroa_theory_spathi',
  'chroa_disagree_body',
  'chroa_resolve_body',
] as const;

/** The sheet's own sentences, which the page leaves out: its diagrams and its «Καμία» chip are not on the page. */
const SHEET_ONLY = /διάγραμμα|diagram|^Εδώ |^Here /;

/**
 * The «Χρόες» page (ClickUp 1amndjnu39d) repeats the theory of the «Τι είναι;» sheet in one body: a change to one
 * of the sheet's texts must reach the page too, or this test fails.
 */
describe('the «Χρόες» page says what the «Τι είναι;» sheet says', () => {
  for (const [language, strings] of [
    ['el', el],
    ['en', en],
  ] as const) {
    it(`has every sentence of the sheet's theory in its body (${language})`, () => {
      const body = strings.theory_topic_chroai_body;
      const missing = SHEET_KEYS.flatMap((key) =>
        strings[key]
          .split(/(?<=[.;·])\s+/)
          .filter((sentence) => !SHEET_ONLY.test(sentence))
          .filter((sentence) => !body.includes(sentence.replace(/[;·]$/, '')))
          .map((sentence) => `${key}: ${sentence}`),
      );
      expect(missing).toEqual([]);
    });
  }
});
