/**
 * The signs of the υφέσεις and the διέσεις, as the 1881 Committee prints them (§ 37 and the second § 37, pp. 43–44;
 * ClickUp 1amndjnwyba). They are characters of the app's own font, each compared with the page of the book: a ring with
 * a tail, and one line across the tail for each ἑκτημόριον after the first.
 */
export interface AccidentalSign {
  /** The character of the font. */
  readonly char: string;
  /** What the font lacks of the sign, as an SVG path in the font's own measure. */
  readonly extra?: string;
  /** The part of the em that holds the sign, as an SVG `viewBox`. All are of one size, so the signs show at one scale. */
  readonly box: string;
}

export interface Accidental {
  /** The size in μόρια: an ἑκτημόριον of the major tone is 2. */
  readonly moria: number;
  readonly yfesis: AccidentalSign;
  readonly diesis: AccidentalSign;
}

const YFESIS_BOX = '70 -610 260 215';
const DIESIS_BOX = '90 -290 260 215';

const yfesis = (code: number, extra?: string): AccidentalSign => ({
  char: String.fromCodePoint(code),
  extra,
  box: YFESIS_BOX,
});
const diesis = (code: number, extra?: string): AccidentalSign => ({
  char: String.fromCodePoint(code),
  extra,
  box: DIESIS_BOX,
});

/**
 * The font stops at four ἑκτημόρια. The sign of five is the one of four with its tail longer by one more line: the end of
 * the tail and its last line, moved on by the distance between two lines.
 */
const FIFTH_OF_YFESIS = 'M148-447 133-438 162-416 150-403 124-427 97-403 78-417 107-441 81-465 89-472 119-447 132-462Z';
const FIFTH_OF_DIESIS =
  'M266-237 281-247 252-271 263-281 290-257 317-281 335-268 306-245 334-220 325-214 295-237 282-225Z';

/** Passing: each holds only for the φθόγγος it sits on. The five sizes, smallest first. */
export const ACCIDENTALS: readonly Accidental[] = [
  { moria: 2, yfesis: yfesis(0x1d0d4), diesis: diesis(0x1d0d0) },
  { moria: 4, yfesis: yfesis(0x1d0d5), diesis: diesis(0x1d0d1) },
  { moria: 6, yfesis: yfesis(0x1d0d6), diesis: diesis(0x1d0d2) },
  { moria: 8, yfesis: yfesis(0x1d0d7), diesis: diesis(0x1d0d3) },
  { moria: 10, yfesis: yfesis(0x1d0d7, FIFTH_OF_YFESIS), diesis: diesis(0x1d0d3, FIFTH_OF_DIESIS) },
];

/** Lasting until they are resolved: on Κε it lowers Ζω, on Γα it raises Βου. The book gives them no size. */
export const LASTING_YFESIS: AccidentalSign = { char: String.fromCodePoint(0x1d0d9), box: '32 -631 260 215' };
export const LASTING_DIESIS: AccidentalSign = { char: String.fromCodePoint(0x1d0d8), box: '32 -647 260 215' };
