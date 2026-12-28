import { type Page, expect, test } from '@playwright/test';

// «Πηγή της θεωρίας» (ClickUp 1amndjnwycv): the line that ends every page of theory, the page it opens, and the card in
// «Ρυθμίσεις».
const PREFIX = 'CapacitorStorage.';

/** Every page of theory: the lessons, «8 Ήχοι» and its theory pages (`THEORY_TOPICS`). */
const THEORY_PAGES = [
  ['/lessons/phthongs-names', 'app-phthongs-names'],
  ['/lessons/testimonies', 'app-testimonies'],
  ['/lessons/quality', 'app-quality'],
  ['/lessons/ascents', 'app-intervals'],
  ['/lessons/descents', 'app-intervals'],
  ['/lessons/climbing-compositions', 'app-climbing'],
  ['/lessons/time', 'app-time'],
  ['/lessons/duotrioquatro', 'app-duotrioquatro'],
  ['/lessons/eight-modes', 'app-eight-modes'],
  ['/theory/octave_diapason', 'app-theory-topic'],
  ['/theory/middle_acute_grave_diapason', 'app-theory-topic'],
  ['/theory/scale', 'app-theory-topic'],
  ['/theory/testimonies', 'app-theory-topic'],
  ['/theory/pentachord_trochos', 'app-theory-topic'],
  ['/theory/chroai', 'app-theory-topic'],
  ['/theory/yfeseis_dieseis', 'app-theory-topic'],
  ['/theory/phthores', 'app-theory-topic'],
] as const;

async function seed(page: Page, saved: Record<string, string> = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, values]) => {
      for (const [key, value] of Object.entries({
        app_language_onboarding_completed: 'true',
        voice_range_offered: 'true',
        eight_modes_tour_shown: 'true',
        ...values,
      })) {
        localStorage.setItem(`${prefix}${key}`, value);
      }
    },
    [PREFIX, saved] as const,
  );
}

test('every page of theory ends with the line of its source, a finger tall, that opens it', async ({ page }) => {
  await seed(page);
  for (const [path, host] of THEORY_PAGES) {
    await page.goto(path);
    const line = page.locator(host).getByTestId('theory-source-line');
    await expect(line, path).toHaveText(/Θεωρία κατά τη Μουσική Επιτροπή του 1881 ·\s+Πηγή/);
    await line.scrollIntoViewIfNeeded();
    // The last thing of the page, and nothing over it.
    expect(
      await line.evaluate((element) => {
        const host = element.closest('app-theory-source-line')!;
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return { last: host.nextElementSibling === null, tall: box.height >= 48, free: element.contains(hit) };
      }),
      path,
    ).toEqual({ last: true, tall: true, free: true });
  }
});

test('the line opens «Πηγή της θεωρίας», and back returns to the page', async ({ page }) => {
  await seed(page);
  for (const [path, host] of [THEORY_PAGES[1], THEORY_PAGES[8], THEORY_PAGES[11]]) {
    await page.goto(path);
    await page.locator(host).getByTestId('theory-source-line').click();
    const source = page.locator('app-theory-source');
    await expect(source.getByTestId('lesson-title')).toHaveText('Πηγή της θεωρίας');
    await expect(source.getByTestId('theory-source-book')).toContainText('Μουσικής Επιτροπής');
    await source.getByTestId('lesson-back').click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(source).toHaveCount(0);
    await expect(page.locator(host).getByTestId('theory-source-line')).toBeVisible();
  }
});

test('the staircase of «Ονόματα Φθόγγων» stops when the line opens its page over it', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/phthongs-names');
  const lesson = page.locator('app-phthongs-names');
  await lesson.getByTestId('staircase-play').click();
  await expect(lesson.getByTestId('staircase-play')).toHaveAttribute('aria-label', 'Παύση');
  await lesson.getByTestId('theory-source-line').click();
  const source = page.locator('app-theory-source');
  await expect(source.getByTestId('lesson-title')).toBeVisible();
  await source.getByTestId('lesson-back').click();
  await expect(source).toHaveCount(0);
  await expect(lesson.getByTestId('staircase-play')).toHaveAttribute('aria-label', 'Αναπαραγωγή');
});

test('«Ρυθμίσεις» opens it too', async ({ page }) => {
  await seed(page);
  await page.goto('/settings');
  await page.getByTestId('settings-theory-source-open').click();
  await expect(page.locator('app-theory-source').getByTestId('lesson-title')).toHaveText('Πηγή της θεωρίας');
  await page.locator('app-theory-source').getByTestId('lesson-back').click();
  await expect(page.locator('app-settings').getByTestId('settings-theory-source')).toBeVisible();
});
