import { type RhythmNote, rhythmNote } from '../music/rhythm-mapper';
import { type TimeSignName, timeSign } from '../music/time-sign';

import { NEUMES, type Neume } from './neume';
import { type NeumeForm, form, glyph } from './neume-form';

/**
 * «Χαρακτήρες Χρόνου», ported from the native `TimeCharacters.kt` (ClickUp 1amndjntq9b): the κλάσμα and κουκίδες that
 * lengthen a note, the βαρεία rests, and the γοργόν / δίγοργον / τρίγοργον / αργόν family that splits a χρόνο. Every
 * size and offset is the native one: the place of an upper glyph means something in the notation. This app's own, after
 * the 1881 Committee: the two rests of half a χρόνος (§ 26 and § 27, p. 41; ClickUp 1amndjnwycb), and the δίγοργον, whose
 * picture is taller here, with a 3 under the sign (§ 23, p. 39; 1amndjnwyca).
 *
 * The beat values under the notes are written by hand, but every equation also carries its [TimeEquation.rhythm], and
 * the unit tests fail when a label disagrees with what the time rules make of it.
 */

/** A symbol → meaning row of the examples and rests tables; [names] is the sign the examples table names. */
export interface TimeSymbolRow {
  readonly form: NeumeForm;
  /** The string key of what it means. */
  readonly meaning: string;
  readonly names?: Neume;
}

/** One term of an equation: a glyph [form] with an optional beat [label] below it, or the «=». */
export interface TimeTerm {
  readonly form?: NeumeForm;
  /** The string key of its beat value; empty when it has none. */
  readonly label: string;
  readonly isEquals: boolean;
}

/**
 * A worked time diagram read left → right: the written character(s), an «=», then the simpler notes it is read as.
 * Every neume in [highlight] is tinted crimson. [rhythm] is the same example for the time rules.
 */
export interface TimeEquation {
  readonly terms: readonly TimeTerm[];
  readonly highlight: ReadonlySet<Neume>;
  readonly rhythm: readonly RhythmNote[];
}

/** The row as «Άκου» plays it: one note carrying the row's sign, read off the glyph through the sign table. */
export function rowRhythm(row: TimeSymbolRow): RhythmNote[] {
  return [note(signOf(row.form.glyphs[0].neume))];
}

/**
 * Where in the terms each note of the rhythm is drawn: the labelled terms before the «=», or, when nothing before it is
 * labelled (the αργόν family), the labelled terms after it. «Άκου» lights these while their note sounds.
 */
export function noteTermIndices(equation: TimeEquation): number[] {
  const equalsAt = equation.terms.findIndex((term) => term.isEquals);
  const labelled = (index: number): boolean => equation.terms[index].label !== '';
  const indices = equation.terms.map((_, index) => index);
  const before = indices.filter((index) => index < equalsAt && labelled(index));
  return before.length > 0 ? before : indices.filter((index) => index > equalsAt && labelled(index));
}

/** For each note, the sign that moves the voice (ίσον, ολίγον, κεντήματα), or null when its term draws none. */
export function quantitySigns(equation: TimeEquation): (Neume | null)[] {
  return noteTermIndices(equation).map(
    (index) =>
      equation.terms[index].form?.glyphs.map((g) => g.neume).find((neume) => NEUMES[neume].kind === 'QUANTITY') ?? null,
  );
}

/* Glyph atoms, as the native styles. */

const ison = (dy = 0) => glyph('ISON', 62, 18, 'CENTER', 0, dy);
const oligon = () => glyph('OLIGON', 70, 18);

const isonTile = () => form(18, ison());
/** The reading's ίσον, 4 px up as in the αργόν rows. */
const isonRaised = () => form(18, ison(-4));

const isonGorgo = () => form(36, ison(), glyph('GORGON', 18, 9, 'CENTER', 5, -5));
const isonPresentedGorgo = () => form(54, ison(), glyph('GORGON_DOT_LEFT', 21, 10, 'TOP_CENTER', 2, 12));
const isonGorgoPresented = () => form(54, ison(), glyph('GORGON_DOT_RIGHT', 21, 10, 'TOP_CENTER', 2, 12));
const isonDigorgo = () => form(54, ison(), glyph('DIGORGON', 19, 22, 'TOP_CENTER', 8, 2));
const isonPresentedDigorgo = (neume: Neume, w: number) => form(54, ison(), glyph(neume, w, 18, 'TOP_CENTER', 8, 6));
const isonTrigorgo = () => form(54, ison(), glyph('TRIGORGON', 36, 18, 'TOP_CENTER', 12, 4));

const kentimataBelow = () => glyph('KENTIMATA', 25, 18, 'TOP_END', -4, 28);
const oligonArgo = () => form(54, oligon(), kentimataBelow(), glyph('ARGON', 13, 10, 'TOP_CENTER', 6, 6));
const oligonArgoFamily = (neume: Neume, w: number, dy: number) =>
  form(54, oligon(), kentimataBelow(), glyph(neume, w, 18, 'TOP_CENTER', 4, dy));
/** Κεντήματα carrying a γοργόν: the middle term of every αργόν reading. */
const kentimataGorgo = () => form(54, glyph('KENTIMATA', 30, 18), glyph('GORGON', 18, 9, 'TOP_CENTER', 2, 6));
/** Ολίγον carrying a κλάσμα or κουκίδες: the long note that closes an αργόν reading. */
const oligonWith = (neume: Neume, w: number, dx: number, dy: number) =>
  form(36, oligon(), glyph(neume, w, 18, 'TOP_CENTER', dx, dy));

const term = (f: NeumeForm, label = ''): TimeTerm => ({ form: f, label, isEquals: false });
const EQUALS: TimeTerm = { label: '', isEquals: true };
const note = (...signs: TimeSignName[]): RhythmNote => rhythmNote(signs.map(timeSign));

/** The time sign [neume] writes, from the sign table; a neume that writes none is a bug here. */
function signOf(neume: Neume): TimeSignName {
  const sign = (NEUMES[neume] as { timeSign?: TimeSignName }).timeSign;
  if (!sign) throw new Error(`${neume} is not a time sign`);
  return sign;
}

/** The κλάσμα and κουκίδες that add time to any σημαδόφωνο. */
export const TIME_EXAMPLES: readonly TimeSymbolRow[] = [
  { form: form(18, glyph('KLASMA', 48, 18)), meaning: 'phthong_1_for_2_time', names: 'KLASMA' },
  { form: form(18, glyph('APLI', 22, 18)), meaning: 'phthong_1_for_2_time', names: 'APLI' },
  { form: form(18, glyph('DIPLI', 56, 18)), meaning: 'phthong_1_for_3_time', names: 'DIPLI' },
  { form: form(18, glyph('TRIPLI', 70, 18)), meaning: 'phthong_1_for_4_time', names: 'TRIPLI' },
];

/** The βαρεία as a rest of one, two and three χρόνοι. */
export const TIME_PAUSES: readonly TimeSymbolRow[] = [
  { form: form(54, glyph('VAREIA_APLI', 36, 54)), meaning: 'pause_time_1' },
  { form: form(54, glyph('VAREIA_DIPLI', 50, 54)), meaning: 'pause_time_2' },
  { form: form(54, glyph('VAREIA_TRIPLI', 66, 54)), meaning: 'pause_time_3' },
];

/** Γοργόν: two ίσον in one χρόνο. */
export const GORGO: TimeEquation = {
  terms: [term(isonTile(), 'time_1_by_2'), term(isonGorgo(), 'time_1_by_2'), EQUALS, term(isonTile(), 'time_1')],
  highlight: new Set(['GORGON']),
  rhythm: [note(), note('GORGON')],
};

/** Παρεστιγμένο γοργόν: the dot gives the larger share to its side. */
export const PRESENTED_GORGO: readonly TimeEquation[] = [
  {
    terms: [
      term(isonTile(), 'time_3_by_4'),
      term(isonPresentedGorgo(), 'time_1_by_4'),
      EQUALS,
      term(isonTile(), 'time_1'),
    ],
    highlight: new Set(['GORGON_DOT_LEFT']),
    rhythm: [note(), note('GORGON_DOT_LEFT')],
  },
  {
    terms: [
      term(isonTile(), 'time_1_by_4'),
      term(isonGorgoPresented(), 'time_3_by_4'),
      EQUALS,
      term(isonTile(), 'time_1'),
    ],
    highlight: new Set(['GORGON_DOT_RIGHT']),
    rhythm: [note(), note('GORGON_DOT_RIGHT')],
  },
];

/** Δίγοργον: three ίσον in one χρόνο. */
export const DIGORGO: TimeEquation = {
  terms: [
    term(isonTile(), 'time_1_by_3'),
    term(isonDigorgo(), 'time_1_by_3'),
    term(isonTile(), 'time_1_by_3'),
    EQUALS,
    term(isonTile(), 'time_1'),
  ],
  highlight: new Set(['DIGORGON']),
  rhythm: [note(), note('DIGORGON'), note()],
};

const presentedDigorgo = (neume: Neume, w: number, labels: readonly [string, string, string]): TimeEquation => ({
  terms: [
    term(isonTile(), labels[0]),
    term(isonPresentedDigorgo(neume, w), labels[1]),
    term(isonTile(), labels[2]),
    EQUALS,
    term(isonTile(), 'time_1'),
  ],
  highlight: new Set([neume]),
  rhythm: [note(), note(signOf(neume)), note()],
});

/** Παρεστιγμένο δίγοργον: where the dot sits decides which of the three notes gets the half. */
export const PRESENTED_DIGORGO: readonly TimeEquation[] = [
  presentedDigorgo('DIGORGON_DOT_BOTTOM', 35, ['time_1_by_2', 'time_1_by_4', 'time_1_by_4']),
  presentedDigorgo('DIGORGON_DOT_MIDDLE', 27, ['time_1_by_4', 'time_1_by_2', 'time_1_by_4']),
  presentedDigorgo('DIGORGON_DOT_TOP', 35, ['time_1_by_4', 'time_1_by_4', 'time_1_by_2']),
];

/** Τρίγοργον: four notes in one χρόνο. */
export const TRIGORGO: TimeEquation = {
  terms: [
    term(isonTile(), 'time_1_by_4'),
    term(isonTrigorgo(), 'time_1_by_4'),
    term(isonTile(), 'time_1_by_4'),
    term(isonTile(), 'time_1_by_4'),
    EQUALS,
    term(isonTile(), 'time_1'),
  ],
  highlight: new Set(['TRIGORGON']),
  rhythm: [note(), note('TRIGORGON'), note(), note()],
};

const argoFamily = (written: NeumeForm, sign: Neume, closing: NeumeForm, closingLabel: string): TimeEquation => ({
  terms: [
    term(isonRaised()),
    term(written),
    EQUALS,
    term(isonRaised(), 'time_1_by_2'),
    term(kentimataGorgo(), 'time_1_by_2'),
    term(closing, closingLabel),
  ],
  highlight: new Set([sign]),
  rhythm: [note(), note(), note(signOf(sign))],
});

/** Αργόν: read as ίσον ½, κεντήματα with γοργόν ½, ολίγον with κλάσμα 2. */
export const ARGO = argoFamily(oligonArgo(), 'ARGON', oligonWith('KLASMA', 23, 0, 14), 'time_2');
/** Δίαργον: the closing ολίγον carries the διπλή and lasts 3. */
export const DIARGO = argoFamily(
  oligonArgoFamily('DIARGON', 17, 1),
  'DIARGON',
  oligonWith('DIPLI', 15, 8, 19),
  'time_3',
);
/** Τρίαργον: the closing ολίγον carries the τριπλή and lasts 4. */
export const TRIARGO = argoFamily(
  oligonArgoFamily('TRIARGON', 27, 1),
  'TRIARGON',
  oligonWith('TRIPLI', 25, 6, 19),
  'time_4',
);

/** Βαρεία with απλή, the γοργόν over the dot as § 26 prints it. */
const vareiaGorgon = () => form(54, glyph('VAREIA_APLI', 36, 54), glyph('GORGON', 18, 9, 'TOP_CENTER', 14, 4));
const stavros = () => form(54, glyph('STAVROS', 18, 20));

const halfRest = (written: NeumeForm, crimson: Neume, sign: TimeSignName): TimeEquation => ({
  terms: [term(isonTile(), 'time_1_by_2'), term(written, 'time_half_rest'), EQUALS, term(isonTile(), 'time_1')],
  highlight: new Set([crimson]),
  rhythm: [note(), note(sign)],
});

/** Βαρεία with γοργόν: the note before keeps its θέσις, its άρσις is silent (§ 26, p. 41). */
export const VAREIA_GORGON = halfRest(vareiaGorgon(), 'GORGON', 'VAREIA_GORGON');
/** Σταυρός: a rest of one άρσις, taken from the note before (§ 27, p. 41). */
export const STAVROS = halfRest(stavros(), 'STAVROS', 'STAVROS');

/** Every worked equation of the page, by the native name (`presentedGorgo[1]` …), for the tests and the cards. */
export const TIME_EQUATIONS: Readonly<Record<string, TimeEquation>> = {
  gorgo: GORGO,
  'presentedGorgo[0]': PRESENTED_GORGO[0],
  'presentedGorgo[1]': PRESENTED_GORGO[1],
  digorgo: DIGORGO,
  'presentedDigorgo[0]': PRESENTED_DIGORGO[0],
  'presentedDigorgo[1]': PRESENTED_DIGORGO[1],
  'presentedDigorgo[2]': PRESENTED_DIGORGO[2],
  trigorgo: TRIGORGO,
  argo: ARGO,
  diargo: DIARGO,
  triargo: TRIARGO,
  vareiaGorgon: VAREIA_GORGON,
  stavros: STAVROS,
};

/**
 * The page's equation cards in order: the title key, the body keys and the equations, as `TimeScreen`; then the two
 * rests of half a χρόνος.
 */
export const TIME_CARDS: readonly { title: string; body: readonly string[]; equations: readonly TimeEquation[] }[] = [
  { title: 'gorgo', body: ['gorgo_definition_1', 'gorgo_definition_2'], equations: [GORGO] },
  { title: 'presented_gorgo', body: ['presented_gorgo_definition'], equations: PRESENTED_GORGO },
  { title: 'digorgo', body: ['digorgo_definition'], equations: [DIGORGO] },
  { title: 'presented_digorgo', body: [], equations: PRESENTED_DIGORGO },
  { title: 'trigorgo', body: [], equations: [TRIGORGO] },
  { title: 'argo', body: [], equations: [ARGO] },
  { title: 'diargo', body: [], equations: [DIARGO] },
  { title: 'triargo', body: [], equations: [TRIARGO] },
  {
    title: 'vareia_gorgon',
    body: ['time_thesis_arsis_definition', 'vareia_gorgon_definition'],
    equations: [VAREIA_GORGON],
  },
  { title: 'stavros', body: ['stavros_definition'], equations: [STAVROS] },
];

/** The width of an equation tile: the widest glyph span + 22, kept within 56 … 150, as `EquationTermTile`. */
export function timeTileWidth(f: NeumeForm): number {
  const span = Math.max(...f.glyphs.map((g) => Math.abs(g.dx) * 2 + g.w));
  return Math.min(150, Math.max(56, span + 22));
}
