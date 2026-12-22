import { type Locator, type Page, expect, test } from '@playwright/test';

import palettes from '../src/app/theme/palettes.json';

// «Ημερολόγιο Ήχου Εβδομάδας» (ClickUp 1amndjntq9d), against the native `WeeklyModeCalendarScreen`, on the app's own
// εορτολόγιο as the build copies it from the native assets.
const PREFIX = 'CapacitorStorage.';
const TOUCH_TARGET = 48;
// The calendar's own XML colours, the same in every theme.
const SELECTED = 'rgb(21, 101, 192)';
const TODAY_BACKGROUND = 'rgb(232, 241, 255)';
const TODAY_TEXT = 'rgb(13, 71, 161)';

function rgbOf(hex: string): string {
  const value = parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16}, ${(value >> 8) & 0xff}, ${value & 0xff})`;
}

/**
 * A text as the page draws it, line breaks included, in one Unicode form: the εορτολόγιο writes some polytonic
 * accents as other code points than this file does.
 */
async function shown(locator: Locator): Promise<string> {
  return (await locator.evaluate((element) => (element as HTMLElement).innerText)).normalize('NFC');
}

/** The app on Wednesday 9 December 2026. */
async function start(page: Page, path: string, saved: Record<string, string> = {}): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12, 0));
  await page.addInitScript(
    ([prefix, values]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(values)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, saved] as const,
  );
  await page.goto(path);
}

/**
 * The month the row is on. The title shows the month, or its `short` form when the long one does not fit (ClickUp
 * 1amndjnte66), as on the Pixel 7; the button is named by what it shows, then by the whole month.
 */
async function expectMonth(page: Page, month: string, short: string): Promise<void> {
  const button = page.getByTestId('calendar-month-label');
  const title = button.locator('.nav__month-text');
  await expect(title).toHaveText(new RegExp(`^(${month}|${short})$`));
  const described = `Επιλογή μήνα και έτους. Τρέχον: ${month}`;
  const shown = (await title.textContent())?.trim();
  await expect(button).toHaveAccessibleName(shown === month ? described : `${short}. ${described}`);
}

/** The calendar, with the εορτολόγιο read. */
async function open(page: Page, saved: Record<string, string> = {}): Promise<void> {
  await start(page, '/calendar', saved);
  await expect(page.getByTestId('calendar-celebration')).toBeVisible();
}

test('the home tile opens the calendar on today, and the day fills in when the εορτολόγιο is read', async ({
  page,
}) => {
  await start(page, '/');
  await page.getByTestId('home-tile-calendar').click();

  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByTestId('lesson-title')).toHaveText('Ημερολόγιο Ήχου Εβδομάδας');
  await expectMonth(page, 'Δεκέμβριος 2026', 'Δεκ 2026');
  await expect(page.getByTestId('calendar-tone-name')).toHaveText('Β’ Ήχος');
  await expect(page.getByTestId('calendar-week-range')).toHaveText('Εβδομάδα: 6 Δεκ 2026 – 12 Δεκ 2026');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Δεκεμβρίου 2026');
  await expect(page.getByTestId('calendar-day-9')).toHaveAttribute('aria-pressed', 'true');

  // The file is read in the background: then the two cards drop their rings and the days get their dots.
  await expect(page.getByTestId('calendar-celebration')).toHaveCount(1);
  await expect(page.getByTestId('calendar-loading')).toHaveCount(0);
  await expect(page.getByTestId('calendar-celebration')).toContainText('Κανονική ημέρα');
  await expect(page.getByTestId('calendar-reading')).toHaveText(['ΠΡΟΣ ΓΑΛΑΤΑΣ Δ´ 22 - 27', 'ΚΑΤΑ ΛΟΥΚΑΝ Η´ 16 - 21']);
  await expect(page.getByTestId('calendar-reading').first()).toHaveAttribute(
    'aria-label',
    'Άνοιγμα αναγνώσματος: ΠΡΟΣ ΓΑΛΑΤΑΣ Δ´ 22 - 27',
  );
  await expect(page.getByTestId('calendar-coverage-notice')).toHaveCount(0);
  await expect(page.getByTestId('calendar-day-25').locator('.day__dot')).toHaveAttribute(
    'data-marker',
    'public_holiday',
  );
  await expect(page.getByTestId('calendar-day-25')).toHaveAttribute('aria-label', '25 Δεκεμβρίου 2026, Επίσημη αργία');
  await expect(page.getByTestId('calendar-day-25').locator('.day__dot')).toHaveCSS(
    'background-color',
    'rgb(198, 40, 40)',
  );
});

test('a pressed day is selected in the calendar’s blue, and today keeps its own', async ({ page }) => {
  await open(page);
  const today = page.getByTestId('calendar-day-9');
  const christmas = page.getByTestId('calendar-day-25');
  await expect(today).toHaveCSS('background-color', SELECTED);

  await christmas.click();

  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Παρασκευή, 25 Δεκεμβρίου 2026');
  await expect(christmas).toHaveAttribute('aria-pressed', 'true');
  await expect(christmas).toHaveCSS('background-color', SELECTED);
  await expect(christmas).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(christmas.locator('.day__dot')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(today).toHaveCSS('background-color', TODAY_BACKGROUND);
  await expect(today).toHaveCSS('color', TODAY_TEXT);
  await expect(today).toHaveCSS('border-top-color', SELECTED);

  // The day's entries by priority: the first at once, the rest behind a button.
  await expect(page.getByTestId('calendar-celebration')).toHaveCount(1);
  await expect(page.getByTestId('calendar-celebration')).toContainText('Επίσημη αργία');
  await expect(page.getByTestId('calendar-celebration')).toContainText('Χριστούγεννα');
  await page.getByTestId('calendar-extras-toggle').click();
  await expect(page.getByTestId('calendar-extras-toggle')).toHaveText('Απόκρυψη επιπλέον');
  await expect(page.getByTestId('calendar-celebration')).toHaveCount(3);
  await page.getByTestId('calendar-extras-toggle').click();
  await expect(page.getByTestId('calendar-extras-toggle')).toHaveText('Εμφάνιση επιπλέον (2)');
  await expect(page.getByTestId('calendar-celebration')).toHaveCount(1);
});

test('left open past midnight, today moves to the new day and the selected day stays', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 9, 23, 0) });
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), `${PREFIX}app_language_onboarding_completed`);
  await page.goto('/calendar');
  await page.getByTestId('calendar-day-25').click();
  await expect(page.getByTestId('calendar-day-9')).toHaveCSS('background-color', TODAY_BACKGROUND);

  await page.clock.runFor('01:01:00');
  await expect(page.getByTestId('calendar-day-10')).toHaveCSS('background-color', TODAY_BACKGROUND);
  await expect(page.getByTestId('calendar-day-9')).not.toHaveCSS('background-color', TODAY_BACKGROUND);
  await expect(page.getByTestId('calendar-day-25')).toHaveAttribute('aria-pressed', 'true');
});

test('the arrows move a month, «Σήμερα» comes back, and a month that is not all filled in says so', async ({
  page,
}) => {
  await open(page);
  await page.getByTestId('calendar-day-25').click();

  await page.getByTestId('calendar-next').click();
  await expectMonth(page, 'Ιανουάριος 2027', 'Ιαν 2027');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Δευτέρα, 25 Ιανουαρίου 2027');
  // 2027 has its feasts, but no readings yet.
  await expect(page.getByTestId('calendar-coverage-notice')).toContainText('τα αναγνώσματα δεν έχουν συμπληρωθεί');
  await expect(page.getByTestId('calendar-readings-empty')).toHaveText('Δεν βρέθηκαν αναγνώσματα για την ημέρα.');
  await expect(page.getByTestId('calendar-day-9')).not.toHaveClass(/day--today/);

  await page.getByTestId('calendar-prev').click();
  await page.getByTestId('calendar-prev').click();
  await expectMonth(page, 'Νοέμβριος 2026', 'Νοέ 2026');
  await expect(page.getByTestId('calendar-coverage-notice')).toHaveCount(0);

  await page.getByTestId('calendar-today').click();
  await expectMonth(page, 'Δεκέμβριος 2026', 'Δεκ 2026');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Δεκεμβρίου 2026');
});

test('the picker opens on the visible month, changes nothing before «Επιλογή», and goes to the month picked', async ({
  page,
}) => {
  await open(page);
  const picker = page.getByTestId('calendar-picker');
  const year = page.getByTestId('calendar-picker-year');
  const chip = (month: number) => page.getByTestId(`calendar-picker-month-${month}`);

  await page.getByTestId('calendar-month-label').click();
  await expect(picker.locator('.dialog__title')).toHaveText('Επιλογή μήνα και έτους');
  await expect(year).toHaveText('2026');
  await expect(picker.locator('.lesson-chip')).toHaveText([
    'Ιαν',
    'Φεβ',
    'Μάρ',
    'Απρ',
    'Μάι',
    'Ιούν',
    'Ιούλ',
    'Αύγ',
    'Σεπ',
    'Οκτ',
    'Νοέ',
    'Δεκ',
  ]);
  await expect(chip(6)).toHaveAttribute('aria-label', 'Ιούνιος');
  await expect(chip(12)).toHaveAttribute('aria-pressed', 'true');
  await expect(picker.locator('.lesson-chip[aria-pressed="true"]')).toHaveCount(1);

  // «Ακύρωση» leaves the calendar where it was, and the next opening starts from it again.
  await page.getByTestId('calendar-picker-year-up').click();
  await chip(2).click();
  await expect(year).toHaveText('2027');
  await page.getByTestId('calendar-picker-cancel').click();
  await expect(picker).toHaveCount(0);
  await expectMonth(page, 'Δεκέμβριος 2026', 'Δεκ 2026');

  await page.getByTestId('calendar-month-label').click();
  await expect(year).toHaveText('2026');
  await expect(chip(12)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('calendar-picker-year-down').click();
  await chip(4).click();
  await expect(chip(4)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('calendar-picker-confirm').click();

  await expect(picker).toHaveCount(0);
  await expectMonth(page, 'Απρίλιος 2025', 'Απρ 2025');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Απριλίου 2025');
  // Before the εορτολόγιο starts: the day gets the «no entry» card, and the month says why.
  await expect(page.getByTestId('calendar-coverage-notice')).toContainText('Δεν υπάρχουν ακόμη δεδομένα εορτολογίου');
  await expect(page.getByTestId('calendar-celebration')).toContainText('Δεν υπάρχει καταχωρημένη εορτή');
});

test('a week with no tone names its period and has no «Αναστάσιμα του ήχου»', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('calendar-open-anastasimatarion')).toHaveText('Αναστάσιμα του ήχου');

  // Holy Week of 2026: Pascha is on 12 April.
  await page.getByTestId('calendar-month-label').click();
  await page.getByTestId('calendar-picker-month-4').click();
  await page.getByTestId('calendar-picker-confirm').click();

  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Πέμπτη, 9 Απριλίου 2026');
  await expect(page.getByTestId('calendar-tone-name')).toHaveText(
    'Κυριακή των Βαΐων – Μεγάλη Εβδομάδα: χωρίς ήχο εβδομάδας',
  );
  await expect(page.getByTestId('calendar-week-range')).toHaveText('Εβδομάδα: 5 Απρ 2026 – 11 Απρ 2026');
  await expect(page.getByTestId('calendar-open-anastasimatarion')).toHaveCount(0);

  await page.getByTestId('calendar-day-13').click();
  await expect(page.getByTestId('calendar-tone-name')).toHaveText('Διακαινήσιμος – ήχος ημέρας: Β’ Ήχος');
  await expect(page.getByTestId('calendar-open-anastasimatarion')).toBeVisible();
});

test('a reading opens its text on the ancient, Νεοελληνικά swaps it, and back returns to the chosen day', async ({
  page,
}) => {
  await open(page);
  // Not today: back must find the calendar still on the day the reading came from.
  await page.getByTestId('calendar-day-26').click();

  await page.getByTestId('calendar-reading').first().click();
  await expect(page).toHaveURL(/\/calendar\/reading\?id=2026-12-26-apostle-1&date=2026-12-26$/);
  // The calendar stays under it, as the native activity below.
  const reading = page.locator('app-reading-text');
  await expect(reading.getByTestId('lesson-title')).toHaveText('Κείμενο αναγνώσματος');
  await expect(reading.getByTestId('reading-reference')).toHaveText("ΠΡΟΣ ΤΙΜΟΘΕΟΝ Α' Ϛ´ 11 - 16");
  await expect(reading.getByTestId('reading-mode-ancient')).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => shown(reading.getByTestId('reading-text')))
    .toContain('11 Σὺ δέ, ὦ ἄνθρωπε τοῦ Θεοῦ, ταῦτα φεῦγε'.normalize('NFC'));

  await reading.getByTestId('reading-mode-modern').click();
  await expect(reading.getByTestId('reading-mode-modern')).toHaveAttribute('aria-pressed', 'true');
  await expect(reading.getByTestId('reading-mode-ancient')).toHaveAttribute('aria-pressed', 'false');
  await expect
    .poll(() => shown(reading.getByTestId('reading-text')))
    .toContain('11 Συ δε, ω άνθρωπε του Θεού'.normalize('NFC'));

  for (const testId of ['reading-mode-ancient', 'reading-mode-modern', 'lesson-back']) {
    const box = await reading.getByTestId(testId).boundingBox();
    expect(box?.height, testId).toBeGreaterThanOrEqual(TOUCH_TARGET);
  }

  await reading.getByTestId('lesson-back').click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByTestId('calendar-day-26')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('calendar-day-9')).toHaveAttribute('aria-pressed', 'false');
});

test('a reading opened on its own reads the εορτολόγιο, and keeps the passage’s line breaks', async ({ page }) => {
  await start(page, '/calendar/reading?id=2026-07-06-apostle-1&date=2026-07-06');

  await expect(page.getByTestId('reading-mode-modern')).toBeVisible();
  await page.getByTestId('reading-mode-modern').click();
  const text = page.getByTestId('reading-text');
  await expect.poll(() => shown(text)).toContain('εύχομαι\nνα είναι πάντοτε μαζί σας. Αμήν.'.normalize('NFC'));
  await expect(text).toHaveCSS('white-space', 'pre-wrap');
});

test('a reading that is not there says so, with no choice', async ({ page }) => {
  await start(page, '/calendar/reading?id=missing&date=2026-12-09');

  await expect(page.getByTestId('reading-reference')).toHaveText('Δεν βρέθηκε παραπομπή αναγνώσματος.');
  await expect(page.getByTestId('reading-text')).toHaveText('Δεν βρέθηκε πλήρες κείμενο για το ανάγνωσμα.');
  await expect(page.getByTestId('reading-mode-ancient')).toHaveCount(0);
});

test('in the dark theme the cards follow the palette and the calendar keeps its own blue', async ({ page }) => {
  await open(page, { app_theme_mode: 'dark' });
  await expect(page.locator('html')).toHaveClass(/lbm-theme-dark/);

  await expect(page.getByTestId('calendar-month')).toHaveCSS('background-color', rgbOf(palettes.dark.surface));
  await expect(page.getByTestId('calendar-celebration')).toHaveCSS(
    'background-color',
    rgbOf(palettes.dark.celebrationNormalBg),
  );
  await expect(page.getByTestId('calendar-day-10')).toHaveCSS('background-color', rgbOf(palettes.dark.surface));
  await expect(page.getByTestId('calendar-day-9')).toHaveCSS('background-color', SELECTED);
  await page.getByTestId('calendar-day-10').click();
  await expect(page.getByTestId('calendar-day-9')).toHaveCSS('background-color', TODAY_BACKGROUND);
  await expect(page.getByTestId('calendar-day-9')).toHaveCSS('color', TODAY_TEXT);
});

test('the month keeps its year: the short month when the long one does not fit, then «Σήμερα» as an icon', async ({
  page,
}) => {
  // ClickUp 1amndjnte66: at large letters the title showed «Δεκέμβριος», with the year and ▾ cut off.
  const title = page.locator('[data-testid="calendar-month-label"] .nav__month-text');
  const arrow = page.locator('.nav__month-arrow');
  const today = page.getByTestId('calendar-today');
  const whole = () => title.evaluate((element) => element.scrollWidth <= element.clientWidth);

  await page.setViewportSize({ width: 600, height: 839 });
  await open(page, { app_font_step: '100' });
  await expect(title).toHaveText('Δεκέμβριος 2026');
  expect(await whole()).toBe(true);
  await expect(today).toHaveText('Σήμερα');
  await expect(today).not.toHaveAttribute('aria-label');

  // The Pixel 7's own width: the long month no longer fits.
  await page.setViewportSize({ width: 412, height: 839 });
  await expect(title).toHaveText('Δεκ 2026');
  expect(await whole()).toBe(true);
  await expect(today).toHaveText('Σήμερα');

  // A 360 px phone: «Σήμερα» gives up its text, and still says it to the screen reader.
  await page.setViewportSize({ width: 360, height: 839 });
  await expect(today).toHaveText('');
  await expect(today).toHaveAccessibleName('Σήμερα');
  await expect(title).toHaveText('Δεκ 2026');
  expect(await whole()).toBe(true);
  expect((await arrow.boundingBox())?.width).toBe(20);
  // Icon-only, it keeps its 48 px to touch.
  expect((await today.boundingBox())?.width).toBeGreaterThanOrEqual(TOUCH_TARGET);
  // The spoken name keeps the whole month, and a new month is measured as it comes.
  await expectMonth(page, 'Δεκέμβριος 2026', 'Δεκ 2026');
  await page.getByTestId('calendar-next').click();
  await expect(title).toHaveText('Ιαν 2027');
  await expectMonth(page, 'Ιανουάριος 2027', 'Ιαν 2027');

  // Wide again: the long month and the text come back.
  await page.setViewportSize({ width: 600, height: 839 });
  await expect(title).toHaveText('Ιανουάριος 2027');
  await expect(today).toHaveText('Σήμερα');
});

test('a resize draws the new title before the frame is painted, never the old one cut', async ({ page }) => {
  // ClickUp 1amndjnte66: the title changed one frame after a resize, so that frame showed «Δεκέμβριος 20…».
  await page.setViewportSize({ width: 600, height: 839 });
  await open(page, { app_font_step: '100' });
  await expect(page.locator('[data-testid="calendar-month-label"] .nav__month-text')).toHaveText('Δεκέμβριος 2026');

  // An observer made after the card's is called right after it, in the same frame, before that frame is painted.
  await page.evaluate(() => {
    const row = document.querySelector<HTMLElement>('[data-testid="calendar-month"] .nav')!;
    const titles: string[] = [];
    Object.assign(window, { shownTitles: titles });
    new ResizeObserver(() => titles.push(row.querySelector('.nav__month-text')!.textContent!.trim())).observe(row);
  });
  const shown = () => page.evaluate(() => (window as unknown as { shownTitles: string[] }).shownTitles);
  await expect.poll(shown).toEqual(['Δεκέμβριος 2026']);

  await page.setViewportSize({ width: 360, height: 839 });
  await expect.poll(shown).toEqual(['Δεκέμβριος 2026', 'Δεκ 2026']);
});

test('the month row, the readings and the buttons are at least 48 px to touch', async ({ page }) => {
  await open(page);
  await page.getByTestId('calendar-day-25').click();

  const controls = [
    'calendar-prev',
    'calendar-month-label',
    'calendar-next',
    'calendar-today',
    'calendar-open-anastasimatarion',
    'calendar-extras-toggle',
    'calendar-reading',
  ];
  for (const name of controls) {
    const box = await page
      .getByTestId(name)
      .first()
      .evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    expect({ name, width: box.width >= TOUCH_TARGET, height: box.height >= TOUCH_TARGET }).toEqual({
      name,
      width: true,
      height: true,
    });
  }
  // The month row fits the phone: nothing is pushed off its card.
  const row = await page.locator('.nav').evaluate((element) => [element.scrollWidth, element.clientWidth]);
  expect(row[0]).toBeLessThanOrEqual(row[1]);
});
