import { type Page, expect, test } from '@playwright/test';

// The iPhone's swipe from the left edge (ClickUp 1amndjnuznb). The page is told that the phone is an iPhone, with the
// browser's own plugins, and the finger is the DevTools protocol's.
async function open(page: Page, path: string, tag: string, platform = 'ios'): Promise<void> {
  await page.addInitScript((name) => {
    localStorage.setItem('CapacitorStorage.app_language_onboarding_completed', 'true');
    if (name !== 'web') Object.assign(window, { CapacitorCustomPlatform: { name, plugins: {} } });
  }, platform);
  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
  await navigate(page, path, tag);
}

/** Forward to [path], and until its page has come in: Ionic takes no finger before that. */
async function navigate(page: Page, path: string, tag: string): Promise<void> {
  await page.evaluate((url) => {
    const { ng } = window as unknown as { ng: { getComponent(element: Element): { nav: NavLike } } };
    void ng.getComponent(document.querySelector('app-root')!).nav.navigateForward(url);
  }, path);
  await expect(page.locator(`${tag}.ion-page:not(.ion-page-invisible)`)).toBeVisible();
  await expect(page.locator(tag)).not.toHaveCSS('pointer-events', 'none');
}

interface NavLike {
  navigateForward(url: string): Promise<boolean>;
}

/** From [from] to [to], and lifted there; [meanwhile] is asked with the finger still down. */
async function swipe(page: Page, from: number, to: number, y = 450, meanwhile?: () => Promise<void>): Promise<void> {
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
  for (let i = 1; i <= 10; i++) {
    const x = from + ((to - from) * i) / 10;
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
    await page.waitForTimeout(16);
  }
  await meanwhile?.();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Where the arrow of the edge is, in CSS pixels, and its ground: out of sight, it ends at 0 or less. */
async function arrow(page: Page): Promise<{ left: number; right: number; middle: number; ground: string }> {
  return page.locator('.edge-back').evaluate((element) => {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    return { left, right, middle: (top + bottom) / 2, ground: getComputedStyle(element).backgroundColor };
  });
}

test('a swipe from the left edge goes back one page', async ({ page }) => {
  await open(page, '/recordings', 'app-recordings');
  await navigate(page, '/lessons/time', 'app-time');
  await swipe(page, 8, 300);
  await expect(page.locator('app-time')).toHaveCount(0);
  await expect(page).toHaveURL(/\/recordings$/);
  // On the first page there is nowhere to go back to.
  await swipe(page, 8, 300);
  await expect(page.locator('app-recordings')).toHaveCount(0);
  await swipe(page, 8, 300);
  await page.waitForTimeout(600);
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('an arrow comes out of the edge with the finger, and changes once lifting it goes back', async ({ page }) => {
  await open(page, '/lessons/time', 'app-time');
  // Inside, where the dialogs are: they come over it.
  await expect(page.locator('ion-app > .edge-back')).toHaveCount(1);
  expect((await arrow(page)).right).toBeLessThanOrEqual(0);
  let first = '';
  await swipe(page, 8, 48, 450, async () => {
    const { left, right, middle, ground } = await arrow(page);
    expect([left < 0, right > 0, Math.round(middle)]).toEqual([true, true, 450]);
    first = ground;
  });
  // Lifted too soon: the page stays and the arrow goes back in.
  await expect.poll(async () => (await arrow(page)).right).toBeLessThanOrEqual(0);
  await expect(page).toHaveURL(/\/lessons\/time$/);
  await swipe(page, 8, 300, 450, async () => {
    const { left, ground } = await arrow(page);
    expect(Math.round(left)).toBe(12);
    expect(ground).not.toBe(first);
  });
  await expect(page).toHaveURL('/');
  await expect.poll(async () => (await arrow(page)).right).toBeLessThanOrEqual(0);
  // The home has nowhere to go back to, and says nothing.
  await expect(page.locator('app-time')).toHaveCount(0);
  await swipe(page, 8, 300, 450, async () => expect((await arrow(page)).right).toBeLessThanOrEqual(0));
});

test('a page loaded again with none below it goes to the home, as its arrow does', async ({ page }) => {
  await open(page, '/lessons/time', 'app-time');
  await page.reload();
  await expect(page.locator('app-time.ion-page:not(.ion-page-invisible)')).toBeVisible();
  await swipe(page, 8, 300);
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
  await expect(page.locator('app-time')).toHaveCount(0);
});

test('a swipe on a page that records asks first, as its arrow does', async ({ page }) => {
  await open(page, '/recordings', 'app-recordings');
  await page.evaluate(() => {
    const { ng } = window as unknown as { ng: { getComponent(element: Element): RecordingsLike } };
    const { state } = ng.getComponent(document.querySelector('app-recordings')!);
    state.set({ ...state(), phase: 'RECORDING', running: true });
  });
  await swipe(page, 8, 300);
  await expect(page.locator('ion-alert .alert-title')).toHaveText('Ηχογράφηση σε εξέλιξη');
  await expect(page).toHaveURL(/\/recordings$/);
});

interface RecordingsLike {
  state: { (): object; set(state: object): void };
}

test('a slider dragged from its start moves, and the page stays', async ({ page }) => {
  await open(page, '/lessons/duotrioquatro', 'app-duotrioquatro');
  const slider = page.locator('app-duotrioquatro ion-range').first();
  await slider.evaluate((range: HTMLIonRangeElement) => (range.value = range.min));
  await slider.scrollIntoViewIfNeeded();
  const box = (await slider.boundingBox())!;
  // The knob at its start reaches into the edge.
  await swipe(page, 28, 250, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/duotrioquatro$/);
  expect(await slider.evaluate((range: HTMLIonRangeElement) => Number(range.value) > range.min)).toBe(true);
});

for (const platform of ['android', 'web'])
  test(`${platform} keeps its own back`, async ({ page }) => {
    await open(page, '/lessons/time', 'app-time', platform);
    await swipe(page, 8, 300);
    await page.waitForTimeout(600);
    await expect(page).toHaveURL(/\/lessons\/time$/);
    await expect(page.locator('.edge-back')).toHaveCount(0);
  });
