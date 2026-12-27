import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';

import { NEUMES, NEUME_KIND_DESCRIPTION, type Neume, type NeumeSpec } from './neume';

/**
 * One name per sign, in every language, held by one string key: the native `OneNamePerSignTest` and the names of
 * `OneNeumeTableTest` (ClickUp 869f5x29j, moved with the texts in 1amndjntq9k). Greek names end in -ον, English ones are
 * transliterated (owner's decision, 2026-09-25).
 */
const languages = { el, en } as unknown as Readonly<
  Record<string, Readonly<Record<string, string | Record<string, string>>>>
>;
const signs = Object.entries(NEUMES) as [Neume, NeumeSpec][];
const named = signs.flatMap(([sign, { name }]) => (name === null ? [] : [{ sign, name }]));

/** Case, accents and surrounding space do not make two names different. */
const plain = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '');

/** The decided names, Greek and English. */
const DECIDED: Readonly<Partial<Record<Neume, readonly [greek: string, english: string]>>> = {
  ISON: ['Ίσον', 'Ison'],
  OLIGON: ['Ολίγον', 'Oligon'],
  PETASTI: ['Πεταστή', 'Petasti'],
  KENTIMATA: ['Κεντήματα', 'Kentimata'],
  KENTIMA: ['Κέντημα', 'Kentima'],
  YPSILI: ['Υψηλή', 'Ypsili'],
  APOSTROPHOS: ['Απόστροφος', 'Apostrophos'],
  ELAFRON: ['Ελαφρόν', 'Elafron'],
  YPORROI: ['Υπορροή', 'Yporroi'],
  CHAMILI: ['Χαμηλή', 'Chamili'],
  KLASMA: ['Κλάσμα', 'Klasma'],
  APLI: ['Απλή', 'Apli'],
  DIPLI: ['Διπλή', 'Dipli'],
  TRIPLI: ['Τριπλή', 'Tripli'],
  GORGON: ['Γοργόν', 'Gorgon'],
  DIGORGON: ['Δίγοργον', 'Digorgon'],
  TRIGORGON: ['Τρίγοργον', 'Trigorgon'],
  ARGON: ['Αργόν', 'Argon'],
  DIARGON: ['Δίαργον', 'Diargon'],
  TRIARGON: ['Τρίαργον', 'Triargon'],
  STAVROS: ['Σταυρός', 'Stavros'],
  VAREIA: ['Βαρεία', 'Vareia'],
  YFEN: ['Υφέν', 'Yfen'],
  SYNECHES_ELAFRON: ['Συνεχές ελαφρόν', 'Syneches Elafron'],
  PSIFISTON: ['Ψηφιστόν', 'Psifiston'],
  OMALON: ['Ομαλόν', 'Omalon'],
  ANTIKENOMA: ['Αντικένωμα', 'Antikenoma'],
  SYNDESMOS: ['Σύνδεσμος', 'Syndesmos'],
  ENDOFONON: ['Ενδόφωνον', 'Endofonon'],
};

describe('the names of the signs', () => {
  it('are the ones decided, a different one for each sign', () => {
    expect(named).toHaveLength(29);
    expect(named.map(({ sign }) => sign).sort()).toEqual(Object.keys(DECIDED).sort());
    for (const [index, [language, strings]] of Object.entries(languages).entries()) {
      for (const { sign, name } of named) expect(strings[name], `${language} ${sign}`).toBe(DECIDED[sign]![index]);
      expect(new Set(named.map(({ name }) => plain(strings[name] as string))).size, language).toBe(named.length);
    }
  });

  it('stand in one string each: no other text spells a sign’s name', () => {
    // The launcher shortcut to the ισοκράτημα, the drone, is «Ίσο» in Greek and «Ison» in English, not the sign ίσον.
    const sameWordOtherThing = ['shortcut_ison_short'];
    for (const [language, strings] of Object.entries(languages)) {
      for (const { sign, name } of named) {
        const spelled = plain(strings[name] as string);
        const copies = Object.entries(strings)
          .filter(([key, text]) => key !== name && !sameWordOtherThing.includes(key) && typeof text === 'string')
          .filter(([, text]) => plain(text as string) === spelled);
        expect(
          copies.map(([key]) => key),
          `${language} ${sign}`,
        ).toEqual([]);
      }
      // An exception that outlived its text would hide nothing but itself.
      for (const key of sameWordOtherThing) expect(key in strings, key).toBe(true);
      // Nor a twin key: a screen reader takes the name through `cd_neume` and `cd_quality_sign`.
      for (const { name } of named) {
        expect(`name_${name}` in strings || `cd_${name}` in strings, `${language} ${name}`).toBe(false);
      }
    }
  });

  it('are said by a screen reader with their kind', () => {
    for (const [language, strings] of Object.entries(languages)) {
      for (const key of Object.values(NEUME_KIND_DESCRIPTION)) {
        const template = strings[key] as string;
        expect(template.split('%1$s'), `${language} ${key}`).toHaveLength(2);
        expect(template.replace('%1$s', '').trim(), `${language} ${key}`).not.toBe('');
      }
    }
  });

  it('give the code its own: the English name in capitals, a variant after the sign it varies', () => {
    for (const { sign, name } of named) expect((en as Record<string, unknown>)[name]).toBe(DECIDED[sign]![1]);
    for (const { sign } of named) expect(DECIDED[sign]![1].toUpperCase().replace(' ', '_')).toBe(sign);
    for (const [variant, { name }] of signs) {
      if (name !== null) continue;
      expect(
        named.some(({ sign }) => variant.startsWith(`${sign}_`)),
        variant,
      ).toBe(true);
    }
  });
});
