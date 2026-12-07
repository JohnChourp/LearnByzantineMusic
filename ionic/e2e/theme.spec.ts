import { type Page, expect, test } from '@playwright/test';

import palettes from '../src/app/theme/palettes.json';

// The saved theme painted before the first screen (ClickUp 1amndjntq98), from the native palettes.
const PREFIX = 'CapacitorStorage.';

/** The native framework `AlertDialog` of the light `Theme.Material` and of its night, as measured on the phone. */
const LIGHT_FRAMEWORK = { ground: '#FFFFFF', text: '#212121', accent: '#008577', hint: '#666666' } as const;
const NIGHT_FRAMEWORK = { ground: '#424242', text: '#FFFFFF', accent: '#80CBC4', hint: '#C7C7C7' } as const;

function rgbOf(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** The colour a content area ([selector], the home's by default) is actually painted with. */
async function contentBackground(page: Page, selector = 'ion-content'): Promise<string> {
  return page.evaluate((query) => {
    const content = document.querySelector(query);
    const painted = content?.shadowRoot?.querySelector('#background-content');
    return painted ? getComputedStyle(painted).backgroundColor : 'no content';
  }, selector);
}

for (const [mode, palette, htmlClass] of [
  ['light', palettes.light, 'lbm-theme-light'],
  ['dark', palettes.dark, 'lbm-theme-dark'],
  ['high_contrast', palettes.highContrast, 'lbm-theme-high-contrast'],
] as const) {
  test(`the ${mode} theme paints its palette`, async ({ page }) => {
    await page.addInitScript(
      ([prefix, saved]) => {
        localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
        localStorage.setItem(`${prefix}app_theme_mode`, saved);
      },
      [PREFIX, mode],
    );
    await page.goto('/');
    await expect(page.locator('.home-hero__title')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp(htmlClass));
    expect(await contentBackground(page)).toBe(rgbOf(palette.pageBg));
    await expect(page.locator('.home-hero__title')).toHaveCSS('color', rgbOf(palette.textPrimary));
  });
}

test('a device in dark mode does not change a new install, which starts light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/lbm-theme-light/);
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}app_theme_mode`)).toBe('light');
});

test('«Όπως η συσκευή» of an older version becomes, once, what the device shows', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript((prefix) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
    localStorage.setItem(`${prefix}app_theme_mode`, 'system');
  }, PREFIX);
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/lbm-theme-dark/);
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}app_theme_mode`)).toBe('dark');

  // Settled: the device going light no longer changes it.
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/lbm-theme-dark/);
});

test("a dark theme starts on its own ground, under the night framework's language dialog", async ({ page }) => {
  // The first launch's language dialog, in the dark theme: the framework dialog of `Theme.Material`'s night.
  await page.addInitScript((prefix) => localStorage.setItem(`${prefix}app_theme_mode`, 'dark'), PREFIX);
  await page.goto('/');
  const selection = page.locator('ion-alert.lbm-language-selection');
  await expect(selection.locator('.alert-wrapper')).toHaveCSS('background-color', rgbOf(NIGHT_FRAMEWORK.ground));
  await expect(selection.locator('.alert-title')).toHaveCSS('color', rgbOf(NIGHT_FRAMEWORK.text));
  await expect(selection.locator('.alert-message')).toHaveCSS('color', rgbOf(NIGHT_FRAMEWORK.text));
  await expect(selection.locator('.alert-button').first()).toHaveCSS('color', rgbOf(NIGHT_FRAMEWORK.accent));
  // Focused for screen readers, as Ionic does, without the ring the native dialog does not have.
  await expect(selection.locator('.alert-wrapper')).toBeFocused();
  await expect(selection.locator('.alert-wrapper')).toHaveCSS('outline-style', 'none');

  // The ground is kept for the next launch, which paints it before any style loads.
  expect(await page.evaluate(() => localStorage.getItem('lbm-theme-page-ground'))).toBe(palettes.dark.pageBg);
  await page.route('**/*.css', (route) => route.abort());
  await page.route('**/*.js', (route) => route.abort());
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('background-color', rgbOf(palettes.dark.pageBg));
});

/** Opens the home with [mode] saved and the language already chosen. */
async function openHome(page: Page, mode: string): Promise<void> {
  await page.addInitScript(
    ([prefix, saved]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      localStorage.setItem(`${prefix}app_theme_mode`, saved);
    },
    [PREFIX, mode],
  );
  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
}

for (const [mode, palette, framework] of [
  ['light', palettes.light, LIGHT_FRAMEWORK],
  ['dark', palettes.dark, NIGHT_FRAMEWORK],
  ['high_contrast', palettes.highContrast, NIGHT_FRAMEWORK],
] as const) {
  test(`in the ${mode} theme the framework dialogs are the framework's, the others the palette's`, async ({ page }) => {
    await openHome(page, mode);
    // One of the recordings' framework dialogs, with its text box, and a plain one (a Compose dialog natively).
    for (const cssClass of ['lbm-framework-dialog lbm-framework-dialog--text', '']) {
      await page.evaluate(async (css) => {
        type Alert = HTMLElement & { present(): Promise<void> };
        const alert: Alert = Object.assign(document.createElement('ion-alert') as Alert, {
          header: 'Μετονομασία',
          message: 'Νέο όνομα:',
          cssClass: css,
          inputs: css ? [{ type: 'text', value: 'Ηχογράφηση' }] : [],
          buttons: [{ text: 'Ακύρωση', role: 'cancel' }, { text: 'Μετονομασία' }],
        });
        document.body.append(alert);
        await alert.present();
      }, cssClass);
      const alert = page.locator('ion-alert').last();
      const [ground, text, accent] = cssClass
        ? [framework.ground, framework.text, framework.accent]
        : [palette.surface, palette.textPrimary, palette.brown];
      await expect(alert.locator('.alert-wrapper')).toHaveCSS('background-color', rgbOf(ground));
      await expect(alert.locator('.alert-title')).toHaveCSS('color', rgbOf(text));
      await expect(alert.locator('.alert-button').first()).toHaveCSS('color', rgbOf(accent));
      if (cssClass) {
        await expect(alert.locator('.alert-message')).toHaveCSS('color', rgbOf(text));
        const field = alert.locator('.alert-input');
        await expect(field).toHaveCSS('color', rgbOf(text));
        await expect(field).toHaveCSS('border-bottom-color', rgbOf(framework.hint));
        await field.focus();
        await expect(field).toHaveCSS('border-bottom-color', rgbOf(accent));
      }
      await alert.evaluate(async (element) => {
        await (element as HTMLElement & { dismiss(): Promise<boolean> }).dismiss();
        element.remove();
      });
    }
  });
}

test('under high contrast the pages menu and the theory page keep the dark palette, as native', async ({ page }) => {
  await openHome(page, 'high_contrast');
  await page.getByTestId('home-search').click();
  const menu = page.locator('ion-modal.lbm-pages-menu');
  await expect(menu.locator('.modal-wrapper')).toHaveCSS('background-color', rgbOf(NIGHT_FRAMEWORK.ground));
  await expect(menu.locator('.pages-menu__title')).toHaveCSS('color', rgbOf(palettes.dark.textPrimary));
  expect(await contentBackground(page, 'ion-modal.lbm-pages-menu ion-content')).toBe(rgbOf(palettes.dark.surface));

  await page.getByTestId('pages-menu-row-trochos').click();
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Τροχός');
  await expect(shown.getByTestId('theory-topic-title')).toHaveCSS('color', rgbOf(palettes.dark.textPrimary));
  expect(await contentBackground(page, 'app-theory-topic:last-of-type ion-content')).toBe(rgbOf(palettes.dark.pageBg));
  // The rest of the app, and the system bars' ground, stay high contrast, as natively.
  await expect(page.locator('html')).toHaveCSS('background-color', rgbOf(palettes.highContrast.pageBg));
});
