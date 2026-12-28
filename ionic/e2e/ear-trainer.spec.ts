import { type Page, expect, test } from '@playwright/test';

// «Μάντεψε τον ήχο» (ClickUp 1amndjntq9c), against the native `EarTrainerScreen`.
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page, given: Record<string, string> = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, stored]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(stored)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, given] as const,
  );
}

function stored(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);
}

/** The ήχος asked now, read from the page itself (a development build). */
function asked(page: Page): Promise<string> {
  return page.evaluate(() => {
    const ng = (window as unknown as { ng: { getComponent(e: Element): { asked(): { key: string } } } }).ng;
    return ng.getComponent(document.querySelector('app-ear-trainer')!).asked().key;
  });
}

test('opens from its tile; the phrase is heard before an answer, which is counted and kept', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-ear_trainer').click();
  await expect(page.getByTestId('lesson-title')).toHaveText('Μάντεψε τον ήχο');
  await expect(page.getByTestId('ear-level-kyrioi')).toHaveAttribute('aria-pressed', 'true');
  // All eight ήχοι are «κύριοι» for the 1881 Committee (§ 40, p. 44; 1amndjnwycf).
  await expect(page.getByTestId('ear-level-kyrioi')).toHaveText('Οι 4 πρώτοι, με ίσο');

  const answers = page.locator('button[data-testid^="ear-answer-"]');
  await expect(answers).toHaveText(['Α’ Ήχος', 'Β’ Ήχος', 'Γ’ Ήχος', 'Δ’ Ήχος']);
  for (const button of await answers.all()) await expect(button).toBeDisabled();
  await expect(page.getByTestId('ear-listen-first')).toBeVisible();

  // The phrase sounds over its ison and ends by itself: 0.7 s of ison, ten notes of 0.45 s and the last of 0.9 s.
  await page.getByTestId('ear-play').click();
  await expect(page.getByTestId('ear-play')).toHaveText('Σταμάτα');
  await expect(page.getByTestId('ear-listen-first')).toHaveCount(0);
  await expect(page.getByTestId('ear-play')).toHaveText('Άκου', { timeout: 10_000 });

  const key = await asked(page);
  await page.getByTestId(`ear-answer-${key}`).click();
  await expect(page.getByTestId('ear-answer-card')).toContainText('Σωστά:');
  await expect(page.getByTestId(`ear-answer-${key}`)).toHaveClass(/outlined--right/);
  await expect(page.getByTestId(`ear-answer-${key}`)).not.toHaveClass(/outlined--wrong/);
  expect(await stored(page, 'ear_trainer_scores')).toBe(
    `{"schemaVersion":1,"modes":[{"mode":"${key}","answered":1,"correct":1}]}`,
  );

  // «Επόμενη ερώτηση» asks another ήχος and plays it at once.
  await page.getByTestId('ear-next').click();
  await expect(page.getByTestId('ear-answer-card')).toHaveCount(0);
  await expect(page.getByTestId('ear-play')).toHaveText('Σταμάτα');
  expect(await asked(page)).not.toBe(key);

  await page.reload();
  await expect(page.getByTestId('ear-scores')).toContainText('1 σωστά από 1');
});

test('a wrong answer explains both ήχοι; another level is kept and asks from all eight', async ({ page }) => {
  await seed(page);
  await page.goto('/ear-trainer');
  await page.getByTestId('ear-play').click();
  const key = await asked(page);
  const wrong = key === 'first' ? 'second' : 'first';
  await page.getByTestId(`ear-answer-${wrong}`).click();
  await expect(page.getByTestId('ear-answer-card')).toContainText('Ήταν ');
  await expect(page.getByTestId(`ear-answer-${wrong}`)).toHaveClass(/outlined--wrong/);
  await expect(page.getByTestId(`ear-facts-${key}`)).toContainText('Από τη βάση, σε μόρια: −');
  await expect(page.getByTestId(`ear-facts-${wrong}`)).toContainText('Δεσπόζοντες:');

  await page.getByTestId('ear-level-all_without_ison').click();
  expect(await stored(page, 'ear_trainer_level')).toBe('all_without_ison');
  await expect(page.getByTestId('ear-play')).toHaveText('Άκου');
  await expect(page.getByTestId('ear-answer-card')).toHaveCount(0);
  await expect(page.locator('button[data-testid^="ear-answer-"]')).toHaveCount(8);

  await page.reload();
  await expect(page.getByTestId('ear-level-all_without_ison')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('χωρίς ίσο: τρεις φθόγγους πάνω')).toBeVisible();
});

/** The χρόα asked now, read from the page itself (a development build). */
function chroaAsked(page: Page): Promise<string> {
  return page.evaluate(() => {
    const ng = (window as unknown as { ng: { getComponent(e: Element): { chroaAsked(): string } } }).ng;
    return ng.getComponent(document.querySelector('app-ear-trainer')!).chroaAsked();
  });
}

test('«Ποια χρόα ακούς;»: heard before an answer, explained, counted and kept on the phone (1amndjnu39p)', async ({
  page,
}) => {
  await seed(page, { ear_trainer_scores: '{"schemaVersion":1,"modes":[{"mode":"first","answered":1,"correct":1}]}' });
  await page.goto('/');
  await expect(page.getByTestId('home-tile-ear_trainer')).toContainText('Βρες τον ήχο ή τη χρόα με το αυτί');
  await page.getByTestId('home-tile-ear_trainer').click();
  await expect(page.getByText('Άκου και βρες τον ήχο ή τη χρόα.')).toBeVisible();
  await expect(page.getByTestId('ear-exercise-mode')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('ear-exercise-chroa').click();
  await expect(page.getByTestId('ear-exercise-chroa')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('ear-level-kyrioi')).toHaveCount(0);
  const answers = page.locator('button[data-testid^="ear-chroa-answer-"]');
  await expect(answers).toHaveText(['Καμία', 'Ζυγός', 'Κλιτόν', 'Σπάθη']);
  for (const button of await answers.all()) await expect(button).toBeDisabled();
  await expect(page.getByTestId('ear-chroa-listen-first')).toBeVisible();

  // 0.7 s of ison, eight notes of 0.45 s and the last of 0.9 s, then it ends by itself.
  await page.getByTestId('ear-chroa-play').click();
  await expect(page.getByTestId('ear-chroa-play')).toHaveText('Σταμάτα');
  await expect(page.getByTestId('ear-chroa-play')).toHaveText('Άκου', { timeout: 10_000 });

  const key = await chroaAsked(page);
  const wrong = key === 'KLITON' ? 'ZYGOS' : 'KLITON';
  await page.getByTestId(`ear-chroa-answer-${wrong}`).click();
  await expect(page.getByTestId('ear-chroa-answer-card')).toContainText('Ήταν ');
  await expect(page.getByTestId(`ear-chroa-answer-${wrong}`)).toHaveClass(/outlined--wrong/);
  await expect(page.getByTestId(`ear-chroa-answer-${key}`)).toHaveClass(/outlined--right/);
  await expect(page.getByTestId(`ear-chroa-facts-${wrong}`)).toContainText('Μετακινεί, σε μόρια:');
  expect(await stored(page, 'ear_trainer_chroa_scores')).toBe(
    `{"schemaVersion":1,"chroai":[{"chroa":"${key}","answered":1,"correct":0}]}`,
  );
  // The ήχος scores are left as they were.
  expect(await stored(page, 'ear_trainer_scores')).toBe(
    '{"schemaVersion":1,"modes":[{"mode":"first","answered":1,"correct":1}]}',
  );

  await page.getByTestId('ear-chroa-next').click();
  await expect(page.getByTestId('ear-chroa-answer-card')).toHaveCount(0);
  await expect(page.getByTestId('ear-chroa-play')).toHaveText('Σταμάτα');
  expect(await chroaAsked(page)).not.toBe(key);

  // The page opens on the ήχος again; the χρόα score is still there.
  await page.reload();
  await expect(page.getByTestId('ear-exercise-mode')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('ear-exercise-chroa').click();
  await expect(page.getByTestId('ear-chroa-scores')).toContainText('0 σωστά από 1');
});
