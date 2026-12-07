import { type Locator, type Page, expect, test } from '@playwright/test';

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

/** The colour an `ion-content` is actually painted with, once it has drawn. */
function painted(content: Locator): Promise<string> {
  return content.evaluate((element) => {
    const ground = element.shadowRoot?.querySelector('#background-content');
    return ground ? getComputedStyle(ground).backgroundColor : 'not drawn';
  });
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
    await expect.poll(() => painted(page.locator('ion-content').first())).toBe(rgbOf(palette.pageBg));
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

test('a dark theme starts on its own ground, its first dialog focused without a ring', async ({ page }) => {
  await page.addInitScript((prefix) => localStorage.setItem(`${prefix}app_theme_mode`, 'dark'), PREFIX);
  await page.goto('/');
  const selection = page.locator('ion-alert.lbm-language-selection');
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

type Framework = typeof LIGHT_FRAMEWORK | typeof NIGHT_FRAMEWORK;

/** [alert] in the native framework's frame, 27 px from the screen's sides with 2 px corners, and its colours. */
async function expectFramework(alert: Locator, framework: Framework): Promise<void> {
  const wrapper = alert.locator('.alert-wrapper');
  await expect(wrapper).toHaveCSS('background-color', rgbOf(framework.ground));
  await expect(wrapper).toHaveCSS('border-radius', '2px');
  await expect
    .poll(() =>
      wrapper.evaluate((element) => (element as HTMLElement).offsetWidth - Math.min(window.innerWidth - 54, 560)),
    )
    .toBe(0);
  await expect(alert.locator('.alert-title')).toHaveCSS('color', rgbOf(framework.text));
  await expect(alert.locator('.alert-message')).toHaveCSS('color', rgbOf(framework.text));
  await expect(alert.locator('.alert-button')).toHaveCount(2);
  for (const button of await alert.locator('.alert-button').all()) {
    await expect(button).toHaveCSS('color', rgbOf(framework.accent));
  }
}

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

/** Presents an alert named [name], of [cssClass], with an empty text box when [input], and returns it. */
async function presentAlert(page: Page, name: string, cssClass: string, input: boolean): Promise<Locator> {
  await page.evaluate(
    async ([testId, css, withInput]) => {
      type Alert = HTMLElement & { present(): Promise<void> };
      const alert: Alert = Object.assign(document.createElement('ion-alert') as Alert, {
        header: 'Νέος φάκελος',
        message: 'Όνομα:',
        cssClass: css,
        inputs: withInput ? [{ type: 'text', value: '', placeholder: 'Όνομα φακέλου' }] : [],
        buttons: [{ text: 'Ακύρωση', role: 'cancel' }, { text: 'Δημιουργία' }],
      });
      alert.dataset['testid'] = testId;
      document.body.append(alert);
      await alert.present();
    },
    [name, cssClass, input] as const,
  );
  return page.getByTestId(name);
}

for (const [mode, palette, framework, xml] of [
  ['light', palettes.light, LIGHT_FRAMEWORK, palettes.light],
  ['dark', palettes.dark, NIGHT_FRAMEWORK, palettes.dark],
  // Natively the XML colours have no high-contrast set: those screens keep the dark palette.
  ['high_contrast', palettes.highContrast, NIGHT_FRAMEWORK, palettes.dark],
] as const) {
  test(`in the ${mode} theme both language dialogs are the framework's`, async ({ page }) => {
    await page.addInitScript(
      ([prefix, saved]) => localStorage.setItem(`${prefix}app_theme_mode`, saved),
      [PREFIX, mode],
    );
    await page.goto('/');
    const selection = page.locator('ion-alert.lbm-language-selection');
    await expectFramework(selection, framework);
    await selection.getByRole('button', { name: 'English' }).click();
    await expectFramework(page.locator('ion-alert.lbm-language-confirmation'), framework);
  });

  test(`in the ${mode} theme the recordings' dialogs are the framework's, the others the palette's`, async ({
    page,
  }) => {
    await openHome(page, mode);
    // The recordings' framework dialog, without and with its text box (`FRAMEWORK_DIALOG`, `FRAMEWORK_TEXT_DIALOG`).
    for (const [cssClass, input] of [
      ['lbm-framework-dialog', false],
      ['lbm-framework-dialog lbm-framework-dialog--text', true],
    ] as const) {
      const alert = await presentAlert(page, input ? 'framework-text' : 'framework', cssClass, input);
      await expectFramework(alert, framework);
      if (input) {
        const field = alert.locator('.alert-input');
        await expect(field).toHaveCSS('border-bottom-color', rgbOf(framework.hint));
        expect(await field.evaluate((element) => getComputedStyle(element, '::placeholder').color)).toBe(
          rgbOf(framework.hint),
        );
        await field.fill('Ηχογραφήσεις');
        await expect(field).toHaveCSS('color', rgbOf(framework.text));
        await expect(field).toBeFocused();
        await expect(field).toHaveCSS('border-bottom-color', rgbOf(framework.accent));
      }
      await alert.evaluate(async (element) => {
        await (element as HTMLElement & { dismiss(): Promise<boolean> }).dismiss();
        element.remove();
      });
    }
    // A plain alert (a Compose dialog natively) keeps the palette.
    const plain = await presentAlert(page, 'plain', '', false);
    await expect(plain.locator('.alert-wrapper')).toHaveCSS('background-color', rgbOf(palette.surface));
    await expect(plain.locator('.alert-title')).toHaveCSS('color', rgbOf(palette.textPrimary));
    await expect(plain.locator('.alert-button').first()).toHaveCSS('color', rgbOf(palette.brown));
  });

  test(`in the ${mode} theme the pages menu and the theory page are on the native XML colours`, async ({ page }) => {
    await openHome(page, mode);
    const menuOn = async () => {
      const menu = page.locator('ion-modal.lbm-pages-menu').last();
      // The framework dialog's frame at the corners, white or the night's #424242.
      await expect(menu.locator('.modal-wrapper')).toHaveCSS('background-color', rgbOf(framework.ground));
      await expect(menu.locator('.pages-menu__title')).toHaveCSS('color', rgbOf(xml.textPrimary));
      await expect.poll(() => painted(menu.locator('ion-content'))).toBe(rgbOf(xml.surface));
    };
    await page.getByTestId('home-search').click();
    await menuOn();
    await page.getByTestId('pages-menu-row-trochos').click();

    // The page on top: during a transition the one under it is still there.
    const shown = page.locator('app-theory-topic').last();
    const pageOn = async (title: string) => {
      await expect(shown.getByTestId('theory-topic-title')).toHaveText(title);
      await expect(shown.getByTestId('theory-topic-title')).toHaveCSS('color', rgbOf(xml.textPrimary));
      await expect.poll(() => painted(shown.locator('ion-content'))).toBe(rgbOf(xml.pageBg));
    };
    await pageOn('Τροχός');
    // A link one level deeper and back: both pages, the one shown again too.
    await shown.getByTestId('theory-topic-body').locator('[data-topic=pentachord_trochos]').click();
    await pageOn('Το πεντάχορδον σύστημα ή τροχός');
    await shown.getByTestId('theory-topic-back').click();
    await pageOn('Τροχός');
    // The menu opened from the theory page.
    await shown.getByTestId('theory-topic-menu').click();
    await menuOn();
    // Its own page's row closes it and stays.
    await page.getByTestId('pages-menu-row-trochos').click();
    await expect(page.locator('ion-modal')).toHaveCount(0);
    // The rest of the app stays on the theme's own palette: the window's ground (under the navigation bar) and the home.
    await expect(page.locator('html')).toHaveCSS('background-color', rgbOf(palette.pageBg));
    await shown.getByTestId('theory-topic-back').click();
    const home = page.locator('app-home');
    await expect(home.getByTestId('home-search')).toBeVisible();
    await expect.poll(() => painted(home.locator('ion-content'))).toBe(rgbOf(palette.pageBg));
    await expect(home.locator('.home-hero__title')).toHaveCSS('color', rgbOf(palette.textPrimary));
  });
}
