import { type Page, expect, test } from '@playwright/test';

// «Αναστασιματάριο» (ClickUp 1amndjntq9d), against the native `AnastasimatarionScreen`, on the app's own catalog as
// the build copies it from the native assets. The browser has no recordings folder, so the page says how to keep
// recordings per hymn; the counts are the unit tests' and the device comparison's.
const PREFIX = 'CapacitorStorage.';
// A hair under 48 px: a box measured while its card still moves in can come out as 47.99997.
const TOUCH_TARGET = 47.99;

/** The app on Wednesday 9 December 2026, in the week of Β΄. */
async function start(page: Page, path: string): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12, 0));
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto(path);
}

/** Whether the chip [testId] is wholly in view on the row of modes, as the row is now: it may still be scrolling. */
async function chipInRow(page: Page, testId: string): Promise<boolean> {
  return page.getByTestId(testId).evaluate((chip) => {
    const row = chip.parentElement!.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    return box.left >= row.left - 0.5 && box.right <= row.right + 0.5;
  });
}

test('the home tile opens the mode of the week, its services and hymns, with no source anywhere', async ({ page }) => {
  await start(page, '/');
  await page.getByTestId('home-tile-anastasimatarion').click();

  await expect(page).toHaveURL(/\/anastasimatarion$/);
  const anastasimatarion = page.locator('app-anastasimatarion');
  await expect(anastasimatarion.getByTestId('lesson-title')).toHaveText('Αναστασιματάριο');
  await expect(anastasimatarion.getByTestId('anastasimatarion-mode-second')).toHaveAttribute('aria-pressed', 'true');
  await expect(anastasimatarion.locator('[aria-pressed="true"]')).toHaveCount(1);
  await expect(anastasimatarion.getByTestId('anastasimatarion-week-mode')).toHaveText('Ήχος της εβδομάδας: Β’ Ήχος');
  await expect(anastasimatarion.getByTestId('anastasimatarion-shown-mode')).toHaveCount(0);

  await expect(anastasimatarion.locator('[data-testid^="anastasimatarion-service-"] h2')).toHaveText([
    'Εσπερινός',
    'Όρθρος',
    'Θεία Λειτουργία',
  ]);
  await expect(anastasimatarion.getByTestId('anastasimatarion-hymn-01').locator('.hymn__code')).toHaveText('01');
  await expect(anastasimatarion.getByTestId('anastasimatarion-no-folder')).toHaveText(
    'Για να κρατάς ηχογραφήσεις ανά ύμνο, διάλεξε πρώτα φάκελο στη σελίδα «Ηχογραφήσεις».',
  );
  await expect(anastasimatarion.locator('[data-testid^="anastasimatarion-count-"]')).toHaveCount(0);
  expect(await anastasimatarion.innerText()).not.toMatch(/https?:|www\./i);

  // Another mode replaces the hymns.
  const firstIncipit = await anastasimatarion
    .getByTestId('anastasimatarion-hymn-02')
    .locator('.hymn__incipit')
    .innerText();
  await anastasimatarion.getByTestId('anastasimatarion-mode-third').click();
  await expect(anastasimatarion.getByTestId('anastasimatarion-mode-third')).toHaveAttribute('aria-pressed', 'true');
  await expect(anastasimatarion.getByTestId('anastasimatarion-shown-mode')).toHaveText('Δείχνει: Γ’ Ήχος');
  await expect(anastasimatarion.getByTestId('anastasimatarion-hymn-02').locator('.hymn__incipit')).not.toHaveText(
    firstIncipit,
  );
});

test('the tone card’s «Αναστασιματάριο» opens the current mode too', async ({ page }) => {
  await start(page, '/');
  await page.getByTestId('home-tone-anastasimatarion').click();
  await expect(page).toHaveURL(/\/anastasimatarion$/);
  await expect(page.getByTestId('anastasimatarion-mode-second')).toHaveAttribute('aria-pressed', 'true');
});

test('the calendar opens the selected week’s mode, scrolled into view, and back returns to the chosen day', async ({
  page,
}) => {
  await start(page, '/calendar');
  await expect(page.getByTestId('calendar-celebration')).toBeVisible();
  // The week of 27 September 2026 is in πλ. Δ΄, the last chip of the row.
  await page.getByTestId('calendar-month-label').click();
  await page.getByTestId('calendar-picker-month-9').click();
  await page.getByTestId('calendar-picker-confirm').click();
  await page.getByTestId('calendar-day-30').click();
  await expect(page.getByTestId('calendar-tone-name')).toHaveText('Πλάγιος του Δ’');

  await page.getByTestId('calendar-open-anastasimatarion').click();
  await expect(page).toHaveURL(/\/anastasimatarion\?mode=plagal_fourth$/);
  const anastasimatarion = page.locator('app-anastasimatarion');
  await expect(anastasimatarion.getByTestId('anastasimatarion-mode-plagal_fourth')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The row starts on Α΄, so πλ. Δ΄ is off it until the row scrolls.
  await expect.poll(() => chipInRow(page, 'anastasimatarion-mode-plagal_fourth')).toBe(true);
  expect(await chipInRow(page, 'anastasimatarion-mode-first')).toBe(false);
  // The badge still names this week's mode, so a line names the one shown.
  await expect(anastasimatarion.getByTestId('anastasimatarion-shown-mode')).toHaveText('Δείχνει: Πλάγιος του Δ’');
  await expect(anastasimatarion.getByTestId('anastasimatarion-week-mode')).toHaveText('Ήχος της εβδομάδας: Β’ Ήχος');
  await expect(anastasimatarion.getByTestId('anastasimatarion-group-anavathmoi')).toBeVisible();
  // Four antiphons in πλ. Δ΄, three in every other mode.
  await expect(anastasimatarion.getByTestId('anastasimatarion-service-orthros').locator('.hymn')).toHaveCount(29);

  await anastasimatarion.getByTestId('lesson-back').click();
  await expect(page).toHaveURL(/\/calendar$/);
  await expect(page.getByTestId('calendar-day-30')).toHaveAttribute('aria-pressed', 'true');
});

test('a hymn opens its page, which records into the hymn’s folder, and back returns to its mode', async ({ page }) => {
  await start(page, '/anastasimatarion?mode=third');
  const anastasimatarion = page.locator('app-anastasimatarion');
  const incipit = await anastasimatarion.getByTestId('anastasimatarion-hymn-02').locator('.hymn__incipit').innerText();
  await anastasimatarion.getByTestId('anastasimatarion-hymn-02').click();

  await expect(page).toHaveURL(/\/anastasimatarion\/hymn\?mode=third&code=02$/);
  const hymn = page.locator('app-hymn');
  await expect(hymn.getByTestId('lesson-title')).toHaveText(incipit);
  await expect(hymn.getByTestId('lesson-subtitle')).toHaveText('Γ’ Ήχος · Εσπερινός · Στιχηρά Αναστάσιμα');
  await expect(hymn.getByTestId('hymn-folder')).toHaveText(
    `Οι ηχογραφήσεις αποθηκεύονται στον φάκελο: Αναστασιματάριο › Ήχος Γ΄ › 02 ${incipit}`,
  );
  // The browser has no recordings folder.
  await expect(hymn.getByTestId('hymn-no-folder')).toBeVisible();
  await expect(hymn.getByTestId('hymn-no-recordings')).toHaveCount(0);
  expect(await hymn.innerText()).not.toMatch(/https?:|www\./i);

  await hymn.getByTestId('hymn-record').click();
  await expect(page).toHaveURL(/\/recordings\?/);
  const query = new URL(page.url()).searchParams;
  expect(Object.fromEntries(query)).toEqual({
    folder: `Αναστασιματάριο/Ήχος Γ΄/02 ${incipit}`,
    matchPrefix: '02 ',
    label: `Γ’ Ήχος · ${incipit}`,
  });
  await page.goBack();
  await expect(hymn.getByTestId('hymn-record')).toBeVisible();

  await hymn.getByTestId('lesson-back').click();
  await expect(page).toHaveURL(/\/anastasimatarion\?mode=third$/);
  await expect(anastasimatarion.getByTestId('anastasimatarion-mode-third')).toHaveAttribute('aria-pressed', 'true');
});

test('a hymn the catalog does not have says so', async ({ page }) => {
  await start(page, '/anastasimatarion/hymn?mode=third&code=99');
  await expect(page.getByTestId('hymn-missing')).toHaveText('Ο ύμνος δεν βρέθηκε στον κατάλογο.');
  await expect(page.getByTestId('hymn-record')).toHaveCount(0);
});

test('a hymn’s page keeps its back and its button at least 48 px to touch', async ({ page }) => {
  await start(page, '/anastasimatarion/hymn?mode=first&code=01');
  for (const testId of ['lesson-back', 'hymn-record']) {
    const box = await page
      .getByTestId(testId)
      .evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    expect({ testId, width: box.width >= TOUCH_TARGET, height: box.height >= TOUCH_TARGET }).toEqual({
      testId,
      width: true,
      height: true,
    });
  }
});

test('the modes, the hymns and back are at least 48 px to touch', async ({ page }) => {
  await start(page, '/anastasimatarion?mode=first');
  await expect(page.getByTestId('anastasimatarion-hymn-01')).toBeVisible();
  const targets = [
    'lesson-back',
    'anastasimatarion-mode-first',
    'anastasimatarion-mode-plagal_fourth',
    'anastasimatarion-hymn-01',
    'anastasimatarion-hymn-02',
  ];
  for (const testId of targets) {
    const box = await page
      .getByTestId(testId)
      .evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    expect({ testId, width: box.width >= TOUCH_TARGET, height: box.height >= TOUCH_TARGET }).toEqual({
      testId,
      width: true,
      height: true,
    });
  }
});

test('left open over Saturday noon, the badge moves to tonight’s mode and the mode on screen stays', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2026, 11, 26, 11, 30) });
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), `${PREFIX}app_language_onboarding_completed`);
  await page.goto('/anastasimatarion');
  const badge = page.getByTestId('anastasimatarion-week-mode');
  await expect(badge).toHaveText('Ήχος της εβδομάδας: Δ’ Ήχος');

  await page.clock.runFor('00:31:00');
  await expect(badge).toHaveText('Από τον εσπερινό απόψε: Πλάγιος του Α’');
  await expect(page.getByTestId('anastasimatarion-shown-mode')).toHaveText('Δείχνει: Δ’ Ήχος');
});
