import { type Page, expect, test } from '@playwright/test';

// «8 Ήχοι» (ClickUp 1amndjntq9b, PRs 5 and 6a of subtask 07), against the native `EightModesScreen`.
const PREFIX = 'CapacitorStorage.';

/** A page past its first run, unless a test asks for one: the tour would stand over the controls. */
const SEEN = { voice_range_offered: 'true', eight_modes_tour_shown: 'true' };

async function seed(page: Page, given: Record<string, string> = {}): Promise<void> {
  const prefs = { ...SEEN, ...given };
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

test('the ison, «Ίσον σε…», «Πού είμαι» and the απήχημα', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');

  // Off, the ison says what it is for; on, which φθόγγος it holds, the base of the Α΄.
  const state = modes.getByTestId('modes-ison-state');
  await expect(state).toHaveText('Άναψε το ισοκράτημα για να ψάλλεις πάνω σε σταθερή βάση.');
  await modes.getByTestId('modes-ison-toggle').click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Πα');
  await expect(modes.getByTestId('modes-ison-selector')).toContainText('Πα (βάση)');

  // «Ίσον σε…»: the δεσπόζοντες first, then the others, then the way back to the base.
  await modes.getByTestId('modes-ison-selector').click();
  const options = page.getByTestId('modes-ison-option');
  await expect(options.first()).toHaveText('Δι');
  await options.first().click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Δι');
  // The menu has closed (its animation too) before it is opened again.
  await expect(options.first()).toBeHidden();
  await modes.getByTestId('modes-ison-selector').click();
  await page.getByTestId('modes-ison-reset').click();
  await expect(page.getByTestId('modes-ison-reset')).toBeHidden();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Πα');

  // A new ήχος moves the ison to its own base.
  await modes.getByTestId('modes-picker').click();
  await page.getByTestId('modes-option').nth(6).click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Δι');

  await expect(modes.getByTestId('modes-mirror-message')).toHaveText(
    'Άνοιξε το μικρόφωνο και ψάλε: σου λέει σε ποιον φθόγγο είσαι και πόσα μόρια μακριά.',
  );

  // «Άκου το απήχημα» lights its syllables in turn, and the same button stops it.
  const play = modes.getByTestId('modes-apichima-play');
  await play.scrollIntoViewIfNeeded();
  await play.click();
  await expect(modes.locator('.apichima__syllable--active')).toHaveCount(1);
  await expect(play).toHaveText(/Σταμάτα/);
  await play.click();
  await expect(modes.locator('.apichima__syllable--active')).toHaveCount(0);
  await expect(play).toHaveText(/Άκου το απήχημα/);
});

test('the first visit shows the four-stop tour once', async ({ page }) => {
  await seed(page, { voice_range_offered: 'false', eight_modes_tour_shown: 'false' });
  await page.goto('/lessons/eight-modes');
  const tour = page.getByTestId('modes-tour');
  await expect(tour).toContainText('1 / 4');
  await expect(tour).toContainText('Διάλεξε ήχο');
  await expect(page.locator('[data-tour="mode"]')).toHaveClass(/tour-target/);
  for (const title of ['Πάτα έναν φθόγγο', 'Ισοκράτημα', 'Πού είμαι']) {
    await page.getByTestId('modes-tour-next').click();
    await expect(tour).toContainText(title);
  }
  await expect(page.locator('[data-tour="mirror"]')).toHaveClass(/tour-target/);
  await expect(page.getByTestId('modes-tour-next')).toHaveText('Τέλος');
  await page.getByTestId('modes-tour-next').click();
  await expect(tour).toHaveCount(0);
  await expect.poll(() => stored(page, 'eight_modes_tour_shown')).toBe('true');
  // The voice test's offer waits for subtask 08: its flag is left alone.
  expect(await stored(page, 'voice_range_offered')).toBe('false');
});
