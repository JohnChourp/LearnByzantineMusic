import { Phthong, type PhthongName } from '../music/phthong';
import { timeSign, type TimeSign } from '../music/time-sign';

import { pitchTableFrequencyHz } from './pitch-table';

/**
 * One entry in a trainer melody, ported from the native `TrainerNote` (ClickUp 1amndjntq97): a φθόγγος at
 * an octave, its own length in χρόνοι (a 32-bit `Float` there, so always `Math.fround`ed here), the time
 * signs it carries and the syllable sung on it. Build one with {@link trainerNote}, which checks what the
 * native constructor checks.
 */
export interface TrainerNote {
  readonly phthong: PhthongName;
  readonly octaveShift: number;
  readonly baseDurationBeats: number;
  readonly signs: ReadonlySet<TimeSign>;
  /** The syllable sung on this note, or null; always in {@link cleanSyllable}'s form. */
  readonly syllable: string | null;
}

/** The longest syllable a note keeps: a syllable, or a short word, never a line of text. */
export const MAX_SYLLABLE_LENGTH = 12;

export function trainerNote(
  phthong: PhthongName,
  octaveShift = 0,
  baseDurationBeats = 1,
  signs: Iterable<TimeSign> = [],
  syllable: string | null = null,
): TrainerNote {
  if (syllable !== cleanSyllable(syllable)) {
    throw new Error(`a syllable is stored trimmed, short and never blank: '${syllable}'`);
  }
  return { phthong, octaveShift, baseDurationBeats: Math.fround(baseDurationBeats), signs: new Set(signs), syllable };
}

export function notePitch(note: TrainerNote): Phthong {
  return new Phthong(note.phthong, note.octaveShift);
}

/** Where the note sounds on the fixed diatonic table, Νη = 220 Hz. */
export function noteFrequencyHz(note: TrainerNote): number {
  return pitchTableFrequencyHz(note.phthong, note.octaveShift);
}

export function noteHasGorgo(note: TrainerNote): boolean {
  return note.signs.has(timeSign('GORGON'));
}

export function noteWithSign(note: TrainerNote, sign: TimeSign, enabled: boolean): TrainerNote {
  if (note.signs.has(sign) === enabled) {
    return note;
  }
  const signs = new Set(note.signs);
  if (enabled) {
    signs.add(sign);
  } else {
    signs.delete(sign);
  }
  return { ...note, signs };
}

export function noteWithGorgo(note: TrainerNote, enabled: boolean): TrainerNote {
  return noteWithSign(note, timeSign('GORGON'), enabled);
}

/** This note with the syllable the learner typed, cleaned; blank removes it. */
export function noteWithSyllable(note: TrainerNote, typed: string | null): TrainerNote {
  return { ...note, syllable: cleanSyllable(typed) };
}

/**
 * Kotlin's `Char.isWhitespace()` for one UTF-16 unit: Java's `isWhitespace` or `isSpaceChar`, i.e. the
 * Unicode space, line and paragraph separators (no-break spaces included) and `\t \n \v \f \r`, U+001C … U+001F.
 */
export function isKotlinWhitespace(char: string): boolean {
  const code = char.length === 1 ? char.charCodeAt(0) : -1;
  return (code >= 0x09 && code <= 0x0d) || (code >= 0x1c && code <= 0x1f) || UNICODE_SEPARATOR.test(char);
}

const UNICODE_SEPARATOR = /^[\p{Zs}\p{Zl}\p{Zp}]$/u;

/** Kotlin's `Char.isISOControl()`: U+0000 … U+001F and U+007F … U+009F. */
function isIsoControl(char: string): boolean {
  const code = char.charCodeAt(0);
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f);
}

/** Kotlin's `String.trim()`, which trims {@link isKotlinWhitespace} (Java's `String.trim` does not). */
export function kotlinTrim(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isKotlinWhitespace(text[start])) {
    start++;
  }
  while (end > start && isKotlinWhitespace(text[end - 1])) {
    end--;
  }
  return text.slice(start, end);
}

/**
 * [raw] as a note stores it: every run of spaces, line breaks or control characters made one space, none
 * at either end, cut to {@link MAX_SYLLABLE_LENGTH} UTF-16 units, and null when nothing is left.
 */
export function cleanSyllable(raw: string | null | undefined): string | null {
  if (raw == null) {
    return null;
  }
  let text = '';
  let gap = false;
  for (const char of raw.split('')) {
    if (isKotlinWhitespace(char) || isIsoControl(char)) {
      gap = text.length > 0;
    } else {
      if (gap) {
        text += ' ';
      }
      gap = false;
      text += char;
    }
  }
  const cut = text.slice(0, MAX_SYLLABLE_LENGTH);
  let end = cut.length;
  while (end > 0 && isKotlinWhitespace(cut[end - 1])) {
    end--;
  }
  return end === 0 ? null : cut.slice(0, end);
}
