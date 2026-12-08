import { type Page, expect, test } from '@playwright/test';

// «Γυμναστής Μελωδίας», writing the melody (ClickUp 1amndjntq9c), against the native `MelodyTrainerScreen`.
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page): Promise<void> {
  await page.addInitScript((prefix) => {
    localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
  }, PREFIX);
}

function stored(
  page: Page,
): Promise<{ notes: { phthong: string; octave: number; length: number; signs?: string[] }[] }> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `${PREFIX}trainer_last_melody`);
}

test('opens from its tile; a melody written there is kept, and comes back after a reload', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-melody_trainer').click();
  await expect(page.getByTestId('lesson-title')).toHaveText('Γυμναστής Μελωδίας');
  await expect(page.getByTestId('trainer-empty')).toBeVisible();

  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-octave-up').click();
  await page.getByTestId('trainer-add-PA').click();
  await page.getByTestId('trainer-longer-0').click();
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 2,5 χρόνοι');
  await page.getByTestId('trainer-gorgo-1').click();
  await expect(page.getByTestId('trainer-gorgo-1')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trainer-beats-0')).toHaveText('1');
  await expect(page.getByTestId('trainer-beats-1')).toHaveText('0,5');

  expect((await stored(page)).notes).toEqual([
    { phthong: 'NI', octave: 0, length: 1.5 },
    { phthong: 'PA', octave: 1, length: 1, signs: ['gorgo'] },
  ]);

  await page.reload();
  await expect(page.getByTestId('trainer-note-1')).toContainText('Πα΄');
  await expect(page.getByTestId('trainer-gorgo-1')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 1,5 χρόνοι');
  // The octave is not kept: it starts at 0 each time, as natively.
  await expect(page.getByTestId('trainer-octave')).toHaveText('Οκτάβα: 0');

  await page.getByTestId('trainer-remove-0').click();
  await page.getByTestId('trainer-remove-0').click();
  await expect(page.getByTestId('trainer-empty')).toBeVisible();
  expect((await stored(page)).notes).toEqual([]);
});

test('an icon button is drawn at its native size, and takes a press on all of its 48 px square', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  const size = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const box = element.getBoundingClientRect();
        return `${box.width}x${box.height}`;
      });
  // The reach takes no room: the frame of − and +, and the octave bar, are as tall as natively.
  await expect.poll(() => size('[data-testid="trainer-note-0"] .stepper')).toMatch(/x44$/);
  expect(await size('.octave')).toMatch(/x52$/);
  // The ripple stays the size the button is drawn.
  expect(await size('[data-testid="trainer-octave-down"] ion-ripple-effect')).toBe('44x44');
  expect(await size('[data-testid="trainer-remove-0"] ion-ripple-effect')).toBe('40x40');

  for (const id of ['trainer-octave-down', 'trainer-shorter-0', 'trainer-remove-0']) {
    const button = page.getByTestId(id);
    await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const missed = await button.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return [-23, 23]
        .flatMap((dx) => [-23, 23].map((dy) => [dx, dy]))
        .filter(([dx, dy]) => !element.contains(document.elementFromPoint(x + dx, y + dy)))
        .map(([dx, dy]) => `${dx},${dy}`);
    });
    expect({ id, missed }).toEqual({ id, missed: [] });
  }
});

test('a control that is off draws no ripple when pressed, as natively', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-octave-up').click();
  await expect(page.getByTestId('trainer-octave-up')).toBeDisabled();

  async function ripplesWhilePressed(id: string): Promise<number> {
    const ripples = () =>
      page.evaluate(
        (id) =>
          document
            .querySelector(`[data-testid="${id}"] ion-ripple-effect`)!
            .shadowRoot!.querySelectorAll('.ripple-effect').length,
        id,
      );
    // The ripple of an earlier press is gone first.
    await expect.poll(ripples).toBe(0);
    const box = (await page.getByTestId(id).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(300);
    const count = await ripples();
    await page.mouse.up();
    return count;
  }

  expect(await ripplesWhilePressed('trainer-octave-up')).toBe(0);
  // The same press on one that is on draws it.
  expect(await ripplesWhilePressed('trainer-octave-down')).toBe(1);
});
