import type { NavController } from '@ionic/angular';
import { type Page, expect, test } from '@playwright/test';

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

/** The app's own navigation, for pages that the browser cannot open by their buttons: it has no recordings folder. */
async function openPage(page: Page, url: string): Promise<void> {
  await page.evaluate((url) => {
    const { ng } = window as unknown as { ng: { getComponent(element: Element): { nav: NavController } } };
    void ng.getComponent(document.querySelector('app-root')!).nav.navigateForward(url);
  }, url);
}

for (const [name, tag] of [
  ['manage', 'app-recordings-manager'],
  ['analysis?uri=a', 'app-recording-analysis'],
])
  test(`two quick presses on back leave ${tag} only`, async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
    await page.goto('/');
    await page.getByTestId('home-tile-recordings').click();
    await expect(page.locator('app-recordings').getByTestId('lesson-title')).toBeVisible();
    await openPage(page, `/recordings/${name}`);
    await expect(page.locator(tag).getByTestId('lesson-title')).toBeVisible();
    await page
      .locator(tag)
      .getByTestId('lesson-back')
      .evaluate(async (back: HTMLElement) => {
        back.click();
        await new Promise((resolve) => setTimeout(resolve, 60));
        back.click();
      });
    await expect(page.locator(tag)).toHaveCount(0);
    await expect(page.locator('app-recordings').getByTestId('lesson-title')).toBeVisible();
    await expect(page).toHaveURL(/\/recordings$/);
  });

// A shortcut or a reminder opens a page over one that is about to leave: the late exit leaves that page alone, and back
// works on the page below once it is shown again (ClickUp 1amndjnxbqn, 1amndjnxrqv).
for (const [path, tag, below] of [
  ['/recordings/manage', 'app-recordings-manager', /\/recordings$/],
  ['/recordings', 'app-recordings', /:\d+\/$/],
] as const)
  test(`a late back of ${tag} leaves alone the page opened over it`, async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
    await page.goto('/');
    await page.getByTestId('home-tile-recordings').click();
    await expect(page.locator('app-recordings').getByTestId('lesson-title')).toBeVisible();
    if (path !== '/recordings') await openPage(page, path);
    const back = page.locator(tag).getByTestId('lesson-back');
    await expect(back).toBeVisible();
    // Pressed as soon as the other page is there, still on its way in, and once more when it covers this one.
    const pressed = back.evaluate(async (button: HTMLElement) => {
      while (document.querySelector('app-time') === null) await new Promise((resolve) => setTimeout(resolve));
      button.click();
    });
    await openPage(page, '/lessons/time');
    await pressed;
    await expect(back).toBeHidden();
    await back.evaluate((button: HTMLElement) => button.click());
    const over = page.locator('app-time').getByTestId('lesson-back');
    await expect(over).toBeVisible();
    await expect(page).toHaveURL(/\/lessons\/time$/);
    await over.click();
    await expect(back).toBeVisible();
    await back.click();
    await expect(page).toHaveURL(below);
  });

// A finger that taps «Διαγραφή» twice: the question comes up under it, and the second tap is no answer. A calm one is
// (ClickUp 1amndjny2zw). The browser has no recording to delete, so a button asks the page's own question.
test('a second quick tap does not answer the question that the first one opened', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
  await page.goto('/');
  await page.getByTestId('home-tile-recordings').click();
  await expect(page.locator('app-recordings').getByTestId('lesson-title')).toBeVisible();
  await page.evaluate(() => {
    const { ng } = window as unknown as {
      ng: { getComponent(element: Element): { dialogs: { ask(...texts: string[]): Promise<boolean> } } };
    };
    const recordings = document.querySelector('app-recordings')!;
    const { dialogs } = ng.getComponent(recordings);
    const button = document.createElement('button');
    button.dataset['testid'] = 'asks';
    button.style.cssText = 'position: fixed; z-index: 1; width: 96px; height: 48px';
    button.onclick = async () => {
      if (await dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή')) button.textContent = 'deleted';
    };
    recordings.append(button);
  });
  const asks = page.getByTestId('asks');
  const question = page.locator('ion-alert:not(.overlay-hidden)');
  const yes = question.getByRole('button', { name: 'Διαγραφή' });
  // Where the answer comes up, found by asking once.
  await asks.click();
  // Once it has stopped moving.
  await yes.click({ trial: true });
  const at = (await yes.boundingBox())!;
  await question.getByRole('button', { name: 'Ακύρωση' }).click();
  await expect(question).toHaveCount(0);
  await asks.evaluate((button: HTMLElement, at) => {
    button.style.left = `${at.x}px`;
    button.style.top = `${at.y}px`;
  }, at);
  for (const gap of [0, 100, 300]) {
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await page.waitForTimeout(gap);
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    // Past the animation that would close it, and well past the time in which no tap counts, on a busy machine too.
    await page.waitForTimeout(1500);
    await expect(asks).toHaveText('');
    await expect(question).toHaveCount(1);
    await yes.tap();
    await expect(asks).toHaveText('deleted');
    await expect(question).toHaveCount(0);
    await asks.evaluate((button: HTMLElement) => (button.textContent = ''));
  }
});
