import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MODES, type Mode, modeOf } from '../music/mode';
import { type PhthongName, parsePhthong } from '../music/phthong';

import { type ApichimaStep, apichimaFrequencies, parseApichima, playableApichima } from './apichima';
import { EIGHT_MODES, MODE_THEORY } from './eight-modes';
import { isonBase, isonDominants, usualDominants } from './ison-drone';
import { modeLadder } from './scales';

/**
 * The απηχήματα and the δεσπόζοντες as the texts write them, against what the app plays: the text tests of the native
 * `ApichimaInEveryLanguageTest`, `ApichimaSequenceTest` and `IsonChoicesTest` (moved with the texts in ClickUp
 * 1amndjntq9k).
 */
const greek = el as unknown as Readonly<Record<string, string>>;
const languages = { el, en } as unknown as Readonly<Record<string, Readonly<Record<string, string>>>>;

describe('the απηχήματα in every language', () => {
  /** Test only: the app never reads a φθόγγος out of a translated text. */
  const inGreek: Readonly<Record<string, string>> = {
    Ni: 'Νη',
    Pa: 'Πα',
    Vou: 'Βου',
    Ga: 'Γα',
    Di: 'Δι',
    Ke: 'Κε',
    Zo: 'Ζω',
  };
  const translated = (step: ApichimaStep): ApichimaStep => ({
    ...step,
    phthongLabel: step.phthongLabel.replace(/^[A-Za-z]+/, (latin) => inGreek[latin] ?? latin),
  });

  it('play the Greek φθόγγοι on the ήχος’s own ladder, with the syllables of the page', () => {
    for (const [language, strings] of Object.entries(languages)) {
      for (const row of EIGHT_MODES) {
        const where = `${language}/${row.apichimaSyllables}`;
        const sung = parseApichima(greek[row.apichimaSyllables]);
        const steps = playableApichima(greek[row.apichimaSyllables], strings[row.apichimaSyllables]);
        expect(
          steps.map((step) => step.phthongLabel),
          where,
        ).toEqual(sung.map((step) => step.phthongLabel));
        expect(
          steps.map((step) => step.syllable),
          where,
        ).toEqual(parseApichima(strings[row.apichimaSyllables]).map((step) => step.syllable));
        // Null is a button that stays silent.
        expect(apichimaFrequencies(steps, modeLadder(row.mode, 0)), where).not.toBeNull();
      }
    }
  });

  it('show the φθόγγοι that the page plays, the alternative one of Δ΄ too', () => {
    let checked = 0;
    for (const [language, strings] of Object.entries(languages)) {
      for (const row of EIGHT_MODES) {
        for (const key of [row.apichimaSyllables, row.apichimaAlternativeSyllables]) {
          if (key === null) continue;
          const played = apichimaFrequencies(parseApichima(greek[key]), modeLadder(row.mode, 0));
          expect(played, key).not.toBeNull();
          const shown = parseApichima(strings[key]).map(translated);
          expect(apichimaFrequencies(shown, modeLadder(row.mode, 0)), `${language}/${key}`).toEqual(played);
          checked++;
        }
      }
    }
    expect(checked).toBe(2 * 9);
  });

  it('«Λέγετος» rests on the heirmologic base of Δ΄', () => {
    // The base is the 1881 Committee's (§ 80, p. 54); the step up to Γα is the owner's decision (1amndjnwybj).
    const steps = parseApichima(greek['mode_apichima_alternative_syllables_fourth']);
    expect(steps.map((step) => step.phthongLabel)).toEqual(['Βου', 'Γα', 'Βου']);
    expect(steps.map((step) => step.syllable)).toEqual(['Λέ', 'γε', 'τος']);
  });

  it('the two chromatic ones are named as their syllables spell', () => {
    // From 2026-06-08 to ClickUp 1amndjnwyam the two names stood over each other's syllables.
    for (const strings of Object.values(languages)) {
      for (const key of ['second', 'plagal_second']) {
        const spelled = parseApichima(strings[`mode_apichima_syllables_${key}`]).map((step) => step.syllable);
        expect(spelled.join(''), key).toBe(strings[`mode_apichima_${key}`]);
      }
    }
  });

  it('the one of Δ΄ is «Άγια», as its syllables sound', () => {
    // It was «Νεάγια» over «Ά - γι - α» until ClickUp 1amndjnxxya. «Νάνα» of Γ΄, over «Νά - να - να», stays: both are the
    // owner's decisions, since the 1881 Committee printed no απηχήματα.
    const spelled = parseApichima(greek['mode_apichima_syllables_fourth']).map((step) => step.syllable);
    expect(spelled.join('')).toBe('Άγια');
    expect(greek['mode_apichima_fourth']).toBe('Άγια');
    expect(languages['en']['mode_apichima_fourth']).toBe('Agia');
  });
});

describe('the ison against the texts (native IsonChoicesTest)', () => {
  it('is held where the απήχημα ends, except in Βαρύς', () => {
    for (const { mode, apichimaSyllables } of EIGHT_MODES) {
      const last = parsePhthong(parseApichima(greek[apichimaSyllables]).at(-1)!.phthongLabel)!;
      // Βαρύς: Γα, the base of its enharmonic scale (§ 103, pp. 58–59), by the owner's decision (1amndjnwybn).
      expect(isonBase(mode).label, mode.key).toBe(mode.name === 'VARYS' ? 'Γα' : last.label);
    }
    expect(parseApichima(greek['mode_apichima_syllables_varys']).at(-1)!.phthongLabel).toBe('Ζω');
  });

  /** One δεσπόζων as the theory writes it: the φθόγγος, which side of the base it is on, «σπανίως». */
  interface Written {
    readonly name: PhthongName;
    readonly side: number | null;
    readonly rare: boolean;
  }

  /**
   * Heirmologic, then sticheraric, as the Greek texts list them. The papadic ones are not the ison's, nor is the second
   * pair of Α΄ («ή Κε, Νη»).
   */
  function asWritten(mode: Mode): Written[] {
    return MODE_THEORY[mode.key].styleRows
      .filter((row) => row.styleName !== 'mode_theory_style_papadic')
      .flatMap((row) => {
        const [usual, rare] = greek[row.dominants].split(', ή ')[0].split('· σπανίως: ');
        // ", " and not ",": a lower-octave mark is a comma too, and must stay on its φθόγγος.
        const items = (text: string | undefined, isRare: boolean) =>
          (text?.split(', ') ?? []).map((item) => ({ item, rare: isRare }));
        return [...items(usual, false), ...items(rare, true)];
      })
      .map(({ item, rare }) => {
        const label = item.replace(/^(κάτω|υψηλός) /, '');
        const phthong = parsePhthong(label);
        if (!phthong) throw new Error(`${mode.key}: «${item}» names no φθόγγος`);
        const low = item.startsWith('κάτω ') || label.endsWith(',');
        const high = item.startsWith('υψηλός ') || label.endsWith('΄');
        return { name: phthong.name, side: low ? -1 : high ? 1 : null, rare };
      });
  }

  const names = (written: readonly Written[]) => [...new Set(written.map(({ name }) => name))];

  it('offers the δεσπόζοντες of the text in its order, the rare ones last', () => {
    const rareOnes: string[] = [];
    for (const mode of MODES) {
      const written = asWritten(mode);
      const usual = names(written.filter(({ rare }) => !rare));
      const rare = names(written.filter((one) => one.rare)).filter((name) => !usual.includes(name));
      expect(usual.length, mode.key).toBeGreaterThan(0);
      expect(
        isonDominants(mode).map(({ name }) => name),
        mode.key,
      ).toEqual([...usual, ...rare]);
      expect(
        usualDominants(mode).map(({ name }) => name),
        mode.key,
      ).toEqual(usual);
      rareOnes.push(...rare.map((name) => `${mode.key} ${name}`));
    }
    expect(rareOnes).toEqual(['second NI', 'second ZO']);
  });

  it('puts them on the side of the base that the text writes', () => {
    // ΄ and «υψηλός» lie above the base, `,` and «κάτω» below it.
    const marked: string[] = [];
    for (const mode of MODES) {
      const ladder = modeLadder(mode, 0);
      const base = ladder.stepFor(isonBase(mode))!.moriaFromNi;
      for (const { name, side } of asWritten(mode)) {
        if (side === null) continue;
        const typed = isonDominants(mode).find((phthong) => phthong.name === name)!;
        expect(Math.sign(ladder.stepFor(typed)!.moriaFromNi - base), `${mode.key} ${typed.label}`).toBe(side);
        marked.push(`${mode.key} ${typed.label}`);
      }
    }
    expect(marked).toEqual(['second Νη', 'second Ζω', 'plagal_first Νη΄']);
  });

  it('keeps every δεσπόζων at the octave the owner decided', () => {
    // The Committee's φθόγγοι (1amndjnwybd) at the octaves decided on 2026-09-25: moving any one fails here.
    const decided: Readonly<Record<string, string>> = {
      first: 'Πα Δι Γα',
      second: 'Πα Δι Βου Νη Ζω',
      third: 'Γα Κε',
      fourth: 'Βου Δι Πα',
      plagal_first: 'Κε Νη΄ Πα Δι',
      plagal_second: 'Βου Δι Πα Κε',
      varys: 'Γα Δι Ζω',
      plagal_fourth: 'Νη Βου Δι',
    };
    expect(Object.keys(decided)).toHaveLength(MODES.length);
    for (const [key, labels] of Object.entries(decided)) {
      expect(
        isonDominants(modeOf(key))
          .map((phthong) => phthong.label)
          .join(' '),
        key,
      ).toBe(labels);
    }
  });
});
