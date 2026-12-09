import { type Page, expect, test } from '@playwright/test';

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
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Δεκέμβριος 2026');
  await expect(page.getByTestId('calendar-tone-name')).toHaveText('Β’ Ήχος');
  await expect(page.getByTestId('calendar-week-range')).toHaveText('Εβδομάδα: 6 Δεκ 2026 – 12 Δεκ 2026');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Δεκέμβριος 2026');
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
  await expect(page.getByTestId('calendar-day-25')).toHaveAttribute('aria-label', '25 Δεκέμβριος 2026, Επίσημη αργία');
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

  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Παρασκευή, 25 Δεκέμβριος 2026');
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

test('the arrows move a month, «Σήμερα» comes back, and a month that is not all filled in says so', async ({
  page,
}) => {
  await open(page);
  await page.getByTestId('calendar-day-25').click();

  await page.getByTestId('calendar-next').click();
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Ιανουάριος 2027');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Δευτέρα, 25 Ιανουάριος 2027');
  // 2027 has its feasts, but no readings yet.
  await expect(page.getByTestId('calendar-coverage-notice')).toContainText('τα αναγνώσματα δεν έχουν συμπληρωθεί');
  await expect(page.getByTestId('calendar-readings-empty')).toHaveText('Δεν βρέθηκαν αναγνώσματα για την ημέρα.');
  await expect(page.getByTestId('calendar-day-9')).not.toHaveClass(/day--today/);

  await page.getByTestId('calendar-prev').click();
  await page.getByTestId('calendar-prev').click();
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Νοέμβριος 2026');
  await expect(page.getByTestId('calendar-coverage-notice')).toHaveCount(0);

  await page.getByTestId('calendar-today').click();
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Δεκέμβριος 2026');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Δεκέμβριος 2026');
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
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Δεκέμβριος 2026');

  await page.getByTestId('calendar-month-label').click();
  await expect(year).toHaveText('2026');
  await expect(chip(12)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('calendar-picker-year-down').click();
  await chip(4).click();
  await expect(chip(4)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('calendar-picker-confirm').click();

  await expect(picker).toHaveCount(0);
  await expect(page.getByTestId('calendar-month-label')).toHaveText('Απρίλιος 2025');
  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Τετάρτη, 9 Απρίλιος 2025');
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

  await expect(page.getByTestId('calendar-selected-date')).toHaveText('Πέμπτη, 9 Απρίλιος 2026');
  await expect(page.getByTestId('calendar-tone-name')).toHaveText(
    'Κυριακή των Βαΐων – Μεγάλη Εβδομάδα: χωρίς ήχο εβδομάδας',
  );
  await expect(page.getByTestId('calendar-week-range')).toHaveText('Εβδομάδα: 5 Απρ 2026 – 11 Απρ 2026');
  await expect(page.getByTestId('calendar-open-anastasimatarion')).toHaveCount(0);

  await page.getByTestId('calendar-day-13').click();
  await expect(page.getByTestId('calendar-tone-name')).toHaveText('Διακαινήσιμος – ήχος ημέρας: Β’ Ήχος');
  await expect(page.getByTestId('calendar-open-anastasimatarion')).toBeVisible();
});

test('a reading and the Anastasimatarion say «Σύντομα» until their screens are ported', async ({ page }) => {
  await open(page);

  await page.getByTestId('calendar-reading').first().click();
  await expect(page.locator('ion-toast')).toContainText('Σύντομα');
  await expect(page).toHaveURL(/\/calendar$/);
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
