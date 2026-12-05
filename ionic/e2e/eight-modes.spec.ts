import { type Page, expect, test } from '@playwright/test';

// «8 Ήχοι», first part (ClickUp 1amndjntq9b, PR 5 of subtask 07), against the native `EightModesScreen`.
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page, prefs: Record<string, string> = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, stored]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(stored)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, prefs] as const,
  );
}

function stored(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);
}

test('«8 Ήχοι» opens from its tile; the legend, the picker, the ladder to hold, the timbre, the shift and the details', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-eight_modes').click();
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('lesson-title')).toHaveText('Κλίμακες των 8 Ήχων');

  // The four γένη, the Α΄'s diatonic lit; the three-octave ladder with the base in every octave.
  await expect(modes.getByTestId('modes-genus')).toHaveCount(4);
  await expect(modes.locator('.genus-chip--current')).toHaveText('Διατονικό');
  await expect(modes.getByTestId('modes-picker')).toContainText('Α’ Ήχος');
  await expect(modes.getByTestId('ladder-pill')).toHaveCount(22);
  await expect(modes.locator('.pill--tonic')).toHaveCount(4);
  await expect(modes.getByTestId('modes-readout')).toHaveText('οι αριθμοί δείχνουν τα μόρια κάθε διαστήματος');

  // Held, a φθόγγος sounds and lights; dragged, the next one takes over; let go, it stops.
  const pill = modes.getByTestId('ladder-pill').nth(10);
  await pill.scrollIntoViewIfNeeded();
  const box = await pill.boundingBox();
  if (!box) throw new Error('no pill');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(modes.getByTestId('modes-readout')).toHaveText(`Ακούγεται: ${(await pill.innerText()).trim()}`);
  await expect(pill).toHaveClass(/pill--active/);
  await expect(modes.getByTestId('ladder-active-line')).toBeVisible();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 48);
  await expect(pill).not.toHaveClass(/pill--active/);
  await page.mouse.up();
  await expect(modes.locator('.pill--active')).toHaveCount(0);
  await expect(modes.getByTestId('modes-readout')).toHaveText('οι αριθμοί δείχνουν τα μόρια κάθε διαστήματος');

  // Another mode: its γένος lights, the details follow, and the pick is kept under the native name.
  await modes.getByTestId('modes-picker').click();
  await expect(page.getByTestId('modes-option')).toHaveCount(8);
  await page.getByTestId('modes-option').nth(6).click();
  await expect(modes.getByTestId('modes-picker')).toContainText('Β’ Ήχος');
  await expect(modes.locator('.genus-chip--current')).toHaveText('Μαλακό χρωματικό');
  await expect(modes.getByTestId('modes-details-name')).toHaveText('Β’ Ήχος');
  await expect(modes.getByTestId('modes-details-section')).toHaveCount(8);
  await expect.poll(() => stored(page, 'selected_mode_key')).toBe('second');

  await modes.getByTestId('modes-timbre').nth(1).click();
  await expect(modes.getByTestId('modes-timbre').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => stored(page, 'selected_tone_timbre')).toBe('SOFT');

  // The shift is the mode's own: a tap up the slider is kept for the Β΄, and «Επαναφορά» brings it back.
  await expect(modes.getByTestId('modes-shift-value')).toHaveText('0 μόρια (προεπιλογή)');
  const slider = modes.getByTestId('modes-shift-slider');
  await slider.scrollIntoViewIfNeeded();
  const track = await slider.boundingBox();
  if (!track) throw new Error('no slider');
  await page.mouse.click(track.x + track.width * 0.75, track.y + track.height / 2);
  await expect(modes.getByTestId('modes-shift-value')).toHaveText(/^\+\d+ μόρια$/);
  const moved = (await modes.getByTestId('modes-shift-value').innerText()).replace(/\D/g, '');
  // A screen reader hears the same text on the knob, not the bare number.
  await expect(slider.locator('[role="slider"]')).toHaveAttribute(
    'aria-valuetext',
    await modes.getByTestId('modes-shift-value').innerText(),
  );
  await expect.poll(() => stored(page, 'mode_base_shift_moria_second')).toBe(moved);
  await modes.getByTestId('modes-shift-reset').click();
  await expect(modes.getByTestId('modes-shift-value')).toHaveText('0 μόρια (προεπιλογή)');
  await expect(modes.getByTestId('modes-global-shift')).toHaveCount(0);

  // The ☰ opens the pages menu.
  await modes.getByTestId('lesson-menu').click();
  await expect(page.getByTestId('pages-menu-search')).toBeVisible();
});

test('the tone card opens «8 Ήχοι» on its mode once, and the voice’s shift is named', async ({ page }) => {
  await seed(page, { selected_mode_key: 'varys', global_base_shift_moria: '-4' });
  await page.goto('/lessons/eight-modes?mode=third');
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('modes-picker')).toContainText('Γ’ Ήχος');
  await expect(modes.getByTestId('modes-global-shift')).toContainText('-4 μόρια');
  expect(await stored(page, 'selected_mode_key')).toBe('varys');

  await page.goto('/lessons/eight-modes');
  await expect(modes.getByTestId('modes-picker')).toContainText('Βαρύς');
});

test('the «8 Ήχοι» controls are a finger wide', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/eight-modes');
  await expect(page.getByTestId('ladder-pill')).toHaveCount(22);
  // The pills are drawn 26 px high, as the native ones: the whole column is what a finger presses. A link inside the
  // details' text is a word of it, as the native ClickableSpan.
  for (const control of await page
    .locator('app-eight-modes button:not(.pill):not(.link), app-eight-modes ion-range')
    .all()) {
    const box = await control.boundingBox();
    expect(box && Math.min(box.width, box.height), await control.innerText()).toBeGreaterThanOrEqual(48);
  }
});
