import { devices, expect, test, type Page } from '@playwright/test';

// The font the app draws in (07 re-check): on Android the system's sans-serif, as the native app; on an iPhone, which
// has no Roboto, the Roboto the app ships.
const PREFIX = 'CapacitorStorage.';

async function openHome(page: Page): Promise<void> {
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
}

/** The shipped Roboto files the page has fetched. */
function shippedRoboto(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => /roboto-[a-z]+-\d+-normal/.test(name)),
  );
}

test('Android draws in its own sans-serif from the first text, and never fetches the shipped Roboto', async ({
  page,
}) => {
  await openHome(page);
  await expect(page.locator('html')).toHaveClass(/\blbm-android\b/);
  await expect(page.locator('body')).toHaveCSS('font-family', '"Noto Sans Byzantine Music", sans-serif');
  await expect(page.locator('.home-button').first()).toHaveCSS(
    'font-family',
    '"Noto Sans Byzantine Music", sans-serif',
  );
  expect(await shippedRoboto(page)).toEqual([]);
});

test.describe('on an iPhone', () => {
  test.use({ userAgent: devices['iPhone 15'].userAgent });

  test('the app draws in the Roboto it ships', async ({ page }) => {
    await openHome(page);
    await expect(page.locator('html')).not.toHaveClass(/\blbm-android\b/);
    await expect(page.locator('body')).toHaveCSS('font-family', /^Roboto, "Roboto Bundled",/);
    await expect.poll(() => shippedRoboto(page)).not.toEqual([]);
  });
});

// At the large letter steps Android grows a line height in sp by the same factor as its text, also under the
// non-linear curve, so the lines keep their spacing (ClickUp 1amndjntq9h: on the phone at 1.2× native has 29.2 dp
// lines for 15/24 sp, Ionic had 25.6).
test('at the largest letter step a text line keeps the same ratio to its letters as at 1×, as Android', async ({
  page,
}) => {
  await page.addInitScript((prefix) => localStorage.setItem(`${prefix}app_font_step`, '100'), PREFIX);
  await openHome(page);
  const text = page.locator('.lbm-body-medium').first();
  await expect(text).toBeVisible();
  const [fontSize, lineHeight] = await text.evaluate((element) => {
    const style = getComputedStyle(element);
    return [parseFloat(style.fontSize), parseFloat(style.lineHeight)];
  });
  // `bodyMedium` is 15/20 sp; at 1.2× the curve gives 18 px letters, and the line follows them.
  expect(fontSize).toBeCloseTo(18, 1);
  expect(lineHeight / fontSize).toBeCloseTo(20 / 15, 2);
});
