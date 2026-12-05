import { type Page, expect, test } from '@playwright/test';

// The lessons of subtask 07's PR 2 (ClickUp 1amndjntq9b), against the native `PhthongsNamesScreen`,
// `TestimoniesScreen` and `QualityScreen`.
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page): Promise<void> {
  await page.addInitScript((prefix) => {
    localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
  }, PREFIX);
}

test('«Ονόματα Φθόγγων» opens from its tile, counts as done, and its octave and staircase answer a tap', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-phthongs_names').click();
  const lesson = page.locator('app-phthongs-names');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Ονόματα Φθόγγων');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}learning_completed_step_ids`)).toContain(
    'phthongs_names',
  );

  // Α → Πα … Η → Νη.
  await expect(lesson.locator('.origin__chip')).toHaveCount(7);
  await expect(lesson.locator('.origin__chip').first()).toContainText('Α');
  await expect(lesson.locator('.origin__chip').first()).toContainText('Πα');

  // Eight steps of the octave, Νη first and again last; one chosen at a time.
  const octave = lesson.getByTestId('phthongs-octave').locator('button');
  await expect(octave).toHaveCount(8);
  await expect(octave.first()).toHaveAttribute('aria-pressed', 'true');
  await octave.nth(3).click();
  await expect(octave.nth(3)).toHaveAttribute('aria-pressed', 'true');
  await expect(octave.first()).toHaveAttribute('aria-pressed', 'false');

  // A tread jumps to its phthong; playing climbs from there, and pausing stops it.
  const tread = (position: number) => lesson.locator(`.staircase__tread[data-position="${position}"]`);
  await expect(lesson.locator('.staircase__tread')).toHaveCount(8);
  await tread(6).click();
  await expect(tread(6)).toHaveAttribute('aria-pressed', 'true');
  await lesson.getByTestId('staircase-play').click();
  await expect(tread(7)).toHaveAttribute('aria-pressed', 'true');
  await expect(lesson.getByTestId('staircase-direction')).toHaveText('Κατεβαίνοντας');
  await lesson.getByTestId('staircase-play').click();
  await expect(lesson.getByTestId('staircase-play')).toHaveAttribute('aria-label', 'Αναπαραγωγή');

  await lesson.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('«Μαρτυρίες»: a column opens the modes of its sign, and closes again', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/testimonies');
  const lesson = page.locator('app-testimonies');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Μαρτυρίες');
  await expect(lesson.getByTestId('testimonies-row').locator('button')).toHaveCount(8);

  // Πα: Α΄ and Β΄.
  await lesson.getByTestId('testimony-1').click();
  await expect(lesson.getByTestId('testimony-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(lesson.getByTestId('testimony-mode')).toHaveText([/Α’ Ήχος/, /Β’ Ήχος/]);

  // The opening Νη names no mode: its card says what the sign is.
  await lesson.getByTestId('testimony-0').click();
  await expect(lesson.getByTestId('testimony-mode')).toHaveCount(0);
  await expect(lesson.getByTestId('testimony-detail')).toContainText('Μαρτυρία του φθόγγου Νη.');

  await lesson.getByTestId('testimony-0').click();
  await expect(lesson.locator('.detail')).not.toHaveClass(/detail--open/);
  await expect(lesson.locator('.detail')).toHaveAttribute('aria-hidden', 'true');

  // Opened first, back goes to the home.
  await lesson.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('«Ποιότητος» has the eight signs, their highlighted glyphs, and a replay where there is something to replay', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/lessons/quality');
  const lesson = page.locator('app-quality');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Ποιότητος');
  await expect(lesson.getByTestId('quality-taxonomy').locator('li')).toHaveCount(8);
  await expect(lesson.locator('[data-testid^="quality-sign-"]')).toHaveCount(8);

  // The υφέν: its glyph named for a screen reader and tinted, an «=» and a replay.
  const yfen = lesson.getByTestId('quality-sign-YFEN');
  await expect(yfen.locator('h2')).toHaveText('Υφέν');
  await expect(yfen.getByRole('img', { name: 'Σημάδι ποιότητος: Υφέν' })).toBeVisible();
  await expect(yfen.locator('.neume-stack__glyph--highlight').first()).toBeVisible();
  await expect(yfen.getByTestId('quality-equals')).toHaveCount(2);
  // The reveal runs again on a fresh diagram: the marked «=» is replaced, by the card's replay and by a tap on the row.
  const equals = yfen.getByTestId('quality-equals').first();
  const mark = () => equals.evaluate((el) => el.setAttribute('data-old', ''));
  await mark();
  await yfen.getByTestId('quality-replay').click();
  await expect(equals).not.toHaveAttribute('data-old');
  await mark();
  await yfen.locator('.example[role="button"]').first().press('Space');
  await expect(equals).not.toHaveAttribute('data-old');

  // The ψηφιστόν reads as it is written: nothing to replay.
  await expect(lesson.getByTestId('quality-sign-PSIFISTON').getByTestId('quality-replay')).toHaveCount(0);
  await expect(lesson.getByTestId('quality-sign-VAREIA').getByTestId('quality-tone')).toHaveText(['Σωστά', 'Πρόσεξε']);
  await expect(lesson.getByTestId('quality-nasal-hint')).toHaveCount(1);
  await expect(lesson.getByTestId('quality-sign-ENDOFONON').getByTestId('quality-nasal-hint')).toBeVisible();
});

test('the lesson controls are a finger wide', async ({ page }) => {
  await seed(page);
  for (const [path, selector] of [
    ['/lessons/phthongs-names', 'app-phthongs-names button'],
    ['/lessons/testimonies', 'app-testimonies .column, app-testimonies [data-testid="lesson-back"]'],
    ['/lessons/quality', 'app-quality button'],
  ] as const) {
    await page.goto(path);
    for (const control of await page.locator(selector).all()) {
      const box = await control.boundingBox();
      expect(box && Math.min(box.width, box.height), `${path}: ${await control.innerText()}`).toBeGreaterThanOrEqual(
        48,
      );
    }
  }
});
