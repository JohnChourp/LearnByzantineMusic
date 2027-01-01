import { type Locator, type Page, expect, test } from '@playwright/test';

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

/**
 * The page with a recording of its own on it: [sung] as degrees above Πα in Α΄ ήχος, a second each, found by the app's
 * own code; then the melody [expected] tapped on its buttons. The browser has no decoder, so the pitches are put in.
 */
async function analysed(page: Page, sung: number[], expected: string[]): Promise<Locator> {
  await page.addInitScript((key) => localStorage.setItem(key, 'true'), ONBOARDING_DONE);
  await page.goto('/recordings/analysis?uri=a');
  const analysis = page.locator('app-recording-analysis');
  await expect(analysis.getByTestId('analysis-retry')).toBeVisible();
  await analysis.evaluate((element, degrees) => {
    type Analysis = {
      state: { update(change: (state: object) => object): void };
      positions(): number[];
      recompute(): void;
    };
    const { ng } = window as unknown as { ng: { getComponent(e: Element): Analysis; applyChanges(c: Analysis): void } };
    const component = ng.getComponent(element);
    const positions = component.positions();
    const hopMs = 20;
    const frames = degrees.flatMap((degree, note) =>
      Array.from({ length: 50 }, (_, i) => ({
        timeMs: (note * 50 + i) * hopMs,
        // The last tenth of each second is silent.
        frequencyHz: i < 45 ? 220 * 2 ** ((positions[1 + degree] - positions[1]) / 72) : 0,
      })),
    );
    component.state.update((state) => ({ ...state, track: { frames, hopMs, durationMs: frames.length * hopMs } }));
    component.recompute();
    ng.applyChanges(component);
  }, sung);
  for (const phthong of expected) {
    await analysis.getByTestId('analysis-phthong').getByText(phthong, { exact: true }).click();
  }
  return analysis;
}

/** Where the dark line around a note is on the diagram, in seconds of the recording; null while there is none. */
function outlined(analysis: Locator): Promise<{ from: number; to: number } | null> {
  return analysis.locator('.diagram').evaluate((diagram) => {
    const scroller = diagram.querySelector<HTMLElement>('.diagram__scroll')!;
    const canvas = scroller.querySelector('canvas')!;
    const probe = document.createElement('i');
    probe.style.color = 'var(--lbm-text-primary)';
    diagram.append(probe);
    const [red, green, blue] = getComputedStyle(probe).color.match(/\d+/g)!.map(Number);
    probe.remove();
    const { data, width } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const columns: number[] = [];
    for (let i = 0; i < data.length; i += 4) {
      const far = Math.abs(data[i] - red) + Math.abs(data[i + 1] - green) + Math.abs(data[i + 2] - blue);
      if (data[i + 3] === 255 && far < 6) columns.push((i / 4) % width);
    }
    if (columns.length === 0) return null;
    const ends = columns.reduce(([low, high], x) => [Math.min(low, x), Math.max(high, x)], [width, 0]);
    const [from, to] = ends.map((x) => (scroller.scrollLeft + x / devicePixelRatio) / 56);
    return { from, to };
  });
}

test('a step of the comparison shows its note on the diagram, and the way back (1amndjnrnee)', async ({ page }) => {
  // Twice up to the Κε and back, against a melody without the second Κε and with a Νη that was not sung.
  const wave = [0, 1, 2, 3, 4, 3, 2, 1];
  const melody = [...wave, 0, 1, 2, 3, 3, 2, 1, 0].map((degree) => ['Πα', 'Βου', 'Γα', 'Δι', 'Κε'][degree]);
  const analysis = await analysed(page, [...wave, ...wave, 0], [...melody, 'Νη']);
  const steps = analysis.getByTestId('analysis-steps');
  const diagram = analysis.getByTestId('analysis-diagram');
  const back = analysis.getByTestId('analysis-back-to-steps');
  const first = steps.getByRole('button', { name: '✓ Πα · 0:00' });
  const extra = steps.getByRole('button', { name: '+ Κε · 0:12' });
  // What was not sung has no place on the diagram: it stays plain text.
  await expect(steps.getByText('– Νη')).toBeVisible();
  await expect(steps.getByRole('button')).toHaveCount(17);
  await expect(back).toHaveCount(0);
  expect(await outlined(analysis)).toBeNull();

  // Its note lies past the plot's edge, and the whole diagram above the screen.
  await extra.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect(diagram.locator('canvas').last()).not.toBeInViewport();
  await extra.click();
  // All but the part of a pixel that a page scrolled to a card may leave out.
  await expect(diagram).toBeInViewport({ ratio: 0.99 });
  await expect(extra).toHaveAttribute('aria-pressed', 'true');
  await expect(analysis.getByRole('img', { name: 'Με περίγραμμα: + Κε · 0:12' })).toBeFocused();
  const around = (await outlined(analysis))!;
  expect(around.from).toBeGreaterThan(11.8);
  expect(around.from).toBeLessThan(12);
  expect(around.to).toBeGreaterThan(12.85);
  expect(around.to).toBeLessThan(13.05);

  await back.click();
  await expect(extra).toBeInViewport({ ratio: 0.99 });
  await expect(extra).toBeFocused();

  // Another step takes the line, also the one at the very start, whose line has no room on its left.
  await first.click();
  await expect(diagram).toBeInViewport({ ratio: 0.99 });
  await expect(extra).toHaveAttribute('aria-pressed', 'false');
  const start = (await outlined(analysis))!;
  expect(start.from).toBeLessThan(0.05);
  expect(start.to).toBeGreaterThan(0.85);
  expect(start.to).toBeLessThan(1.05);

  // Another melody is another comparison: nothing is chosen in it.
  await analysis.getByTestId('analysis-backspace').click();
  await expect(back).toHaveCount(0);
  await expect(steps.locator('[aria-pressed="true"]')).toHaveCount(0);
  expect(await outlined(analysis)).toBeNull();
});

test('the steps of the comparison are 48 px to touch, row under row (1amndjnrnee)', async ({ page }) => {
  const analysis = await analysed(page, [0, 1, 2, 3, 4, 3, 2, 1, 0], ['Πα', 'Βου']);
  const boxes = await analysis
    .getByTestId('analysis-steps')
    .getByRole('button')
    .evaluateAll((all) => all.map((button) => button.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes).toHaveLength(9);
  expect(Math.min(...boxes.map((box) => box.width))).toBeGreaterThanOrEqual(48);
  expect(boxes.map((box) => Math.round(box.height))).toEqual(boxes.map(() => 48));
  // No space is lost between two rows, and none of it belongs to both.
  const rows = [...new Set(boxes.map((box) => Math.round(box.top)))];
  expect(rows.length).toBeGreaterThan(1);
  rows.slice(1).forEach((top, i) => expect(top - rows[i]).toBe(48));
});
