import { frequencyHz } from '../../audio/tuning';
import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MODES, modeOf } from '../music/mode';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, Phthong } from '../music/phthong';

import { ACCIDENTALS, LASTING_DIESIS, LASTING_YFESIS } from './accidentals';
import { EIGHT_MODES, MODE_THEORY, eightModeScale } from './eight-modes';
import { isonBase } from './ison-drone';
import { readLadderPitch, readingInTune, readingLabel } from './ladder-pitch-mirror';
import { ALL_PHTHORA_SIGNS, PHTHORAI, applyPhthora, phthoraNameArgs, takenAs } from './phthorai';
import { DIATONIC, modeLadder } from './scales';
import { SYSTEM_SPANS, SYSTEMS_ROWS } from './systems';
import { findTopicLinks } from './theory-topic-links';
import { IONIC_ONLY_TOPIC_KEYS, THEORY_TOPICS } from './theory-topics';

/**
 * What the theory texts say, held to the book of the 1881 Committee: the text tests of the native
 * `ModeTheoryCatalogTest` and `TheoryTopicCatalogTest` (ClickUp 1amndjnwybd, moved with the texts in 1amndjntq9k). A
 * text of theory changes only after it is read in the book, and then here too.
 */
const greek = el as unknown as Readonly<Record<string, string>>;
const english = en as unknown as Readonly<Record<string, string>>;

const GREEK_PHTHONG = '(?<!\\p{L})(?:Νη|Πα|Βου|Γα|Δι|Κε|Ζω)(?!\\p{L})';
const ENGLISH_PHTHONG = '\\b(?:Ni|Pa|Vou|Ga|Di|Ke|Zo)\\b';
const IN_ENGLISH: Readonly<Record<string, string>> = {
  Νη: 'Ni',
  Πα: 'Pa',
  Βου: 'Vou',
  Γα: 'Ga',
  Δι: 'Di',
  Κε: 'Ke',
  Ζω: 'Zo',
  δίεση: 'raised',
  ύφεση: 'lowered',
};

/** The φθόγγοι of a text in both languages, in order, with whatever else [greekToo] and [englishToo] name. */
function inOrder(key: string, greekToo = '', englishToo = greekToo): { greek: string[]; english: string[] } {
  const found = (text: string, source: string) => text.match(new RegExp(source, 'gu')) ?? [];
  return {
    greek: found(greek[key], GREEK_PHTHONG + greekToo).map((word) => IN_ENGLISH[word] ?? word),
    english: [...found(english[key], ENGLISH_PHTHONG + englishToo)],
  };
}

const modeKeys = MODES.map((mode) => mode.key).sort();
const GAP = 'Δεν το ορίζει η Επιτροπή του 1881';

describe('the theory of each ήχος is what the 1881 Committee writes (native ModeTheoryCatalogTest)', () => {
  type Style = readonly [dominants: string, cadences: string, finalCadences: string];
  /** Heirmologic, sticheraric, papadic. */
  const fromTheBook: Readonly<Record<string, readonly [Style, Style, Style]>> = {
    // § 58, p. 50; § 62, p. 51.
    first: [
      ['Πα, Δι', 'Ατελείς: Δι\nΕντελείς: Πα', 'Πα'],
      ['Πα, Γα, ή Κε, Νη', 'Ατελείς: Πα, Γα, Δι\nΕντελείς: Πα (η βάση)', 'Πα (η βάση)'],
      ['Πα, Γα, Δι, Κε', 'Ατελείς: Πα, Γα, Δι, Κε\nΕντελείς: Πα, Δι, Κε', 'Πα (η βάση)'],
    ],
    // § 67 and § 70, p. 52.
    second: [
      ['Πα, Δι', 'Ατελείς: Πα, Δι\nΕντελείς: Πα', 'Πα'],
      [
        'Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω',
        'Ατελείς: Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω\nΕντελείς: δεν τις ορίζει η Επιτροπή του 1881',
        GAP,
      ],
      [
        'Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω',
        'Ατελείς: Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω\nΕντελείς: δεν τις ορίζει η Επιτροπή του 1881',
        GAP,
      ],
    ],
    // § 75 and § 78, p. 53.
    third: [
      ['Γα, Κε', 'Ατελείς: Γα, Κε\nΕντελείς: Πα, Κε', 'Γα'],
      ['Γα, Κε', 'Ατελείς: Γα, Κε\nΕντελείς: Πα, Κε', 'Γα'],
      [GAP, 'Ατελείς: Γα, Κε\nΕντελείς: Πα, Κε', 'Γα'],
    ],
    // § 82, p. 54; § 85, p. 55.
    fourth: [
      ['Βου, Δι', 'Ατελείς: Πα, Βου, Δι\nΕντελείς: Βου', 'Βου'],
      ['Πα, Βου, Δι', 'Ατελείς: Δι, Βου\nΕντελείς: Πα', 'Βου'],
      ['Βου, Δι, Ζω', 'Ατελείς: Βου, Ζω\nΕντελείς: Νη', 'Δι'],
    ],
    // § 90, p. 56; § 93, pp. 56–57.
    plagal_first: [
      ['Κε, Νη΄', 'Ατελείς: Νη΄ (ως Γα), Κε (ως Πα)\nΕντελείς: Κε (ως Πα)', 'Κε (ως Πα)'],
      ['Πα, Δι, Κε', 'Ατελείς: Δι, Κε\nΕντελείς: Δι, Πα', 'Πα'],
      ['Πα, Δι, Κε', 'Ατελείς: Δι, Κε\nΕντελείς: Δι, Πα', 'Πα'],
    ],
    // § 98, p. 57; § 101, p. 58.
    plagal_second: [
      ['Βου, Δι', 'Ατελείς: Βου, Δι· σπανίως: Νη\nΕντελείς: Βου', 'Δι, Βου'],
      ['Πα, Δι, Κε', 'Ατελείς: Δι, Κε, Πα\nΕντελείς: Πα, Δι', 'Πα, Δι'],
      ['Πα, Δι, Κε', 'Ατελείς: Δι, Κε, Πα\nΕντελείς: Πα, Δι', 'Πα, Δι'],
    ],
    // § 106, p. 59; § 109, p. 60.
    varys: [
      ['Γα, Δι, Ζω', 'Ατελείς: Γα, Δι, Πα\nΕντελείς: Γα', 'Γα'],
      ['Γα, Δι, Ζω', 'Ατελείς: Γα, Δι, Πα\nΕντελείς: Γα', 'Γα'],
      ['Ζω, Πα, Γα, Δι (διατονικός Βαρύς)', 'Ατελείς: Ζω, Πα, Γα, Δι, οξύς Ζω\nΕντελείς: Ζω', 'Ζω'],
    ],
    // § 113 and § 116, p. 61.
    plagal_fourth: [
      ['Νη, Βου, Δι', 'Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι', 'Νη'],
      ['Νη, Βου, Δι', 'Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι', 'Νη'],
      ['Νη, Βου, Δι', 'Ατελείς: Δι, Βου, βαρύς Νη, οξύς Νη\nΕντελείς: Νη· σπανίως: βαρύς Δι, μέσος Δι', 'Νη'],
    ],
  };

  it('its δεσπόζοντες and its cadences', () => {
    expect(Object.keys(fromTheBook).sort()).toEqual(modeKeys);
    for (const [mode, styles] of Object.entries(fromTheBook)) {
      const shown = MODE_THEORY[mode].styleRows.map((row) =>
        [row.dominants, row.cadences, row.finalCadences].map((key) => greek[key]),
      );
      expect(shown, mode).toEqual(styles);
    }
  });

  it('its base, for each style', () => {
    const bases: Readonly<Record<string, readonly [string, string, string]>> = {
      // § 55, p. 49.
      first: ['Πα· σε πολλά μέλη ο Κε (ως Πα)', 'Πα· σε πολλά μέλη ο Κε (ως Πα)', 'Πα· σε πολλά μέλη ο Κε (ως Πα)'],
      // § 64, pp. 51–52. The heirmologic is a Πλ. Β΄ (note of p. 52) and ends on Πα (§ 70).
      second: [
        'Πα, όπως στον πλ. Β΄ ήχο',
        'Δι· μερικές φορές ο Βου και πολύ σπάνια ο Νη',
        'Δι· μερικές φορές ο Βου και πολύ σπάνια ο Νη',
      ],
      third: ['Γα', 'Γα', 'Γα (ως Νη)'], // § 72 and its note, p. 53
      fourth: ['Βου', 'Πα', 'Δι'], // § 80, p. 54
      plagal_first: ['Κε (ως Πα)', 'Πα', 'Πα'], // § 87, pp. 55–56, and § 91
      plagal_second: ['Δι, όπως στον Β΄ ήχο', 'Πα, και Δι (νενανώ)', 'Πα, και Δι (νενανώ)'], // § 95 and § 98, p. 57
      varys: ['Γα', 'Γα', 'Ζω (διατονικός Βαρύς)'], // § 103, pp. 58–59
      // § 111, p. 60.
      plagal_fourth: [
        'Νη· σε μερικά μέλη ο Γα (ως Νη)',
        'Νη· σε μερικά μέλη ο Γα (ως Νη)',
        'Νη· σε μερικά μέλη ο Γα (ως Νη)',
      ],
    };
    expect(Object.keys(bases).sort()).toEqual(modeKeys);
    for (const [mode, inTheBook] of Object.entries(bases)) {
      expect(
        MODE_THEORY[mode].styleRows.map((row) => greek[row.base]),
        mode,
      ).toEqual(inTheBook);
    }
  });

  it('the ison is held on a base that the card gives one of the styles, on both scales of an ήχος', () => {
    for (const mode of MODES) {
      const bases = MODE_THEORY[mode.key].styleRows.map((row) => greek[row.base].split(/[ ·,]/)[0]);
      for (const second of [false, true]) {
        expect(bases, `${mode.key} ${second}`).toContain(new Phthong(isonBase(mode, second).name).label);
      }
    }
  });

  it('its range', () => {
    const quick = 'Σύντομα μέλη: πάνω ως τον Νη΄, κάτω ως τον Νη, τρεις φθόγγους κάτω από τη βάση\n';
    const ranges: Readonly<Record<string, readonly [string, string, string]>> = {
      // § 61, p. 51.
      first: [
        'Αργά μέλη: πάνω ως την οκταφωνία (οκτάβα) της βάσης, κάτω ως την τετάρτη\nΣύντομα μέλη: δεν την ορίζει η Επιτροπή του 1881',
        'Σύντομα μέλη: πάνω ως τον Κε, κάτω ως τον Ζω· πέρα από εκεί μπαίνει φθορά\n' +
          'Αργά μέλη: δύο όμοια πεντάχορδα, με τον Κε ως Πα',
        GAP,
      ],
      second: Array(3).fill('Από τον Νη ως τον Νη΄· μερικές φορές ως τον Βου΄') as [string, string, string], // § 69, p. 52
      // § 77, p. 53.
      third: Array(3).fill('Από τον κάτω Νη ως τον Πα΄· μερικές φορές κατεβαίνει ως τον Ζω, εναρμόνια') as [
        string,
        string,
        string,
      ],
      // § 84, p. 55: the low Δι is printed as the testimony of the Υπάτη.
      fourth: [
        'Πάνω ως τον Νη΄, κάτω ως τον Νη',
        'Πάνω ως τον Πα΄, κάτω ως τον χαμηλό Δι',
        'Από τη βάση, το ίδιο προς τα πάνω και προς τα κάτω',
      ],
      // § 92, p. 56.
      plagal_first: [
        'Διατονικά: πάνω ως τον Βου΄ (ως Κε), κάτω ως τον Γα (ως Ζω)\nΕναρμόνια: πάνω ως τον Πα΄, κάτω ως τον χαμηλό Πα',
        'Πάνω ως την οκταφωνία (οκτάβα) της βάσης, κάτω ως τον χαμηλό Κε',
        'Πάνω ως την οκταφωνία (οκτάβα) της βάσης, κάτω ως τον χαμηλό Κε',
      ],
      // § 100, p. 58.
      plagal_second: [
        'Πάνω ως τον Νη΄, κάτω ως τον Βου· σπανίως ως τον χαμηλό Νη',
        'Πάνω ως τον Βου΄ (ως Κε), κάτω ως τον χαμηλό Δι (ως Πα)',
        'Πάνω ως τον Βου΄ (ως Κε), κάτω ως τον χαμηλό Δι (ως Πα)',
      ],
      // § 108, pp. 59–60.
      varys: [
        `${quick}Αργά μέλη: δεν την ορίζει η Επιτροπή του 1881`,
        `${quick}Αργά μέλη: πάνω ως τον Βου΄ (ως Κε), σπανίως ως τον Δι΄ (ως Νη)· κάτω ως τον χαμηλό εναρμόνιο Ζω`,
        'Πάνω ως τον Βου΄, κάτω ως τον χαμηλό Δι',
      ],
      // § 115, p. 61.
      plagal_fourth: [
        'Πάνω ως τον Βου΄, κάτω ως τον χαμηλό Δι\nΜε βάση τον Γα (ως Νη): πάνω ως τον Πα΄ (ως Κε), κάτω ως τον Νη',
        'Πάνω ως τον Βου΄, κάτω ως τον χαμηλό Δι',
        'Πάνω ως τον Γα΄, κάτω ως τον χαμηλό Δι',
      ],
    };
    expect(Object.keys(ranges).sort()).toEqual(modeKeys);
    for (const [mode, inTheBook] of Object.entries(ranges)) {
      expect(
        MODE_THEORY[mode].styleRows.map((row) => greek[row.range]),
        mode,
      ).toEqual(inTheBook);
    }
  });

  it('its systems', () => {
    const diapason = Array(3).fill('Διαπασών');
    const systems: Readonly<Record<string, readonly string[]>> = {
      // § 55, p. 49.
      first: Array(3).fill('Διαπασών· σε πολλά μέλη πεντάχορδο ή τροχός, με τον Κε ως Πα'),
      // § 80 and its note, p. 54.
      fourth: Array(3).fill(
        'Διαπασών· σε μερικά μέλη, κυρίως στιχηραρικά και παπαδικά, πεντάχορδο ή τροχός, με τον υψηλό Πα ως Δι',
      ),
      // § 91–92, p. 56, name none; from Κε it goes as from Πα, down to Γα «as Ζω» (`systems.spec.ts`), so § 48–49 hold.
      plagal_first: ['Διαπασών, με τον Κε ως Πα', 'Διαπασών', 'Διαπασών'],
    };
    for (const mode of modeKeys) {
      // § 48–49, pp. 47–48, for the ήχοι that the book gives no other system.
      expect(
        MODE_THEORY[mode].styleRows.map((row) => greek[row.system]),
        mode,
      ).toEqual(systems[mode] ?? diapason);
    }
  });

  it('every scale of the app is the book’s διαπασών', () => {
    // § 48–49, pp. 47–48: two similar tetrachords, 15 τμήματα each (§ 43, p. 46), with a major tone of 6 between them.
    for (const row of EIGHT_MODES) {
      const { intervals } = eightModeScale(row);
      const twoOctaves = [...intervals, ...intervals];
      const starts = intervals.filter((_, start) => {
        const steps = twoOctaves.slice(start, start + 7);
        const [low, high] = [steps.slice(0, 3), steps.slice(4)];
        return low.join() === high.join() && low.reduce((a, b) => a + b, 0) === 2 * 15 && steps[3] === 2 * 6;
      });
      expect(starts.length, `${row.mode.key} ${intervals}`).toBeGreaterThan(0);
    }
  });

  it('its modulations: the changes of base, scale and ήχος', () => {
    const modulations: Readonly<Record<string, string>> = {
      // § 55, p. 49.
      first: 'Σε πολλά μέλη η βάση γίνεται ο Κε, ως Πα, κατά το πεντάχορδο ή τον τροχό.',
      // § 64, pp. 51–52; the note of § 67 and § 70, p. 52.
      second:
        'Ειρμολογικά:\nΤο μέλος είναι σε πλ. Β΄ ήχο.\n\n' +
        'Στιχηραρικά και παπαδικά:\nΑντί για τον Δι, η βάση είναι μερικές φορές ο Βου και πολύ σπάνια ο Νη.',
      // The note of § 72, p. 53.
      third: 'Παπαδικά:\nΟ Νη μπαίνει πάνω στον Γα, και το μέλος ακολουθεί την κλίμακα του πλ. Δ΄.',
      // The note of § 80, p. 54.
      fourth:
        'Σε μερικά μέλη, κυρίως στιχηραρικά και παπαδικά, εφαρμόζεται και το πεντάχορδο ή τροχός. ' +
        'Τότε ο υψηλός Πα γίνεται Δι.',
      // § 88 and § 91, p. 56.
      plagal_first:
        'Έχει και δεύτερη κλίμακα από τον Πα: το πρώτο τετράχορδο διατονικό και το δεύτερο εναρμόνιο.\n\n' +
        'Ειρμολογικά:\nΗ βάση είναι ο Κε, και το μέλος προχωρεί όπως από τον Πα.',
      // § 95, the note of § 96, and § 98, p. 57.
      plagal_second:
        'Εκτός από τον Πα, έχει βάση και τον Δι. Αυτό οι μουσικοί το λένε νενανώ.\n\n' +
        'Ειρμολογικά:\nΤο μέλος είναι σε Β΄ ήχο, με βάση τον Δι.\n\n' +
        'Στιχηραρικά και παπαδικά:\nΧρησιμοποιούν και μικτή κλίμακα: το πρώτο τετράχορδο χρωματικό και το δεύτερο ' +
        'διατονικό, του Δ΄ ήχου.',
      // § 103, pp. 58–59; § 108, p. 60.
      varys:
        'Αργά στιχηραρικά:\nΧρησιμοποιούν μικτή κλίμακα. Η Επιτροπή του 1881 δεν την περιγράφει.\n\n' +
        'Παπαδικά:\nΤο μέλος είναι διατονικό, με βάση τον διατονικό Ζω.',
      // § 111, p. 60.
      plagal_fourth:
        'Σε μερικά μέλη η βάση γίνεται ο Γα, με τα διαστήματα που έχει ο ήχος από τον Νη. Το ίδιο και σε μερικά ' +
        'ειρμολογικά, αργά και σύντομα.',
    };
    expect(Object.keys(modulations).sort()).toEqual(modeKeys);
    for (const [mode, inTheBook] of Object.entries(modulations)) {
      expect(greek[MODE_THEORY[mode].modulations], mode).toBe(inTheBook);
    }
  });

  it('its attractions, in μόρια', () => {
    /**
     * In the book's τμήματα, a sharp up and a flat down. «Κε +1 και άλλα +2» is one τμήμα most of the time and two more
     * at Ζω; «Πα +1 ή +2» is one or two in all. The cards write them in μόρια, twice as many.
     */
    const attractions: Readonly<Record<string, string>> = {
      first: 'Ειρμολογικά: Βου +1, Γα +4, Ζω -3. Στιχηραρικά, ιδίως παπαδικά: Δι -2', // § 59–60, p. 50
      second: 'Γα +2', // § 68, p. 52
      third: 'Βου +1', // § 76, p. 53
      // § 83, pp. 54–55.
      fourth: 'Ειρμολογικά: Πα +3, Γα -1, Ζω -1. Στιχηραρικά: Γα +1. Παπαδικά: Κε +1 και άλλα +2, Γα +4',
      plagal_first: 'Ειρμολογικά: Ζω -3. Μέλη με βάση τον Πα: Ζω -3', // § 91, p. 56
      plagal_second: 'Ειρμολογικά: Γα +1. Στιχηραρικά και παπαδικά: Γα +1', // § 99, p. 58
      // § 107, p. 59.
      varys:
        'Ειρμολογικά και στιχηραρικά: Κε +1, Κάτω Πα +1, Βου +1. ' +
        'Παπαδικά (διατονικός Βαρύς): Γα +3, Κε +3, Βου -2',
      plagal_fourth: 'Πα +1 ή +2, Βου +1, Γα +2, Ζω +2', // § 114, p. 61
    };
    /** What a card says, in the form above; the lines that name no size are left out. */
    const inTmimata = (card: string) =>
      card
        .split('\n\n')
        .map((style) => {
          const lines = style.split('\n');
          const sizes = lines
            .filter((line) => line.includes('μόρια'))
            .map((line) => {
              expect(line.includes('δίεση'), line).not.toBe(line.includes('ύφεση'));
              const sign = line.includes('δίεση') ? '+' : '-';
              const moria = (line.match(/\d+/g) ?? []).map(Number);
              expect(moria.length > 0 && moria.every((size) => size % 2 === 0), line).toBe(true);
              const joined = line.includes('και άλλα') ? ' και άλλα ' : ' ή ';
              return `${line.split(':')[0]} ${moria.map((size) => `${sign}${size / 2}`).join(joined)}`;
            })
            .join(', ');
          return lines[0].endsWith(':') ? `${lines[0]} ${sizes}` : sizes;
        })
        .join('. ');
    expect(Object.keys(attractions).sort()).toEqual(modeKeys);
    for (const [mode, inTheBook] of Object.entries(attractions)) {
      expect(inTmimata(greek[MODE_THEORY[mode].attractions]), mode).toBe(inTheBook);
    }
  });

  it('its φθορές, a line for each beside its sign', () => {
    /** § 119, p. 62: the signs that are each ήχος's own, in the order of the card. */
    const phthores: Readonly<Record<string, readonly (readonly [name: string, sign: number])[]>> = {
      first: [
        ['Πα', 0x1d0ba],
        ['Κε', 0x1d0bf],
      ], // § 63, p. 51
      second: [
        ['Δι', 0x1d0c3],
        ['Νη', 0x1d0c4],
      ], // § 71, pp. 52–53
      third: [
        ['Εναρμόνια', 0x1d0cb],
        ['Δικό του σημάδι', 0x1d0bb],
      ], // § 79, pp. 53–54
      fourth: [
        ['Πα', 0x1d0ba],
        ['Βου', 0x1d0b6],
        ['Δι', 0x1d0bd],
      ], // § 86, p. 55
      plagal_first: [
        ['Κε', 0x1d0bf],
        ['Εναρμόνια', 0x1d0cb],
      ], // § 94, p. 57
      plagal_second: [
        ['Πα', 0x1d0c5],
        ['Δι', 0x1d0c7],
      ], // § 102, p. 58
      varys: [
        ['Εναρμόνια', 0x1d0cb],
        ['διατονικός Ζω', 0x1d0c0],
      ], // § 110, p. 60
      plagal_fourth: [
        ['Νη', 0x1d0c1],
        ['υψηλός Νη', 0x1d0c2],
      ], // § 117, p. 61
    };
    expect(Object.keys(phthores).sort()).toEqual(modeKeys);
    for (const [mode, inTheBook] of Object.entries(phthores)) {
      const theory = MODE_THEORY[mode];
      expect(
        theory.phthoraSigns.map((sign) => sign.codePointAt(0)),
        mode,
      ).toEqual(inTheBook.map(([, sign]) => sign));
      for (const texts of [greek, english]) {
        expect(texts[theory.phthores].split('\n'), mode).toHaveLength(inTheBook.length);
      }
      greek[theory.phthores].split('\n').forEach((line, index) => {
        expect(line, mode).toMatch(new RegExp(`(?<!\\p{L})${inTheBook[index][0]}(?!\\p{L})`, 'u'));
      });
    }
  });

  it('the English names the same φθόγγοι, numbers and directions in the same order', () => {
    const theories = Object.values(MODE_THEORY);
    const phthongi = theories.flatMap(({ styleRows }) =>
      styleRows.flatMap((row) => [row.base, row.system, row.dominants, row.range, row.cadences, row.finalCadences]),
    );
    for (const key of new Set(phthongi)) {
      const text = inOrder(key);
      expect(text.english, key).toEqual(text.greek);
    }
    const texts = theories.flatMap((theory) => [theory.modulations, theory.attractions, theory.phthores]);
    for (const key of [...texts, 'mode_theory_phthores_rule']) {
      const text = inOrder(key, '|\\d+|δίεση|ύφεση|\\n', '|\\d+|raised|lowered|\\n');
      expect(text.english, key).toEqual(text.greek);
    }
  });
});

describe('the theory pages (native TheoryTopicCatalogTest)', () => {
  const pages = THEORY_TOPICS.map((topic) => topic.key);
  const title = (key: string) => `theory_topic_${key}_title`;
  const body = (key: string) => `theory_topic_${key}_body`;

  it('a title in quotes opens its page, in both languages', () => {
    for (const key of ['scale', 'middle_acute_grave_diapason', 'testimonies', 'yfeseis_dieseis', 'phthores']) {
      for (const quoted of [`«${greek[title(key)]}»`, `“${english[title(key)]}”`]) {
        expect(
          findTopicLinks(quoted).map((link) => link.topicKey),
          quoted,
        ).toEqual([key]);
      }
    }
  });

  it('every page is linked from another one, in both languages', () => {
    const native = pages.filter((key) => !IONIC_ONLY_TOPIC_KEYS.has(key));
    for (const texts of [greek, english]) {
      const linked = new Set(
        pages.flatMap((key) => findTopicLinks(texts[body(key)], key).map((link) => link.topicKey)),
      );
      expect(native.filter((key) => !linked.has(key))).toEqual([]);
    }
  });

  it('the diatonic tones of the pages are the ones the app plays', () => {
    // § 5–6 and the diagram, pp. 32–33, of the 1881 Committee, in μόρια.
    const tones = [6, 5, 4, 6, 6, 5, 4].map((tmimata) => 2 * tmimata);
    const names = ['Νη', 'Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω', 'Νη΄'];
    const scale = greek[body('scale')].split('\n');
    tones.forEach((moria, index) => expect(scale).toContain(`${names[index]}–${names[index + 1]}: ${moria}`));
    const fromPa = DIATONIC.intervals;
    expect([...fromPa.slice(-1), ...fromPa.slice(0, -1)]).toEqual(tones);
    const pentachord = tones.slice(1, 5);
    expect(greek[body('pentachord_trochos')]).toContain(
      `${pentachord.slice(0, 3).join(', ')} και ${pentachord[3]} μόρια`,
    );
  });

  it('the text beside the two systems says which φθόγγοι move, and by how much', () => {
    const moved = SYSTEMS_ROWS.filter((row) => row.trochos !== row.diapason).map(({ phthong, trochos, diapason }) => {
      const name = `ο ${phthong.octave < 0 ? 'χαμηλός ' : ''}${phthong.label.replace(',', '')}`;
      const moria = `${Math.abs(trochos - diapason)} μόρια`;
      return [name, moria, trochos > diapason ? 'ψηλότερα' : 'χαμηλότερα'].join(' ');
    });
    expect(moved).toHaveLength(3);
    const said = greek['systems_moved'].replace(' είναι ', ' ');
    for (const each of moved) expect(said).toContain(each);
    const ends = Object.values(SYSTEM_SPANS).map((span) => span.map((row) => SYSTEMS_ROWS[row].phthong.label));
    expect(ends.map(([from]) => from)).toEqual(['Πα', 'Πα']);
    expect(greek['systems_repeated']).toContain('αρχίζουν εδώ από τον Πα,');
    expect(greek['systems_repeated']).toContain(`στη διαπασών ως τον ${ends[0][1]}, στον τροχό ως τον ${ends[1][1]}.`);
    for (const key of ['systems_moved', 'systems_repeated']) {
      const text = inOrder(key, '|\\d+');
      expect(text.english, key).toEqual(text.greek);
    }
  });

  it('the English pages have the Greek φθόγγοι and numbers in the same order', () => {
    for (const key of pages) {
      const text = inOrder(body(key), '|\\d+|\\n');
      expect(text.english, key).toEqual(text.greek);
    }
  });
});

describe('the listening tools say that they do not count the attractions (ClickUp 1amndjnwycf)', () => {
  it('for a φθόγγος sung with one does read as off, and as the one beside it', () => {
    // Α΄, heirmologic, § 59 (p. 50): Γα 4 τμήματα towards Δι, and Ζω 3 τμήματα down, where the melody does not pass it.
    const ladder = modeLadder(modeOf('first'), 0);
    const heard = (name: 'GA' | 'ZO', moria: number) => {
      const step = ladder.steps.find((each) => each.phthong.name === name && each.phthong.octave === 0)!;
      const reading = readLadderPitch(ladder, frequencyHz(step.moriaFromNi + moria))!;
      return [readingLabel(reading), Math.round(reading.deviationMoria), readingInTune(reading)];
    };
    expect(heard('GA', 2 * 4)).toEqual(['Δι', -4, false]);
    expect(heard('ZO', -2 * 3)).toEqual(['Κε', 4, false]);
    expect(greek['attractions_not_counted']).toContain('μπορεί να φανεί έξω, ή σαν τον διπλανό του');
  });
});

describe('the υφέσεις and the διέσεις are what the 1881 Committee writes (ClickUp 1amndjnwyba)', () => {
  const PAGE = 'theory_topic_yfeseis_dieseis_body';

  it('in five sizes, each with the book’s sign', () => {
    // § 37, p. 43: from one to five ἑκτημόρια of the major tone, which has 6 τμήματα (§ 5, p. 32), 12 μόρια.
    expect(ACCIDENTALS.map(({ moria }) => moria)).toEqual([1, 2, 3, 4, 5].map((sixths) => (sixths * 2 * 6) / 6));
    /** The lines across each tail, counted on the page of the book: the characters of the font, then what it lacks. */
    const lines = { 0x1d0d4: 0, 0x1d0d5: 1, 0x1d0d6: 2, 0x1d0d7: 3, 0x1d0d0: 0, 0x1d0d1: 1, 0x1d0d2: 2, 0x1d0d3: 3 };
    for (const sign of ['yfesis', 'diesis'] as const) {
      const drawn = ACCIDENTALS.map((size) => size[sign]);
      expect(
        drawn.map(({ char, extra }) => lines[char.codePointAt(0) as keyof typeof lines] + (extra ? 1 : 0)),
        sign,
      ).toEqual([0, 1, 2, 3, 4]);
    }
    // The older value of the plain sign: § 36, p. 43.
    for (const [text, sixths, tail, step, older] of [
      [
        greek[PAGE],
        'ένα ως πέντε έκτα του μείζονος τόνου, που έχει 12',
        'ουρά χωρίς γραμμή',
        'Κάθε γραμμή στην ουρά προσθέτει 2 μόρια',
        'Στα παλιότερα βιβλία το σημάδι χωρίς γραμμή σημαίνει ημιτόνιο',
      ],
      [
        english[PAGE],
        'one to five sixths of the major tone, which has 12',
        'a tail with no line',
        'Each line across the tail adds 2 moria',
        'In older books the sign with no line means a semitone',
      ],
    ]) {
      for (const said of [sixths, tail, step, older]) expect(text).toContain(said);
      expect(text.match(/\d+(?= (?:μόρια|moria))|\d+(?= (?:ως|to))/g)).toEqual(['2', '10', '2']);
    }
  });

  it('and two that last, on Κε for Ζω and on Γα for Βου', () => {
    // The second § 37, p. 44.
    expect([LASTING_YFESIS, LASTING_DIESIS].map(({ char }) => char.codePointAt(0))).toEqual([0x1d0d9, 0x1d0d8]);
    const yfesis = inOrder('yfeseis_dieseis_lasting_yfesis', '|ύφεση', '|lowered');
    const diesis = inOrder('yfeseis_dieseis_lasting_diesis', '|δίεση', '|raised');
    expect(yfesis.greek).toEqual(['Ke', 'Zo', 'lowered']);
    expect(diesis.greek).toEqual(['Ga', 'Vou', 'raised']);
    expect([yfesis.english, diesis.english]).toEqual([yfesis.greek, diesis.greek]);
    // The text above the signs names the two too: the search of the menu reads a page's text alone.
    expect(inOrder(PAGE).greek).toEqual(['Ke', 'Ga']);
  });

  it('the cards’ line on the attractions opens the page, in both languages', () => {
    for (const texts of [greek, english]) {
      expect(findTopicLinks(texts['mode_theory_attractions_more']).map((link) => link.topicKey)).toEqual([
        'yfeseis_dieseis',
      ]);
    }
  });

  it('and every size the attractions name has its sign', () => {
    const sizes = new Set(ACCIDENTALS.map(({ moria }) => moria));
    for (const { attractions } of Object.values(MODE_THEORY)) {
      const named = (greek[attractions].match(/\d+/g) ?? []).map(Number);
      expect(named.length).toBeGreaterThan(0);
      expect(
        named.filter((size) => !sizes.has(size)),
        attractions,
      ).toEqual([]);
    }
  });
});

describe('the φθορές are what the 1881 Committee writes (ClickUp 1amndjnwyan)', () => {
  const PAGE = 'theory_topic_phthores_body';
  const lines = greek['phthores_signs'].split('\n');

  it('a line for each sign, which says what its φθόγγος becomes, and Γ΄’s own last with no effect', () => {
    expect(ALL_PHTHORA_SIGNS).toHaveLength(13);
    for (const texts of [greek, english]) expect(texts['phthores_signs'].split('\n')).toHaveLength(13);
    PHTHORAI.forEach((phthora, i) => {
      const [name] = phthoraNameArgs(phthora);
      const becomes =
        phthora.name === 'DIATONIC_HIGH_NI'
          ? 'γίνεται ο υψηλός Νη' // § 117, p. 61: «τὸν Νη τῆς Νήτης»
          : phthora.name === 'ENHARMONIC'
            ? 'Η εφαρμογή τον γράφει Γα' // § 79, pp. 53–54, names three
            : phthora.name === 'DIATONIC_ZO'
              ? 'γίνεται διατονικός Ζω' // § 110, p. 60
              : `γίνεται ${name}`;
      expect(lines[i], phthora.name).toContain(becomes);
      // The top of its tetrachord or pentachord, or the base: as «Άκου τη διαφορά» plays it.
      if (phthora.name !== 'ENHARMONIC')
        expect(/κορυφή|υψηλός/.test(lines[i]), phthora.name).toBe(phthora.top ?? false);
    });
    expect(lines[12]).toContain('δεν γράφει τι κάνει');
    // The same signs beside the same names on the card of each ήχος.
    const onTheCards = Object.values(MODE_THEORY).flatMap((theory) => theory.phthoraSigns);
    expect([...new Set(onTheCards)].sort()).toEqual([...ALL_PHTHORA_SIGNS].sort());
  });

  it('with the μόρια of the scales the app plays', () => {
    const over = (index: number): number[] => (lines[index].match(/\d+/g) ?? []).map(Number);
    const up = (phthora: (typeof PHTHORAI)[number]): readonly number[] => {
      const from = PHTHONG_NAMES.indexOf(phthora.becomes) - PHTHONG_NAMES.indexOf(phthora.scale.base) + 7;
      return Array.from({ length: 7 }, (_, i) => phthora.scale.intervals[(from + i) % 7]);
    };
    const index = (name: string): number => PHTHORAI.findIndex((phthora) => phthora.name === name);
    for (const name of ['SECOND_DI', 'PLAGAL_SECOND_PA']) {
      expect(over(index(name)), name).toEqual(up(PHTHORAI[index(name)]).slice(0, 3));
    }
    const enharmonic = up(PHTHORAI[index('ENHARMONIC')]);
    const down = [...enharmonic].reverse().slice(0, 3);
    // The last number is the Committee's year.
    expect(over(index('ENHARMONIC'))).toEqual([...enharmonic.slice(0, 3), ...down, 1881]);
  });

  it('the page’s example is what the ladder does with Νη on Γα (§ 111, p. 60)', () => {
    const placement = { phthora: 'DIATONIC_NI', on: 'GA' } as const;
    const text = greek[PAGE];
    for (const name of ['GA', 'DI', 'KE', 'ZO'] as const) {
      const [from, to] = [name, takenAs(placement, name)].map((each) => PHTHONG_DISPLAY[each].displayName);
      expect(text).toContain(`${from} γίνεται ${to}`);
    }
    expect(applyPhthora(DIATONIC, placement).moves).toEqual([
      { phthong: 'KE', moria: -2 },
      { phthong: 'ZO', moria: -4 },
    ]);
    expect(text).toContain('Ο Κε κατεβαίνει 2 μόρια και ο Ζω κατεβαίνει 4.');
  });

  it('the English has the same φθόγγοι and numbers in the same order', () => {
    const { greek: el, english: en } = inOrder('phthores_signs', '|\\d+|\\n');
    expect(en).toEqual(el);
  });

  // § 54, p. 49: a testimony shows the ήχος at the start of the μέλος, a φθορά in the middle, whenever it changes.
  it('the cards of the ήχοι, «Χρόες» and the testimonies open the page, which opens the last two', () => {
    for (const texts of [greek, english]) {
      for (const key of ['mode_theory_phthores_more', 'theory_topic_chroai_body', 'theory_topic_testimonies_body']) {
        expect(
          findTopicLinks(texts[key]).map((link) => link.topicKey),
          key,
        ).toContain('phthores');
      }
      const opened = findTopicLinks(texts[PAGE], 'phthores').map((link) => link.topicKey);
      expect(new Set(opened)).toEqual(new Set(['testimonies', 'chroai']));
    }
  });
});
