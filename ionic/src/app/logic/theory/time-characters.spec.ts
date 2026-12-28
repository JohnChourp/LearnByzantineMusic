import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import drawables from '../../theme/drawables.json';
import { modeLadder, DIATONIC } from '../modes/scales';
import { beatsOf, TICKS_PER_BEAT, wholeBeats } from '../music/beats';
import { Phthong } from '../music/phthong';
import { rhythmDurations, rhythmNote, rhythmProblems, rhythmTotal } from '../music/rhythm-mapper';
import { timeSign } from '../music/time-sign';

import { ALL_COMPOSITIONS } from './climbing-compositions';
import { NEUMES, type Neume } from './neume';
import type { NeumeForm } from './neume-form';
import { QUALITY_SIGNS } from './quality-signs';
import {
  TIME_CARDS,
  TIME_EQUATIONS,
  TIME_EXAMPLES,
  TIME_PAUSES,
  noteTermIndices,
  quantitySigns,
  rowRhythm,
  timeTileWidth,
} from './time-characters';
import { equationCues, exampleMelody, exampleTempo, rhythmBeatCount, rowCues } from './time-example-playback';

/** The strings the page ships, as `ShownBeats` reads them. */
const LANGUAGES = { el, en } as unknown as Readonly<Record<string, Readonly<Record<string, string>>>>;
const FRACTIONS: Readonly<Record<string, number>> = {
  '½': beatsOf(1, 2),
  '⅓': beatsOf(1, 3),
  '⅔': beatsOf(2, 3),
  '¼': beatsOf(1, 4),
  '¾': beatsOf(3, 4),
};

/** The length a label shows, in ticks: a fraction sign, alone or before «παύση», or the whole χρόνοι its first number says. */
function shown(language: string, key: string): number {
  const text = LANGUAGES[language][key];
  if (text === undefined) throw new Error(`${language}: no string ${key}`);
  const fraction = text.split(' ')[0];
  if (fraction in FRACTIONS) return FRACTIONS[fraction];
  const whole = /\d+/.exec(text);
  if (!whole) throw new Error(`${language}: the label «${text}» shows no length`);
  return wholeBeats(Number(whole[0]));
}

const half = beatsOf(1, 2);
const third = beatsOf(1, 3);
const quarter = beatsOf(1, 4);
const threeQuarters = beatsOf(3, 4);

describe('Χαρακτήρες Χρόνου follow the time rules (native TimeCharactersFollowTheRulesTest)', () => {
  const equations = Object.entries(TIME_EQUATIONS);

  it('covers every equation of the page, and every card shows one', () => {
    expect(equations.length).toBe(13);
    const onCards = TIME_CARDS.flatMap((card) => card.equations);
    expect(new Set(onCards)).toEqual(new Set(Object.values(TIME_EQUATIONS)));
  });

  it('is a melody the rules accept, every equation', () => {
    for (const [name, equation] of equations) expect(rhythmProblems(equation.rhythm), name).toEqual([]);
  });

  it('labels every note with the length the rules give, in Greek and English', () => {
    let checked = 0;
    for (const language of Object.keys(LANGUAGES)) {
      for (const [name, equation] of equations) {
        const where = `${language}, ${name}`;
        const equalsAt = equation.terms.findIndex((term) => term.isEquals);
        expect(equalsAt, where).toBeGreaterThan(0);
        const labels = (from: number, to: number) =>
          equation.terms
            .slice(from, to)
            .filter((term) => term.label !== '')
            .map((term) => shown(language, term.label));
        const before = labels(0, equalsAt);
        const after = labels(equalsAt + 1, equation.terms.length);
        const durations = rhythmDurations(equation.rhythm);
        if (before.length > 0) {
          // The γοργόν family: one label per written note, then their total after the «=».
          expect(before, `${where}: the notes`).toEqual(durations);
          expect(after, `${where}: the total`).toEqual([rhythmTotal(equation.rhythm)]);
        } else {
          // The αργόν family: the reading carries one label per note.
          expect(after, `${where}: the notes it is read as`).toEqual(durations);
        }
        checked++;
      }
    }
    expect(checked).toBe(2 * 13);
  });

  it('reads the αργόν family as the γοργόν and the dots it is drawn with', () => {
    const readings = equations.filter(([, eq]) =>
      eq.terms
        .slice(
          0,
          eq.terms.findIndex((t) => t.isEquals),
        )
        .every((t) => t.label === ''),
    );
    expect(readings.map(([name]) => name).sort()).toEqual(['argo', 'diargo', 'triargo']);
    for (const [name, equation] of readings) {
      const reading = equation.terms.slice(equation.terms.findIndex((t) => t.isEquals) + 1).map((term) =>
        rhythmNote(
          (term.form?.glyphs ?? []).flatMap((g) => {
            const sign = (NEUMES[g.neume] as { timeSign?: Parameters<typeof timeSign>[0] }).timeSign;
            return sign ? [timeSign(sign)] : [];
          }),
        ),
      );
      expect(rhythmDurations(reading), name).toEqual(rhythmDurations(equation.rhythm));
    }
  });

  it('shows in the κλάσμα and dots table what each adds', () => {
    expect(TIME_EXAMPLES.length).toBe(4);
    for (const language of Object.keys(LANGUAGES)) {
      for (const row of TIME_EXAMPLES) {
        const text = LANGUAGES[language][row.meaning];
        // «1 φθόγγο για N χρόνους»: the last number is how long the note lasts.
        const numbers = text.match(/\d+/g) ?? [];
        expect(rhythmDurations(rowRhythm(row)), `${language}: «${text}»`).toEqual([
          wholeBeats(Number(numbers[numbers.length - 1])),
        ]);
      }
    }
  });
});

describe('where the κλάσμα and the απλή go (1881 Committee, § 21, p. 39; ClickUp 1amndjnwyc9)', () => {
  const drawn: Readonly<Record<string, readonly NeumeForm[]>> = {
    'Χαρακτήρες Χρόνου': Object.values(TIME_EQUATIONS).flatMap((equation) =>
      equation.terms.flatMap((term) => (term.form ? [term.form] : [])),
    ),
    'Συνθέσεις ανάβασης': ALL_COMPOSITIONS.flatMap((composition) => [...composition.combined, ...composition.parts]),
    Ποιότητος: QUALITY_SIGNS.flatMap((sign) =>
      sign.examples.flatMap((example) => [...example.combined, ...example.parts]),
    ),
  };
  /** The quantity signs that a drawing puts one of [signs] on. */
  const carriers = (forms: readonly NeumeForm[], ...signs: readonly Neume[]) =>
    forms
      .map((f) => f.glyphs.map((g) => g.neume))
      .filter((neumes) => neumes.some((neume) => signs.includes(neume)))
      .map((neumes) => neumes.filter((neume) => NEUMES[neume].kind === 'QUANTITY'));

  it('is kept by every drawing of the lessons', () => {
    for (const [lesson, forms] of Object.entries(drawn)) {
      const dotted = carriers(forms, 'APLI', 'DIPLI', 'TRIPLI');
      const withKlasma = carriers(forms, 'KLASMA');
      expect(dotted.length + withKlasma.length, lesson).toBeGreaterThan(0);
      for (const signs of [...dotted, ...withKlasma]) expect(signs, lesson).not.toEqual(['KENTIMATA']);
      for (const signs of withKlasma) expect(signs, lesson).not.toContain('YPORROI');
    }
  });

  it('is what the lesson says', () => {
    expect(LANGUAGES['el']['time_placement_apli']).toBe(
      'Η απλή μπαίνει κάτω από όλους τους χαρακτήρες ποσότητος, εκτός από τα κεντήματα. ' +
        'Κάτω από την υπορροή μεγαλώνει τον δεύτερο φθόγγο της.',
    );
    expect(LANGUAGES['el']['time_placement_klasma']).toBe(
      'Το κλάσμα μπαίνει σε όλους τους χαρακτήρες ποσότητος, εκτός από την υπορροή και τα κεντήματα.',
    );
  });
});

describe('what «Άκου» plays (native TimeExamplesPlayTheRulesTest)', () => {
  const expected: Readonly<Record<string, number[]>> = {
    gorgo: [half, half],
    'presentedGorgo[0]': [threeQuarters, quarter],
    'presentedGorgo[1]': [quarter, threeQuarters],
    digorgo: [third, third, third],
    'presentedDigorgo[0]': [half, quarter, quarter],
    'presentedDigorgo[1]': [quarter, half, quarter],
    'presentedDigorgo[2]': [quarter, quarter, half],
    trigorgo: [quarter, quarter, quarter, quarter],
    argo: [half, half, wholeBeats(2)],
    diargo: [half, half, wholeBeats(3)],
    triargo: [half, half, wholeBeats(4)],
    vareiaGorgon: [half, half],
    stavros: [half, half],
  };
  /** The examples whose second note is a rest. */
  const halfRests = ['vareiaGorgon', 'stavros'];
  const rowLengths: readonly number[] = [2, 2, 3, 4, 1, 2, 3].map(wholeBeats);
  const rows = [...TIME_EXAMPLES, ...TIME_PAUSES];

  it('has a sequence for every example of the page', () => {
    expect(Object.keys(expected).sort()).toEqual(Object.keys(TIME_EQUATIONS).sort());
    expect(rows.length).toBe(7);
  });

  it('plays every character with the lengths the rules give, every note sounding but the rests of half a χρόνος', () => {
    for (const [name, lengths] of Object.entries(expected)) {
      const equation = TIME_EQUATIONS[name];
      expect(rhythmDurations(equation.rhythm), name).toEqual(lengths);
      const sounded = equationCues(equation, 80).flatMap((cue) => (cue.type === 'sound' ? [cue.note] : []));
      expect(sounded, name).toEqual(halfRests.includes(name) ? [0] : lengths.map((_, i) => i));
    }
  });

  it('cuts the note before a rest of half a χρόνος at its middle, and says so under the sign (§ 26–27, p. 41)', () => {
    for (const name of halfRests) {
      const equation = TIME_EQUATIONS[name];
      // At 60 a χρόνος is a second: Πα sounds for its first half, silence for the second, one click, the end.
      expect(equationCues(equation, 60), name).toEqual([
        {
          type: 'sound',
          atMillis: 0,
          note: 0,
          frequencyHz: modeLadder(DIATONIC, 0).stepFor(new Phthong('PA'))!.frequencyHz,
        },
        { type: 'click', atMillis: 0, beat: 0, accented: true },
        { type: 'silence', atMillis: 500, note: 1 },
        { type: 'end', atMillis: 1000 },
      ]);
      expect(noteTermIndices(equation), name).toEqual([0, 1]);
      expect(el[equation.terms[1].label as 'time_half_rest'], name).toBe('½ παύση');
    }
  });

  it('tints in each new example the sign it teaches, and draws the γοργόν over the βαρεία', () => {
    const drawn = (name: string) => TIME_EQUATIONS[name].terms[1].form!.glyphs.map((g) => g.neume);
    expect(drawn('vareiaGorgon')).toEqual(['VAREIA_APLI', 'GORGON']);
    expect(drawn('stavros')).toEqual(['STAVROS']);
    expect([...TIME_EQUATIONS['vareiaGorgon'].highlight]).toEqual(['GORGON']);
    expect([...TIME_EQUATIONS['stavros'].highlight]).toEqual(['STAVROS']);
  });

  it('holds one note in each κλάσμα and dots row, and the rests are silent, with a click on every χρόνος', () => {
    rows.forEach((row, index) => {
      const rhythm = rowRhythm(row);
      expect(rhythmDurations(rhythm), row.meaning).toEqual([rowLengths[index]]);
      const cues = rowCues(row, 80);
      const sounded = cues.filter((cue) => cue.type === 'sound').map((cue) => (cue as { note: number }).note);
      const silent = cues.filter((cue) => cue.type === 'silence').map((cue) => (cue as { note: number }).note);
      const rest = [...rhythm[0].signs].some((sign) => sign.isRest);
      expect(sounded).toEqual(rest ? [] : [0]);
      expect(silent).toEqual(rest ? [0] : []);
      const beats = rowLengths[index] / TICKS_PER_BEAT;
      expect(cues.filter((cue) => cue.type === 'click').map((cue) => (cue as { beat: number }).beat)).toEqual(
        Array.from({ length: beats }, (_, i) => i),
      );
      expect(rhythmBeatCount(rhythm)).toBe(beats);
    });
  });

  it('says the length of each rest in every language', () => {
    for (const language of Object.keys(LANGUAGES)) {
      for (const row of TIME_PAUSES) {
        expect(wholeBeats(Number(/\d+/.exec(LANGUAGES[language][row.meaning])?.[0])), language).toBe(
          rhythmTotal(rowRhythm(row)),
        );
      }
    }
  });
});

describe('the words of the 1881 Committee', () => {
  const texts = (language: string, has: RegExp): string[] =>
    Object.entries(LANGUAGES[language])
      .filter(([key, text]) => /^(duotrio|time|vareia|stavros|digorgo)/.test(key) && has.test(text))
      .map(([key]) => key)
      .sort();

  it('are θέση and άρση for the halves of a χρόνος alone (§ 9, p. 34): the metronome says «πρώτος χρόνος»', () => {
    const halves = ['stavros_definition', 'time_thesis_arsis_definition', 'vareia_gorgon_definition'];
    expect(texts('el', /(^|[^\p{L}])(θέσ|άρσ)/iu)).toEqual(halves);
    expect(texts('en', /thes[ie]s|arsis/i)).toEqual(halves);
    for (const key of ['duotrio_vibration_hint', 'duotrio_foot_hint', 'duotrio_hand_cd']) {
      expect(LANGUAGES['el'][key], key).toMatch(/πρώτος? χρόνος?/i);
      expect(LANGUAGES['en'][key], key).toMatch(/first beat/i);
    }
  });

  it('put a 3 under the δίγοργον of three equal parts (§ 23, p. 39), and the card says what it means', () => {
    // The picture holds the sign and the 3 under it: taller than wide, and drawn in its own proportions.
    const { width, height } = drawables.digorgo;
    expect(NEUMES.DIGORGON.drawable).toBe('digorgo');
    expect(height).toBeGreaterThan(width);
    const drawn = [
      ...TIME_CARDS.flatMap((card) => card.equations.flatMap((eq) => eq.terms.flatMap((term) => term.form ?? []))),
      ...ALL_COMPOSITIONS.flatMap((c) => [...c.combined, ...c.parts]),
    ].flatMap((f) => f.glyphs.filter((g) => g.neume === 'DIGORGON').map((g) => g.w / g.h));
    expect(drawn).toHaveLength(3);
    for (const proportions of [NEUMES.DIGORGON.width / NEUMES.DIGORGON.height, ...drawn]) {
      expect(proportions).toBeCloseTo(width / height, 1);
    }
    expect(TIME_CARDS.find((card) => card.title === 'digorgo')?.body).toEqual(['digorgo_definition']);
    for (const language of Object.keys(LANGUAGES)) expect(LANGUAGES[language]['digorgo_definition']).toContain('3');
  });
});

describe('the melody «Άκου» sings (native TimeExampleMelodyTest)', () => {
  const pa = new Phthong('PA');
  const vou = new Phthong('VOU');
  const ga = new Phthong('GA');
  const melody = (name: string) => {
    const equation = TIME_EQUATIONS[name];
    return exampleMelody(equation.rhythm, quantitySigns(equation)).map((p) => p?.label ?? null);
  };

  it('keeps the γοργόν family on the ίσον', () => {
    expect(quantitySigns(TIME_EQUATIONS['gorgo'])).toEqual(['ISON', 'ISON']);
    expect(melody('gorgo')).toEqual([pa.label, pa.label]);
    expect(melody('digorgo')).toEqual([pa.label, pa.label, pa.label]);
    expect(melody('trigorgo')).toEqual([pa.label, pa.label, pa.label, pa.label]);
  });

  it('climbs the αργόν with its κεντήματα and ολίγον', () => {
    for (const name of ['argo', 'diargo', 'triargo']) {
      expect(quantitySigns(TIME_EQUATIONS[name]), name).toEqual(['ISON', 'KENTIMATA', 'OLIGON']);
      expect(melody(name), name).toEqual([pa.label, vou.label, ga.label]);
    }
  });

  it('repeats a note with no quantity sign and gives a rest no pitch', () => {
    expect(exampleMelody([rhythmNote([timeSign('KLASMA')])], [null]).map((p) => p?.label)).toEqual([pa.label]);
    const withRest = [rhythmNote(), rhythmNote([timeSign('VAREIA_APLI')]), rhythmNote()];
    expect(exampleMelody(withRest, ['OLIGON', null, 'OLIGON']).map((p) => p?.label ?? null)).toEqual([
      vou.label,
      null,
      ga.label,
    ]);
  });

  it('sounds the 8 Ήχοι page diatonic ladder', () => {
    const ladder = modeLadder(DIATONIC, 0);
    const sounds = equationCues(TIME_EQUATIONS['argo'], 80).flatMap((cue) =>
      cue.type === 'sound' ? [cue.frequencyHz] : [],
    );
    expect(sounds).toEqual([pa, vou, ga].map((p) => ladder.stepFor(p)?.frequencyHz));
  });
});

describe('«Άκου» tempo (native TimeExampleTempoTest)', () => {
  it('plays at the saved tempo, «Αργά» at half of it and never below the metronome minimum', () => {
    expect(exampleTempo(80, false)).toBe(80);
    expect(exampleTempo(80, true)).toBe(40);
    expect(exampleTempo(110, true)).toBe(55);
    expect(exampleTempo(60, true)).toBe(40);
  });
});

describe('the page lights the note that sounds', () => {
  it('lights the labelled written notes of the γοργόν family and the reading of the αργόν family', () => {
    expect(noteTermIndices(TIME_EQUATIONS['gorgo'])).toEqual([0, 1]);
    expect(noteTermIndices(TIME_EQUATIONS['trigorgo'])).toEqual([0, 1, 2, 3]);
    expect(noteTermIndices(TIME_EQUATIONS['argo'])).toEqual([3, 4, 5]);
  });

  it('sizes the tiles as the native: the widest glyph span + 22, within 56 … 150', () => {
    const argo = TIME_EQUATIONS['argo'];
    // Ολίγον 70 + 22.
    expect(timeTileWidth(argo.terms[1].form!)).toBe(92);
    // A lone ίσον: 62 + 22.
    expect(timeTileWidth(argo.terms[0].form!)).toBe(84);
  });
});
