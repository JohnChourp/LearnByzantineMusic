import { type Page, expect, test } from '@playwright/test';

// «Πεντάλεπτο της ημέρας» (ClickUp 1amndjntq9c), against the native `DailyPracticeActivity` and `DailyPracticeScreen`.
const PREFIX = 'CapacitorStorage.';

/** The home on Wednesday 9 December 2026, with [saved] in the preferences, written once. */
async function openHome(page: Page, saved: Record<string, string> = {}): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12, 0));
  await page.addInitScript(
    ([prefix, values]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', 'yes');
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(values)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, saved] as const,
  );
  await page.goto('/');
  await expect(page.getByTestId('home-practice-start')).toBeVisible();
}

/**
 * The session, opened from the home's «Ξεκίνα», once the page has slid in: the home is hidden under it then, kept for
 * the way back, as a forward navigation leaves it.
 */
async function open(page: Page, saved: Record<string, string> = {}): Promise<void> {
  await openHome(page, saved);
  await page.getByTestId('home-practice-start').click();
  await expect(page.getByTestId('daily-counter')).toBeVisible();
  await expect(page.locator('app-home')).toHaveClass(/ion-page-hidden/);
}

/** What a palette colour resolves to inside the page. */
function colour(page: Page, variable: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.color = `var(${name})`;
    document.querySelector('app-daily-practice')!.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, variable);
}

function stored(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);
}

test('the home’s «Ξεκίνα» opens the session on its first step', async ({ page }) => {
  await open(page);

  await expect(page).toHaveURL(/\/daily-practice$/);
  await expect(page.getByTestId('lesson-title')).toHaveText('Πεντάλεπτο της ημέρας');
  await expect(page.getByTestId('daily-counter')).toHaveText('Βήμα 1 από 4 · 1′');
  await expect(page.getByTestId('daily-step')).toContainText('Απήχημα και ίσον');
  await expect(page.getByTestId('daily-open-step')).toHaveText('Άνοιξε στους 8 Ήχους');
  await expect(page.getByTestId('daily-hint')).toHaveText('Η ημέρα μετρά όταν φτάσεις στο τελευταίο βήμα.');
  await expect(page.locator('ion-toast')).toHaveCount(0);
});

test('lays the step out as native: the counter, the bar, the card and its buttons', async ({ page }) => {
  await open(page);
  const width = page.viewportSize()!.width;
  const brown = await colour(page, '--lbm-brown');
  const secondary = await colour(page, '--lbm-text-secondary');

  // 16 px at the sides, its parts 12 px apart, and 36 px under the last: its 12 px gap and the 24 dp `Spacer`.
  await expect(page.locator('.daily-column')).toHaveCSS('row-gap', '12px');
  await expect(page.locator('.daily-column')).toHaveCSS('padding-bottom', '36px');
  const card = await page.getByTestId('daily-step').evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(card.left).toBeCloseTo(16, 1);
  expect(card.right).toBeCloseTo(width - 16, 1);

  // The counter: `labelLarge`, trimmed, in the secondary text.
  const counter = page.getByTestId('daily-counter');
  await expect(counter).toHaveCSS('font-size', '14px');
  await expect(counter).toHaveCSS('font-weight', '500');
  await expect(counter).toHaveCSS('color', secondary);
  // `labelLarge`'s trim, above and below: (18 − 14 × 1.1719) / 2 px.
  expect(await counter.evaluate((element) => parseFloat(getComputedStyle(element).marginTop))).toBeCloseTo(-0.797, 2);
  expect(await counter.evaluate((element) => parseFloat(getComputedStyle(element).marginBottom))).toBeCloseTo(
    -0.797,
    2,
  );

  // The bar: 6 px across the column, the first quarter in the brown and its 3 px round cap, the rest of the track 4 px
  // after that.
  const bar = page.getByTestId('daily-progress');
  await expect(bar).toHaveCSS('height', '6px');
  const fill = await bar.locator('.progress__fill').evaluate((element) => element.getBoundingClientRect().toJSON());
  const box = await bar.evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(box.width).toBeCloseTo(width - 32, 1);
  expect(fill.width).toBeCloseTo(box.width / 4 + 3, 1);
  await expect(bar.locator('.progress__fill')).toHaveCSS('background-color', brown);
  const track = await bar.evaluate((element) => parseFloat(getComputedStyle(element, '::before').left));
  expect(track).toBeCloseTo(box.width / 4 + 7, 1);
  expect(await bar.evaluate((element) => getComputedStyle(element, '::before').backgroundColor)).toBe(
    await colour(page, '--lbm-outline'),
  );
  // The stop dot: 4 px, brown, 1 px in from the track's end.
  const dot = await bar.evaluate((element) => {
    const style = getComputedStyle(element, '::after');
    return [style.top, style.right, style.width, style.height, style.backgroundColor];
  });
  expect(dot).toEqual(['1px', '1px', '4px', '4px', brown]);

  // The card's text `bodyLarge` in the primary text; its button 48 px to touch, a 40 px brown pill with white text in
  // its middle, as wide as its text.
  await expect(page.getByTestId('daily-step-body')).toHaveCSS('font-size', '16px');
  await expect(page.getByTestId('daily-step-body')).toHaveCSS('color', await colour(page, '--lbm-text-primary'));
  const action = page.getByTestId('daily-open-step');
  await expect(action).toHaveCSS('height', '48px');
  await expect(action).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(action).toHaveCSS('font-size', '14px');
  await expect(action).toHaveCSS('letter-spacing', '0.5px');
  // Its lines 10 px apart.
  await expect(page.getByTestId('daily-step').locator('.card-lines')).toHaveCSS('row-gap', '10px');
  const pill = action.locator('.button__pill');
  await expect(pill).toHaveCSS('height', '40px');
  await expect(pill).toHaveCSS('padding', '8px 24px');
  await expect(pill).toHaveCSS('background-color', brown);
  await expect(pill).toHaveCSS('color', 'rgb(255, 255, 255)');
  // Read together, so nothing moves in between.
  const [actionBox, pillBox] = await action.evaluate((element) =>
    [element, element.querySelector('.button__pill')!].map((part) => part.getBoundingClientRect().toJSON() as DOMRect),
  );
  expect(pillBox.top - actionBox.top).toBeCloseTo(4, 1);
  expect(actionBox.width).toBeLessThan(card.width - 64);
  expect(actionBox.width).toBeGreaterThan(120);

  // «Τέλος» and «Επόμενο» share the row half and half, 8 px apart: outlined, then filled.
  const end = await page.getByTestId('daily-end').evaluate((element) => element.getBoundingClientRect().toJSON());
  const next = await page.getByTestId('daily-next').evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(end.width).toBeCloseTo(next.width, 1);
  expect(next.left - end.right).toBeCloseTo(8, 1);
  expect(end.left).toBeCloseTo(16, 1);
  expect(next.right).toBeCloseTo(width - 16, 1);
  const endPill = page.getByTestId('daily-end').locator('.button__pill');
  await expect(endPill).toHaveCSS('color', secondary);
  await expect(endPill).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(endPill).toHaveCSS(
    'box-shadow',
    `${await colour(page, '--lbm-m3-outline-variant')} 0px 0px 0px 1px inset`,
  );
  await expect(page.getByTestId('daily-next').locator('.button__pill')).toHaveCSS('background-color', brown);
  // Each pill fills its half of the row, its label centred.
  for (const id of ['daily-end', 'daily-next']) {
    const [button, buttonPill] = await page
      .getByTestId(id)
      .evaluate((element) =>
        [element, element.querySelector('.button__pill')!].map((part) => part.getBoundingClientRect().width),
      );
    expect(buttonPill).toBeCloseTo(button, 1);
    await expect(page.getByTestId(id).locator('.button__pill')).toHaveCSS('justify-content', 'center');
  }

  // The hint `bodyMedium` in the secondary text; «Ιστορικό εξάσκησης» a brown `TextButton` at the column's start.
  await expect(page.getByTestId('daily-hint')).toHaveCSS('font-size', '15px');
  await expect(page.getByTestId('daily-hint')).toHaveCSS('color', secondary);
  const history = page.getByTestId('daily-history');
  await expect(history.locator('.button__pill')).toHaveCSS('color', brown);
  await expect(history.locator('.button__pill')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(history.locator('.button__pill')).toHaveCSS('padding-left', '12px');
  const historyBox = await history.evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(historyBox.left).toBeCloseTo(16, 1);
  // As wide as its label, not the column.
  expect(historyBox.width).toBeLessThan(width / 2);
});

for (const theme of ['dark', 'high_contrast']) {
  test(`on the ${theme} palette the brown buttons carry the page’s ground, as the native \`onPrimary\``, async ({
    page,
  }) => {
    await open(page, { app_theme_mode: theme });
    const ground = await colour(page, '--lbm-page-bg');
    await expect(page.getByTestId('daily-next').locator('.button__pill')).toHaveCSS('color', ground);
    await expect(page.getByTestId('daily-open-step').locator('.button__pill')).toHaveCSS('color', ground);
    expect(ground).not.toBe('rgb(255, 255, 255)');
  });
}

test('in a week with no tone, the note is `bodyMedium` in the secondary text, trimmed', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 3, 27, 12, 0));
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/daily-practice');
  const note = page.getByTestId('daily-no-tone');
  await expect(note).toHaveText(
    'Αυτή την εβδομάδα δεν ψάλλεται ήχος της Οκτωήχου· εξασκούμαστε στον Α’ Ήχο, όπου αρχίζει ο κύκλος.',
  );
  await expect(note).toHaveCSS('font-size', '15px');
  await expect(note).toHaveCSS('color', await colour(page, '--lbm-text-secondary'));
  expect(await note.evaluate((element) => parseFloat(getComputedStyle(element).marginTop))).toBeLessThan(-1);
});

test('goes through the steps, counts the day at the last, and shows the streak', async ({ page }) => {
  await open(page, {
    practice_log: '{"schemaVersion":1,"days":[{"date":"2026-12-08","sessions":1,"minutes":4}]}',
  });

  await page.getByTestId('daily-next').click();
  await expect(page.getByTestId('daily-counter')).toHaveText('Βήμα 2 από 4 · 2′');
  await expect(page.getByTestId('daily-open-step')).toHaveText('Άνοιξε το «Πού είμαι»');
  await page.getByTestId('daily-next').click();
  await expect(page.getByTestId('daily-step')).toContainText('Ρυθμός');
  await page.getByTestId('daily-next').click();
  await expect(page.getByTestId('daily-step-body')).toHaveText('Από το μηδέν: Ονόματα Φθόγγων');
  await expect(page.getByTestId('daily-hint')).toHaveText(
    'Τελευταίο βήμα: με «Επόμενο» ή «Τέλος» η σημερινή εξάσκηση μετρά.',
  );
  await expect(page.getByTestId('daily-progress')).toHaveAttribute('aria-valuenow', '4');
  // The last step fills the bar, its cap held inside it.
  const bar = await page.getByTestId('daily-progress').evaluate((element) => element.getBoundingClientRect().width);
  const fill = await page
    .getByTestId('daily-progress')
    .locator('.progress__fill')
    .evaluate((element) => element.getBoundingClientRect().width);
  expect(fill).toBeCloseTo(bar, 1);
  expect(await stored(page, 'practice_log')).not.toContain('2026-12-09');

  await page.getByTestId('daily-next').click();
  await expect(page.getByTestId('daily-result')).toContainText('Μπράβο — η σημερινή εξάσκηση μετρά.');
  await expect(page.getByTestId('daily-streak')).toHaveText('Συνέχεια ημερών: 2');
  await expect(page.getByTestId('daily-streak')).toHaveCSS('font-size', '20px');
  await expect(page.getByTestId('daily-streak')).toHaveCSS('font-weight', '700');
  // `titleLarge`'s trim, above and below: (26 − 20 × 1.1719) / 2 px; the card's lines 10 px apart.
  for (const side of ['marginTop', 'marginBottom'] as const) {
    const margin = await page
      .getByTestId('daily-streak')
      .evaluate((element, name) => parseFloat(getComputedStyle(element)[name]), side);
    expect(margin).toBeCloseTo(-1.281, 2);
  }
  await expect(page.getByTestId('daily-result').locator('.card-lines')).toHaveCSS('row-gap', '10px');
  // «Κλείσιμο» outlined, as «Τέλος».
  const closePillStyle = page.getByTestId('daily-close').locator('.button__pill');
  await expect(closePillStyle).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(closePillStyle).toHaveCSS('color', await colour(page, '--lbm-text-secondary'));
  await expect(closePillStyle).toHaveCSS(
    'box-shadow',
    `${await colour(page, '--lbm-m3-outline-variant')} 0px 0px 0px 1px inset`,
  );
  await expect(page.getByTestId('daily-counter')).toHaveCount(0);
  expect(await stored(page, 'practice_log')).toContain('{"date":"2026-12-09","sessions":1,"minutes":1}');

  // «Κλείσιμο» and «Ιστορικό εξάσκησης» share the card's row; the history shows the day counted.
  const close = await page.getByTestId('daily-close').evaluate((element) => element.getBoundingClientRect().toJSON());
  const history = await page
    .getByTestId('daily-result-history')
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(close.width).toBeCloseTo(history.width, 1);
  expect(history.left - close.right).toBeCloseTo(8, 1);
  // On a phone «Ιστορικό εξάσκησης» wraps: its pill grows to 8 px above and below the two lines, which keep to the start,
  // and fills its button; «Κλείσιμο» stays 48 px at the row's top, its 40 px pill 4 px down.
  const historyPill = page.getByTestId('daily-result-history').locator('.button__pill');
  await expect(historyPill).toHaveCSS('height', '52px');
  await expect(historyPill).toHaveCSS('text-align', 'start');
  expect(history.height).toBe(52);
  expect(close.height).toBe(48);
  expect(close.top).toBeCloseTo(history.top, 1);
  const closePill = await page
    .getByTestId('daily-close')
    .locator('.button__pill')
    .evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(closePill.top - history.top).toBeCloseTo(4, 1);
  await page.getByTestId('daily-result-history').click();
  await expect(page).toHaveURL(/\/practice-history$/);
  await expect(page.getByTestId('history-today')).toHaveText('Σήμερα: ολοκληρώθηκε');
});

test('«Κλείσιμο» returns to the home, whose card now shows the streak', async ({ page }) => {
  await open(page);
  for (let step = 0; step < 4; step++) await page.getByTestId('daily-next').click();
  await page.getByTestId('daily-close').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('home-practice-status')).toBeVisible();
});

test('«Τέλος» before the last step leaves without counting', async ({ page }) => {
  await open(page);
  await page.getByTestId('daily-next').click();
  await page.getByTestId('daily-end').click();
  await expect(page).toHaveURL(/\/$/);
  expect(await stored(page, 'practice_log')).toBeNull();
  await expect(page.getByTestId('home-practice-status')).toHaveCount(0);
});

test('the first step opens 8 Ήχοι on the week’s mode with the ison on its base', async ({ page }) => {
  await open(page);
  await page.getByTestId('daily-open-step').click();
  await expect(page).toHaveURL(/\/lessons\/eight-modes\?mode=[a-z_]+&ison=base$/);
});

test('the lesson step opens the next lesson and marks it opened', async ({ page }) => {
  await open(page);
  for (let step = 0; step < 3; step++) await page.getByTestId('daily-next').click();
  await page.getByTestId('daily-open-step').click();
  await expect(page).toHaveURL(/\/lessons\/phthongs-names$/);
  expect(await stored(page, 'learning_completed_step_ids')).toBe('["phthongs_names"]');
});
