import { expect, test } from '@playwright/test';

const ONBOARDING_DONE = 'CapacitorStorage.app_language_onboarding_completed';

// The browser has no decoder, so the page is put in the state itself: what is checked is how the bar is drawn.
test('the analysis bar has the round cap, the gap and the stop dot of Material 3 (1amndjnx54v)', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
  await page.goto('/recordings/analysis?uri=a');
  const analysis = page.locator('app-recording-analysis');
  await expect(analysis.getByTestId('analysis-retry')).toBeVisible();
  const analysing = (progress: number) =>
    analysis.evaluate((element, value) => {
      type Page = { state: { update(change: (state: object) => object): void } };
      const { ng } = window as unknown as { ng: { getComponent(e: Element): Page; applyChanges(p: Page): void } };
      const component = ng.getComponent(element);
      component.state.update((state) => ({ ...state, status: 'ANALYZING', progress: value }));
      ng.applyChanges(component);
    }, progress);
  const bar = analysis.getByRole('progressbar', { name: 'Ανάλυση φθόγγων' });
  const drawn = () =>
    bar.evaluate((element) => {
      const track = getComputedStyle(element, '::before');
      const dot = getComputedStyle(element, '::after');
      const fill = element.querySelector('.lbm-progress__fill')!.getBoundingClientRect();
      return {
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        fill: fill.width,
        track: parseFloat(track.left),
        dot: [dot.width, dot.height, dot.right],
      };
    });

  await analysing(0);
  expect(await drawn()).toMatchObject({ height: 4, fill: 0, track: 0, dot: ['4px', '4px', '0px'] });

  // The first percent: the track starts at twice the progress, less its own round cap, so there is no gap yet.
  await analysing(0.01);
  const first = await drawn();
  expect(first.fill).toBeCloseTo(first.width * 0.01 + 2, 1);
  expect(first.track).toBeCloseTo(first.width * 0.02 - 2, 1);

  await analysing(0.45);
  await expect(bar).toHaveAttribute('aria-valuenow', '45');
  const { width, fill, track } = await drawn();
  // The 2 px round cap past the 45 %, and the rest of the track 4 px after it.
  expect(fill).toBeCloseTo(width * 0.45 + 2, 1);
  expect(track).toBeCloseTo(width * 0.45 + 6, 1);

  await analysing(1);
  const done = await drawn();
  expect(done.fill).toBeCloseTo(done.width, 1);
});
