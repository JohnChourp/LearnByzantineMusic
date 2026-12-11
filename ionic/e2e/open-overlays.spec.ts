import { type Page, expect, test } from '@playwright/test';

import { openFromOutside } from './from-outside';

// Whatever is open closes before a shortcut or the practice reminder opens a page (ClickUp 1amndjntq9e).
const PREFIX = 'CapacitorStorage.';
const OPEN = ':is(ion-alert, ion-modal, ion-popover):not(.overlay-hidden)';

async function seed(page: Page, languageChosen: boolean): Promise<void> {
  const melody = JSON.stringify({ schemaVersion: 1, bpm: 120, notes: [{ phthong: 'PA', octave: 0, length: 1 }] });
  const prefs = {
    app_language_onboarding_completed: String(languageChosen),
    voice_range_offered: 'true',
    eight_modes_tour_shown: 'true',
    trainer_last_melody: melody,
  };
  await page.addInitScript(
    ([prefix, stored]) => {
      for (const [key, value] of Object.entries(stored)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, prefs] as const,
  );
}

for (const [name, path, button] of [
  ['the mode picker of «8 Ήχοι»', '/lessons/eight-modes', 'modes-picker'],
  ['«Ίσον σε…»', '/lessons/eight-modes', 'modes-ison-selector'],
  ['the ☰ pages menu', '/lessons/eight-modes', 'lesson-menu'],
  ['the Melody Trainer’s scale', '/melody-trainer', 'trainer-scale-picker'],
  ['the Melody Trainer’s «Αποθήκευση ως»', '/melody-trainer', 'trainer-save-as'],
  ['the Calendar’s month', '/calendar', 'calendar-month-label'],
]) {
  test(`${name} does not stay over a page opened from outside`, async ({ page }) => {
    await seed(page, true);
    for (const [way, url] of [
      ['shortcut', /\/recordings$/],
      ['reminder', /\/daily-practice$/],
    ] as const) {
      await page.goto(path);
      await page.getByTestId(button).click();
      await expect(page.locator(OPEN)).toHaveCount(1);
      await openFromOutside(page, way);
      await expect(page).toHaveURL(url);
      await expect(page.locator(OPEN)).toHaveCount(0);
      if (way === 'reminder') continue;
      // Back on its page it is closed, and opens again.
      await page.goBack();
      await expect(page.locator(OPEN)).toHaveCount(0);
      await page.getByTestId(button).click();
      await expect(page.locator(OPEN)).toHaveCount(1);
    }
  });
}

test('the first launch’s language choice stays: no one may dismiss it', async ({ page }) => {
  await seed(page, false);
  await page.goto('/');
  const choice = page.locator('ion-alert.lbm-language-selection');
  await expect(choice).toBeVisible();
  await openFromOutside(page, 'shortcut');
  await expect(page).toHaveURL(/\/recordings$/);
  await expect(choice).toBeVisible();
});
