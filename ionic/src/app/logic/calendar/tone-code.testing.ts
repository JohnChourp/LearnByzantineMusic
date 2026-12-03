import { type WeeklyToneResult } from './liturgical-tone';

/** The fixtures' one-character form of a resolved date (see `codes` in calendar-tone.json). */
export function toneCode(tone: WeeklyToneResult): string {
  switch (tone.kind) {
    case 'WEEKLY':
      return String(tone.toneIndex);
    case 'BRIGHT_WEEK_DAY':
      return String.fromCharCode('a'.charCodeAt(0) + (tone.toneIndex ?? Number.NaN));
    case 'HOLY_WEEK':
      return 'H';
    case 'PENTECOST_WEEK':
      return 'P';
  }
}
