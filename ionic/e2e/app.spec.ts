import { expect, test } from '@playwright/test';

// Capacitor's Preferences keep their values in localStorage on the web, under this prefix.
const ONBOARDING_DONE = 'CapacitorStorage.app_language_onboarding_completed';

test('the home opens', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
  await page.goto('/');
  await expect(page.locator('.home-hero__title')).toHaveText('ΜΑΘΕΤΕ ΒΥΖΑΝΤΙΝΗ ΜΟΥΣΙΚΗ');
  await expect(page.getByTestId('home-search')).toBeVisible();
});

// The native first-launch language choice (ClickUp 1amndjntq98): asked once, confirmed in the chosen language.
test('the first launch asks for a language and confirms it in that language', async ({ page }) => {
  await page.goto('/');
  const selection = page.locator('ion-alert.lbm-language-selection');
  await expect(selection.locator('.alert-title')).toHaveText('Επιλογή γλώσσας');
  await expect(selection.locator('.alert-button')).toHaveText(['English', 'Ελληνικά']);

  // «Όχι» on the first launch goes back to the choice.
  await selection.getByRole('button', { name: 'Ελληνικά' }).click();
  const greek = page.locator('ion-alert.lbm-language-confirmation');
  await expect(greek.locator('.alert-title')).toHaveText('Επιβεβαίωση γλώσσας');
  await greek.getByRole('button', { name: 'Όχι' }).click();
  await expect(page.locator('ion-alert.lbm-language-selection .alert-title')).toHaveText('Επιλογή γλώσσας');

  await page.locator('ion-alert.lbm-language-selection').getByRole('button', { name: 'English' }).click();
  const english = page.locator('ion-alert.lbm-language-confirmation');
  await expect(english.locator('.alert-title')).toHaveText('Confirm language');
  await expect(english.locator('.alert-message')).toHaveText('Do you want English to be used in the app?');
  await expect(english.locator('.alert-button')).toHaveText(['No', 'Yes']);
  await english.getByRole('button', { name: 'Yes' }).click();

  await expect(page.locator('ion-alert')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(
    await page.evaluate(() => [
      localStorage.getItem('CapacitorStorage.app_language_code'),
      localStorage.getItem('CapacitorStorage.app_language_onboarding_completed'),
    ]),
  ).toEqual(['en', 'true']);

  await page.reload();
  await expect(page.locator('.home-hero__title')).toHaveText('LEARN BYZANTINE MUSIC');
  await expect(page.locator('ion-alert')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

// «Ηχογραφήσεις» (ClickUp 1amndjntq9a): opened from the home; the browser has no recorder, and says so.
test('the recordings page opens from the home and does not record in a browser', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
  await page.goto('/');
  await page.getByTestId('home-tile-recordings').click();
  // The native header since the page look (12, PR #279): the lesson hero, not a toolbar title.
  await expect(page.locator('app-recordings').getByTestId('lesson-title')).toHaveText('Ηχογραφήσεις');
  await expect(page.getByTestId('recordings-unavailable')).toBeVisible();
  await expect(page.getByTestId('recordings-start')).toHaveCount(0);
  await page.locator('app-recordings').getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});
