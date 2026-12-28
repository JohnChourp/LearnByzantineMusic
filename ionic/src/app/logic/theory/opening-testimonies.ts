import { MODES, type Mode } from '../music/mode';
import type { PhthongName } from '../music/phthong';

/**
 * The opening testimonies (αρκτικές μαρτυρίες) of the eight ήχοι, the sign at the start of a hymn, as the 1881 Committee
 * prints them (ClickUp 1amndjnwyc3): § 57 (p. 50), § 66 (p. 52), § 74 (p. 53), § 81 (p. 54), § 89 (p. 56), § 97 (p. 57),
 * § 105 (p. 59) and § 112 (p. 61). Each was compared with the page.
 *
 * Four of them are testimonies of the Μέση, so they are the pictures the page already has. The others are put together
 * from characters of the app's own music font; the few pieces that it lacks are paths.
 */

/** A piece of a drawn sign, in thousandths of the em. A text starts at its baseline, a path at its top left. */
export interface SignPiece {
  /** A character of the music font. */
  readonly music?: string;
  /** The name of a φθόγγος, in the letters of the app. */
  readonly letters?: string;
  /** What the font lacks. */
  readonly path?: string;
  readonly x: number;
  readonly y: number;
  /** The size of the text, or the scale of the path. */
  readonly size: number;
}

export interface SignDrawing {
  /** The SVG `viewBox` around the pieces. */
  readonly box: readonly [x: number, y: number, width: number, height: number];
  readonly pieces: readonly SignPiece[];
}

/** One opening testimony: the φθόγγος of the ήχος's base, a picture or a drawing, and the line under it. */
export interface Opening {
  readonly phthong: PhthongName;
  readonly picture?: string;
  readonly drawing?: SignDrawing;
  /** A string key, and the key of the name that fills its blank. */
  readonly caption?: { readonly text: string; readonly name?: string };
}

const music = (code: number, x: number, y: number, size = 1000): SignPiece => ({
  music: String.fromCodePoint(code),
  x,
  y,
  size,
});
const letters = (text: string, x: number, y: number): SignPiece => ({ letters: text, x, y, size: 175 });
const path = (d: string, x: number, y: number, size = 1): SignPiece => ({ path: d, x, y, size });

const OLIGON = 0x1d047;
const PSIFISTON = 0x1d05a;
const DIPLI = 0x1d086;
const SECOND = 0x1d0a5;
const TRIFONIA = 0x1d0a7;
const PLAGAL = 0x1d0ab;
const HARD_CHROMATIC = 0x1d0c5;
const ZO = 0x1d0ee;
const KENTIMATA = 0x1d0f0;

/** The sign over the one of Πα and Κε in the first ήχος. */
const FIRST =
  'M64 0C72-3 84-1 82 7L38 66C35 72 40 75 50 73L98 63C104 62 104 68 100 73 88 88 68 95 46 94 20 93 0 86 2 72 3 64 12 56 20 48Z';
/** The sign of Πα and Κε, and the one of Νη, as the page's pictures have them: the font's are of another hand. */
const PA_SIGN =
  'M178 18C186-2 224-4 223 18L217 365C214 405 152 406 151 362L165 262 172 168C150 190 125 199 98 199 40 199 0 156 0 104 0 45 48 3 88 4 128 5 160 22 174 42ZM118 31C84 31 54 84 54 124 54 160 72 181 96 180 134 178 160 130 160 82 160 52 144 31 118 31Z';
const NI_SIGN =
  'M400 379C365 385 325 362 300 322 293 290 298 240 292 197 262 190 234 160 230 122 227 102 236 88 232 72 220 58 185 58 175 72 159 104 163 164 170 222 174 304 156 334 80 364 36 364-2 314 2 262 7 202 55 162 135 169 128 104 130 62 145 32 165 2 190 5 225 0 275 2 300 27 301 62 307 112 300 142 310 170 340 182 374 187 372 242 367 312 372 357 400 379ZM140 190C95 192 54 242 60 310 95 312 135 302 140 262Z';
/** The Γ of the third ήχος: taller than the font's. */
const GA_LETTER = 'M0 0H114L110 21 41 23V97H8V21L0 18Z';

/** The sign of Πα with its two dots; [x] and [y] are its top left, without them. */
const paSign = (x: number, y: number): SignPiece[] => [music(DIPLI, x - 46, y + 93, 520), path(PA_SIGN, x, y, 0.45)];

const FIRST_SIGN = [path(FIRST, 8, 0), ...paSign(8, 170)];
const SECOND_SIGN = [
  music(OLIGON, -103, 396),
  music(SECOND, -133, 457, 1150),
  music(DIPLI, 13, 247, 600),
  music(KENTIMATA, 311, 304, 520),
];
const VARYS_SIGN = [music(OLIGON, -103, 396), music(PSIFISTON, -116, 347), music(KENTIMATA, 136, 302, 520)];
const ZO_OF_VARYS = [music(ZO, 557, 390, 900), music(TRIFONIA, 500, 353, 870)];

const from = (phthong: string) => ({ text: 'openings_from', name: `phthong_${phthong}` });
const ofMesi = (phthong: PhthongName, written: string, text: string): Opening => ({
  phthong,
  picture: `diatonic_intermediates_testimonial_${written}`,
  caption: { text },
});

const OPENINGS: Readonly<Record<string, readonly Opening[]>> = {
  first: [
    {
      phthong: 'PA',
      drawing: { box: [-15, -15, 410, 390], pieces: [...FIRST_SIGN, letters('Πα', 165, 235)] },
      caption: from('pa'),
    },
    {
      phthong: 'KE',
      drawing: { box: [-15, -15, 410, 390], pieces: [...FIRST_SIGN, letters('Κε', 165, 235)] },
      caption: from('ke'),
    },
  ],
  // The sign names no φθόγγος: Δι is the base (§ 64, p. 51).
  second: [{ phthong: 'DI', drawing: { box: [-30, -15, 540, 270], pieces: SECOND_SIGN } }],
  third: [
    {
      phthong: 'GA',
      drawing: {
        box: [-15, -15, 520, 240],
        pieces: [
          music(OLIGON, -103, 396),
          path(GA_LETTER, 18, 112),
          music(DIPLI, 78, 320, 700),
          music(KENTIMATA, 287, 317, 560),
        ],
      },
      caption: { text: 'openings_written_so' },
    },
    ofMesi('GA', 'ga', 'openings_or_so'),
  ],
  fourth: [
    ofMesi('PA', 'pa', 'mode_theory_style_sticheraric'),
    ofMesi('VOU', 'bou', 'mode_theory_style_eirmologic'),
    ofMesi('DI', 'di', 'mode_theory_style_papadic'),
  ],
  plagal_first: [
    {
      phthong: 'PA',
      drawing: {
        box: [-15, -15, 690, 355],
        pieces: [music(PLAGAL, -118, 550, 1150), ...paSign(290, 142), letters('Πα', 425, 185)],
      },
    },
  ],
  plagal_second: [
    {
      phthong: 'PA',
      drawing: {
        box: [-15, -40, 830, 310],
        pieces: [
          music(PLAGAL, -93, 430, 900),
          music(SECOND, 137, 395),
          music(DIPLI, 256, 231, 600),
          letters('Πα', 580, 215),
          music(HARD_CHROMATIC, 511, 332, 550),
        ],
      },
    },
  ],
  varys: [
    {
      phthong: 'GA',
      drawing: {
        box: [-25, -135, 885, 420],
        pieces: [...VARYS_SIGN, letters('Γα', 615, 10), music(TRIFONIA, 500, 353, 870)],
      },
      caption: from('ga'),
    },
    {
      phthong: 'ZO',
      drawing: { box: [-25, -135, 885, 420], pieces: [...VARYS_SIGN, ...ZO_OF_VARYS] },
      caption: from('zo'),
    },
    {
      phthong: 'ZO',
      drawing: { box: [-30, -135, 890, 420], pieces: [...SECOND_SIGN, ...ZO_OF_VARYS] },
      caption: { text: 'openings_diatonic_from', name: 'phthong_zo' },
    },
  ],
  plagal_fourth: [
    {
      phthong: 'NI',
      drawing: {
        box: [-15, -15, 735, 290],
        pieces: [music(PLAGAL, -94, 435, 910), path(NI_SIGN, 235, 20, 0.55), letters('Νη', 500, 190)],
      },
    },
  ],
};

/** The eight ήχοι in their order, each with its opening testimonies. */
export const OPENING_TESTIMONIES: readonly { readonly mode: Mode; readonly openings: readonly Opening[] }[] = MODES.map(
  (mode) => ({ mode, openings: OPENINGS[mode.key] }),
);
