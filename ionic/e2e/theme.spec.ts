import { type Page, expect, test } from '@playwright/test';

import palettes from '../src/app/theme/palettes.json';

// The saved theme painted before the first screen (ClickUp 1amndjntq98), from the native palettes.
const PREFIX = 'CapacitorStorage.';

function rgbOf(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** The colour the home's content area is actually painted with. */
async function contentBackground(page: Page): Promise<string> {
  return page.evaluate(() => {
    const content = document.querySelector('ion-content');
    const painted = content?.shadowRoot?.querySelector('#background-content');
    return painted ? getComputedStyle(painted).backgroundColor : 'no content';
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
    await expect(page.getByTestId('skeleton-note')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(new RegExp(htmlClass));
    expect(await contentBackground(page)).toBe(rgbOf(palette.pageBg));
    await expect(page.getByTestId('skeleton-note')).toHaveCSS('color', rgbOf(palette.textPrimary));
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
