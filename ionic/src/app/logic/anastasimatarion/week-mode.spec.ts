import { resolveTone } from '../calendar/liturgical-tone';
import { type LocalDate, formatLocalDate, localDate, parseLocalDate, plusDays } from '../calendar/local-date';
import { toneAnnouncementAt } from '../calendar/tone-announcement';
import { MODES, modeOfToneIndex } from '../music/mode';
import { modeNameKey } from '../music/mode-resources';

import { MODE_ORDER, modeName } from './labels';
import {
  DAY_MODE_BADGE,
  VESPERS_MODE_BADGE,
  WEEK_MODE_BADGE,
  type CurrentMode,
  currentMode,
  currentModeNow,
  modeKeyOf,
  openingModeKey,
  showsOtherMode,
  weekModeKey,
} from './week-mode';

/** `2026-09-23T18:00` → the date and the second of the day. */
function moment(text: string): [LocalDate, number] {
  const [day, time] = text.split('T');
  const [hours, minutes] = time.split(':').map(Number);
  return [parseLocalDate(day) as LocalDate, hours * 3600 + minutes * 60];
}

const at = (text: string): CurrentMode | null => currentMode(...moment(text));
const date = (text: string): LocalDate => parseLocalDate(text) as LocalDate;

function everyDayOf(year: number, check: (day: LocalDate) => void): void {
  for (let day = localDate(year, 1, 1); day.year === year; day = plusDays(day, 1)) check(day);
}

/**
 * `AnastasimatarionWeekModeTest`: the expected modes are the tones printed on published Sunday charts for 2026
 * (Pascha 12 April) and the Pentecostarion rubrics for Bright Week, not the output of the code.
 */
describe('the week mode (native AnastasimatarionWeekModeTest)', () => {
  it('opens a Pentecostarion week on its own tone', () => {
    expect(weekModeKey(date('2026-04-29'))).toBe('second');
    expect(weekModeKey(date('2026-05-27'))).toBe('plagal_second');
    expect(weekModeKey(date('2026-06-10'))).toBe('plagal_fourth');
    expect(weekModeKey(date('2026-04-22'))).toBe('first');
  });

  it('opens each day of Bright Week on the tone of the day', () => {
    ['first', 'second', 'third', 'fourth', 'plagal_first', 'plagal_second', 'plagal_fourth'].forEach((key, offset) => {
      expect(weekModeKey(plusDays(date('2026-04-12'), offset))).toBe(key);
    });
  });

  it('has no mode of the week in Holy Week and the week of Pentecost', () => {
    for (let offset = 0; offset <= 6; offset++) {
      expect(weekModeKey(plusDays(date('2026-04-05'), offset))).toBeNull();
      expect(weekModeKey(plusDays(date('2026-05-31'), offset))).toBeNull();
    }
  });

  it('opens an ordinary week on the tone of the week', () => {
    expect(weekModeKey(date('2026-09-25'))).toBe('varys');
  });

  it('opens the tone the calendar names, every day of 2026', () => {
    everyDayOf(2026, (day) => {
      const tone = resolveTone(day);
      const key = weekModeKey(day);
      expect(key === null ? null : modeName(key), formatLocalDate(day)).toBe(tone.mode ? modeNameKey(tone.mode) : null);
    });
  });
});

/** `AnastasimatarionCurrentModeTest`: the badge is true in every kind, and absent when there is no tone. */
describe('the current mode and its badge (native AnastasimatarionCurrentModeTest)', () => {
  it('names the tone of the week in an ordinary week', () => {
    expect(at('2026-09-23T18:00')).toEqual({ modeKey: 'varys', badgeKey: WEEK_MODE_BADGE });
    expect(at('2026-09-26T11:59')).toEqual({ modeKey: 'varys', badgeKey: WEEK_MODE_BADGE });
  });

  it('opens tonight’s vespers tone from Saturday noon', () => {
    expect(at('2026-09-26T12:00')).toEqual({ modeKey: 'plagal_fourth', badgeKey: VESPERS_MODE_BADGE });
    expect(at('2026-09-26T23:59')).toEqual({ modeKey: 'plagal_fourth', badgeKey: VESPERS_MODE_BADGE });
    expect(at('2026-09-27T00:00')).toEqual({ modeKey: 'plagal_fourth', badgeKey: WEEK_MODE_BADGE });
  });

  it('names the tone of the day in Bright Week until the evening', () => {
    expect(at('2026-04-14T10:00')).toEqual({ modeKey: 'third', badgeKey: DAY_MODE_BADGE });
    expect(at('2026-04-14T18:00')).toEqual({ modeKey: 'fourth', badgeKey: VESPERS_MODE_BADGE });
    expect(at('2026-04-18T18:00')).toEqual({ modeKey: 'first', badgeKey: VESPERS_MODE_BADGE });
  });

  it('has no mode in Holy Week until Holy Saturday afternoon', () => {
    expect(at('2026-04-08T18:00')).toBeNull();
    expect(at('2026-04-11T11:59')).toBeNull();
    expect(at('2026-04-11T15:00')).toEqual({ modeKey: 'first', badgeKey: VESPERS_MODE_BADGE });
  });

  it('keeps the week’s tone on the evening of Lazarus Saturday', () => {
    expect(at('2026-04-04T18:00')).toEqual({ modeKey: 'first', badgeKey: WEEK_MODE_BADGE });
  });

  it('always opens the tone the home card announces, every six hours of 2026', () => {
    everyDayOf(2026, (day) => {
      for (const hour of [0, 6, 12, 18]) {
        const announced = toneAnnouncementAt(day, hour * 3600).currentToneIndex;
        const expected = announced === null ? null : MODE_ORDER[announced];
        expect(currentMode(day, hour * 3600)?.modeKey ?? null, `${formatLocalDate(day)} ${hour}:00`).toBe(expected);
      }
    });
  });

  it('reads the device clock now', () => {
    const now = new Date(2026, 8, 26, 12, 0, 0);
    expect(currentModeNow(now)).toEqual({ modeKey: 'plagal_fourth', badgeKey: VESPERS_MODE_BADGE });
  });
});

/** `AnastasimatarionRequestedModeTest`: the calendar opens the selected week's mode. */
describe('the requested mode (native AnastasimatarionRequestedModeTest)', () => {
  it('opens the mode the calendar asks for', () => {
    for (const key of MODE_ORDER) expect(openingModeKey(null, key)).toBe(key);
  });

  it('keeps the mode that was on screen', () => {
    expect(openingModeKey('first', 'plagal_fourth')).toBe('first');
    expect(openingModeKey('first', null)).toBe('first');
  });

  it('ignores an unknown key', () => {
    expect(openingModeKey('ninth', 'varys')).toBe('varys');
    expect(openingModeKey(null, null)).toBeNull();
    expect(openingModeKey('', 'Varys')).toBeNull();
  });

  it('opens from the calendar the mode its headline names, every day of 2026', () => {
    everyDayOf(2026, (day) => {
      const tone = resolveTone(day);
      const key = modeKeyOf(tone);
      expect(key === null ? null : modeName(key), formatLocalDate(day)).toBe(tone.mode ? modeNameKey(tone.mode) : null);
    });
    expect(modeKeyOf(resolveTone(date('2026-04-08')))).toBeNull();
    expect(modeKeyOf(resolveTone(date('2026-06-01')))).toBeNull();
    expect(modeKeyOf(resolveTone(date('2026-09-30')))).toBe('plagal_fourth');
  });

  it('names the shown mode only when the badge names another', () => {
    const weekOfFirst = { modeKey: 'first', badgeKey: WEEK_MODE_BADGE };
    expect(showsOtherMode('plagal_fourth', weekOfFirst)).toBe(true);
    expect(showsOtherMode('first', weekOfFirst)).toBe(false);
    expect(showsOtherMode('plagal_fourth', null)).toBe(false);
  });
});

/** `AnastasimatarionFollowsModeTest`: one full round of the cycle opens the modes in the cycle's order. */
describe('the Anastasimatarion follows the tone cycle (native AnastasimatarionFollowsModeTest)', () => {
  it('opens the mode of their tone on eight consecutive Sundays', () => {
    const modes = Array.from({ length: 8 }, (_, week) => {
      const sunday = plusDays(date('2026-06-14'), week * 7);
      const tone = resolveTone(sunday);
      expect(tone.toneIndex, formatLocalDate(sunday)).not.toBeNull();
      const mode = modeOfToneIndex(tone.toneIndex as number);
      expect(weekModeKey(sunday)).toBe(mode.key);
      expect(MODE_ORDER[tone.toneIndex as number]).toBe(mode.key);
      expect(modeName(mode.key)).toBe(modeNameKey(tone.mode!));
      return mode;
    });
    expect(modes).toEqual([...MODES]);
  });

  it('labels the modes in the order of the cycle', () => {
    expect(MODE_ORDER).toEqual(MODES.map((mode) => mode.key));
    expect(MODE_ORDER.map(modeName)).toEqual(MODES.map(modeNameKey));
  });
});
