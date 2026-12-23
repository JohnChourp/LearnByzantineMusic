import { type Page, expect, test } from '@playwright/test';

// The Content-Security-Policy of `index.html` (ClickUp 1amndjntq9f, PR 4): the app stays 100% offline, and none of
// its own pages needs anything the policy refuses.

// Every page that opens without a choice made elsewhere first; `theory/:key` with one key.
const PAGES = [
  '/',
  '/theory/first_mode',
  '/lessons/phthongs-names',
  '/lessons/testimonies',
  '/lessons/quality',
  '/lessons/ascents',
  '/lessons/descents',
  '/lessons/climbing-compositions',
  '/lessons/time',
  '/lessons/duotrioquatro',
  '/lessons/eight-modes',
  '/theory-source',
  '/settings',
  '/ear-trainer',
  '/melody-trainer',
  '/daily-practice',
  '/practice-history',
  '/calendar',
  '/anastasimatarion',
  '/notes',
  '/lectern',
  '/showcase',
  '/recordings',
];

/** Collects what the policy refused, from before the page's first script. */
async function watchViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('CapacitorStorage.app_language_onboarding_completed', 'true');
    const refused: string[] = [];
    (window as unknown as { refused: string[] }).refused = refused;
    document.addEventListener('securitypolicyviolation', (event) =>
      refused.push(`${event.effectiveDirective} ${event.blockedURI}`),
    );
  });
}

const refused = (page: Page) => page.evaluate(() => (window as unknown as { refused: string[] }).refused);

test('every page opens with nothing refused by the policy', async ({ page }) => {
  await watchViolations(page);
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator('ion-router-outlet .ion-page').last()).toBeVisible();
    // The page's own work after it shows: icons, pictures, workers, the calendar's data.
    await page.waitForLoadState('networkidle');
    expect(await refused(page), path).toEqual([]);
  }
});

test('the policy is in force: nothing comes from the network, no inline script runs', async ({ page }) => {
  await watchViolations(page);
  await page.goto('/');
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
  const fetched = await page.evaluate(() =>
    fetch('https://example.com/').then(
      () => 'reached',
      () => 'refused',
    ),
  );
  expect(fetched).toBe('refused');
  await page.evaluate(() => {
    const script = document.createElement('script');
    script.textContent = 'window.inlineRan = true';
    document.head.append(script);
  });
  expect(await page.evaluate(() => (window as unknown as { inlineRan?: boolean }).inlineRan)).toBeUndefined();
  expect(await refused(page)).toEqual(['connect-src https://example.com/', 'script-src-elem inline']);
});

// Playwright's browser asks for no icon, so only the element is checked; the request was measured on Android's WebView.
test('the page names an icon of its own, so Android asks for no /favicon.ico (ClickUp 1amndjnw8p5)', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', 'data:,');
});

test('the theme ground and the Android class are still set before the app runs', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('lbm-theme-page-ground', '#121212');
    // Parsed, before the app's module script runs and paints its own theme.
    document.addEventListener('readystatechange', () => {
      if (document.readyState !== 'interactive') return;
      const root = document.documentElement;
      (window as unknown as { early: unknown }).early = [
        root.style.backgroundColor,
        root.classList.contains('lbm-android'),
      ];
    });
  });
  await page.goto('/');
  const android = /android/i.test(await page.evaluate(() => navigator.userAgent));
  expect(await page.evaluate(() => (window as unknown as { early: unknown }).early)).toEqual([
    'rgb(18, 18, 18)',
    android,
  ]);
});
