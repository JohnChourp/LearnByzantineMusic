import { type Page, expect, test } from '@playwright/test';

// «Ιστορικό εξάσκησης» (ClickUp 1amndjntq9c), against the native `PracticeHistoryScreen`.
const PREFIX = 'CapacitorStorage.';

/** The page on Wednesday 9 December 2026, with three days practised in its week. */
async function open(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(2026, 11, 9, 12, 0));
  const log = {
    schemaVersion: 1,
    days: [
      { date: '2026-12-03', sessions: 1, minutes: 5 },
      { date: '2026-12-08', sessions: 2, minutes: 12 },
      { date: '2026-12-09', sessions: 1, minutes: 4 },
    ],
  };
  await page.addInitScript(
    ([prefix, value]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      localStorage.setItem(`${prefix}practice_log`, value);
    },
    [PREFIX, JSON.stringify(log)] as const,
  );
  await page.goto('/practice-history');
  await expect(page.getByTestId('history-week-total')).toBeVisible();
}

/** What a palette colour resolves to inside the page. */
function colour(page: Page, variable: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('div');
    probe.style.color = `var(${name})`;
    document.querySelector('app-practice-history')!.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, variable);
}

test('shows the streak and the last seven days as the native chart draws them', async ({ page }) => {
  await open(page);

  await expect(page.getByTestId('lesson-title')).toHaveText('Ιστορικό εξάσκησης');
  await expect(page.getByTestId('history-streak-days')).toHaveText('Συνέχεια ημερών: 2');
  await expect(page.getByTestId('history-today')).toHaveText('Σήμερα: ολοκληρώθηκε');
  await expect(page.getByTestId('history-best')).toHaveText('Καλύτερη συνέχεια: 2');
  await expect(page.getByTestId('history-week-total')).toHaveText('Ημέρες: 3 · Λεπτά: 21');

  const bars = page.getByTestId('history-bar');
  await expect(bars).toHaveCount(7);
  await expect(bars.locator('.bar__label')).toHaveText(['Πέμ', 'Παρ', 'Σάβ', 'Κυρ', 'Δευ', 'Τρί', 'Τετ']);

  const fills = bars.locator('.bar__fill');
  // The tallest 96 px, the others in proportion, an empty day 3 px.
  await expect(fills.nth(0)).toHaveCSS('height', '40px');
  await expect(fills.nth(1)).toHaveCSS('height', '3px');
  await expect(fills.nth(5)).toHaveCSS('height', '96px');
  await expect(fills.nth(6)).toHaveCSS('height', '32px');
  // A day with sessions in the brown, one without in the outline colour; rounded at the top only.
  await expect(fills.nth(0)).toHaveCSS('background-color', await colour(page, '--lbm-brown'));
  await expect(fills.nth(5)).toHaveCSS('background-color', await colour(page, '--lbm-brown'));
  await expect(fills.nth(1)).toHaveCSS('background-color', await colour(page, '--lbm-outline'));
  await expect(fills.nth(0)).toHaveCSS('border-radius', '4px 4px 0px 0px');

  const boxes = await bars.evaluateAll((all) =>
    all.map((bar) => {
      const box = bar.getBoundingClientRect();
      const fill = bar.querySelector('.bar__fill')!.getBoundingClientRect();
      const label = bar.querySelector('.bar__label')!.getBoundingClientRect();
      return {
        left: box.left,
        width: box.width,
        fillWidth: fill.width,
        fillBottom: fill.bottom,
        labelTop: label.top,
        labelCentre: label.left + label.width / 2,
      };
    }),
  );
  // Seven equal columns 8 px apart, standing on one line; each bar fills its column, its label centred 4 px under it.
  const widths = boxes.map((box) => box.width);
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.05);
  expect(widths[0]).toBeGreaterThan(30);
  expect(boxes[1].left - (boxes[0].left + boxes[0].width)).toBeCloseTo(8, 1);
  expect(new Set(boxes.map((box) => box.fillBottom)).size).toBe(1);
  for (const box of boxes) {
    expect(box.fillWidth).toBeCloseTo(box.width, 1);
    expect(box.labelTop - box.fillBottom).toBeCloseTo(4, 1);
    expect(box.labelCentre).toBeCloseTo(box.left + box.width / 2, 0);
  }
});

test('lays the cards and their texts out as native', async ({ page }) => {
  await open(page);
  const width = page.viewportSize()!.width;

  // 16 px at the sides, the cards 12 px apart, and 36 px under the last: its 12 px gap and the 24 dp `Spacer`.
  const cards = await page
    .locator('.lesson-card')
    .evaluateAll((all) => all.map((card) => card.getBoundingClientRect().toJSON() as DOMRect));
  expect(cards).toHaveLength(3);
  for (const card of cards) {
    expect(card.left).toBeCloseTo(16, 1);
    expect(card.right).toBeCloseTo(width - 16, 1);
  }
  expect(cards[1].top - cards[0].bottom).toBeCloseTo(12, 1);
  expect(cards[2].top - cards[1].bottom).toBeCloseTo(12, 1);
  await expect(page.locator('.history-column')).toHaveCSS('padding-bottom', '36px');

  const primary = await colour(page, '--lbm-text-primary');
  const secondary = await colour(page, '--lbm-text-secondary');
  // The streak: `titleLarge` in bold, trimmed. Today: `bodyLarge`, untrimmed. The best: `bodyMedium`, trimmed, secondary.
  const streak = page.getByTestId('history-streak-days');
  await expect(streak).toHaveCSS('font-size', '20px');
  await expect(streak).toHaveCSS('font-weight', '700');
  await expect(streak).toHaveCSS('color', primary);
  const today = page.getByTestId('history-today');
  await expect(today).toHaveCSS('font-size', '16px');
  await expect(today).toHaveCSS('line-height', '24px');
  await expect(today).toHaveCSS('margin-top', '0px');
  await expect(today).toHaveCSS('color', primary);
  const best = page.getByTestId('history-best');
  await expect(best).toHaveCSS('font-size', '15px');
  await expect(best).toHaveCSS('color', secondary);
  const total = page.getByTestId('history-week-total');
  await expect(total).toHaveCSS('font-size', '15px');
  await expect(total).toHaveCSS('color', secondary);
  await expect(page.getByTestId('history-bar').first().locator('.bar__label')).toHaveCSS('color', secondary);
  for (const trimmed of [streak, best, total]) {
    const margin = await trimmed.evaluate((element) => parseFloat(getComputedStyle(element).marginTop));
    expect(margin).toBeLessThan(-1);
  }
  // The streak's lines 6 dp apart, the chart 10 dp above its total.
  await expect(page.locator('.lines')).toHaveCSS('row-gap', '6px');
  await expect(page.locator('.week')).toHaveCSS('row-gap', '10px');
});

test('reads each bar as its day and minutes, as the native contentDescription', async ({ page }) => {
  await open(page);

  // The drawn labels and bars are hidden from a screen reader; each day is read out in full.
  await expect(page.getByTestId('history-week')).toMatchAriaSnapshot(`
    - heading "Οι τελευταίες 7 ημέρες" [level=2]
    - text: "Πέμπτη — λεπτά: 5 Παρασκευή — λεπτά: 0 Σάββατο — λεπτά: 0 Κυριακή — λεπτά: 0 Δευτέρα — λεπτά: 0 Τρίτη — λεπτά: 12 Τετάρτη — λεπτά: 4"
    - paragraph: "Ημέρες: 3 · Λεπτά: 21"
  `);
});

test('lays the reminder card out as native: the switch row, the time beside «Αλλαγή ώρας», and the note', async ({
  page,
}) => {
  await open(page);
  const primary = await colour(page, '--lbm-text-primary');
  const secondary = await colour(page, '--lbm-text-secondary');
  const brown = await colour(page, '--lbm-brown');
  await expect(page.getByTestId('history-reminder').locator('.lesson-card__title')).toHaveText('Υπενθύμιση');

  // The native toggleable Row: as tall as its 32 dp switch or its label, the label right up to the switch, the switch
  // centred at the row's end.
  const toggle = page.getByTestId('history-reminder-switch');
  const row = await page.locator('.reminder').evaluate((element) => {
    const box = (el: Element | null | undefined) => el!.getBoundingClientRect().toJSON() as DOMRect;
    const switchEl = element.querySelector('ion-toggle')!;
    return {
      card: box(element),
      switchRow: box(switchEl),
      label: box(switchEl.shadowRoot!.querySelector('.label-text-wrapper')),
      labelText: box(switchEl.querySelector('.reminder__label')),
      track: box(switchEl.shadowRoot!.querySelector('.toggle-icon')),
      timeRow: box(element.querySelector('.reminder__time')),
      time: box(element.querySelector('[data-testid="history-reminder-time"]')),
      change: box(element.querySelector('[data-testid="history-reminder-change"]')),
      pill: box(element.querySelector('[data-testid="history-reminder-change"] .text-button__pill')),
      note: box(element.querySelector('[data-testid="history-reminder-note"]')),
    };
  });
  expect(row.switchRow.height).toBe(Math.max(32, row.labelText.height));
  expect(row.track.top + row.track.height / 2).toBeCloseTo(row.switchRow.top + row.switchRow.height / 2, 1);
  expect(row.switchRow.left).toBeCloseTo(row.card.left, 1);
  expect(row.track.right).toBeCloseTo(row.card.right, 1);
  expect(row.label.right).toBeCloseTo(row.track.left, 1);
  await expect(toggle.locator('.reminder__label')).toHaveCSS('color', primary);
  await expect(toggle.locator('.reminder__label')).toHaveCSS('font-size', '16px');

  // 8 dp apart; the time in `bodyLarge`, centred beside a 48 px `TextButton` at the row's end.
  expect(row.timeRow.top - row.switchRow.bottom).toBeCloseTo(8, 1);
  expect(row.change.height).toBe(48);
  expect(row.change.right).toBeCloseTo(row.card.right, 1);
  expect(row.time.top + row.time.height / 2).toBeCloseTo(row.change.top + 24, 1);
  expect(row.pill.height).toBe(40);
  await expect(page.getByTestId('history-reminder-time')).toHaveCSS('color', primary);
  const pill = page.getByTestId('history-reminder-change').locator('.text-button__pill');
  await expect(pill).toHaveCSS('color', brown);
  await expect(pill).toHaveCSS('padding-left', '12px');
  await expect(pill).toHaveCSS('padding-right', '12px');
  await expect(page.getByTestId('history-reminder-change')).toHaveCSS('font-size', '14px');

  // The note: `bodyMedium`, secondary and trimmed, 8 dp under the time's row.
  const note = page.getByTestId('history-reminder-note');
  await expect(note).toHaveCSS('color', secondary);
  await expect(note).toHaveCSS('font-size', '15px');
  const trim = await note.evaluate((element) => parseFloat(getComputedStyle(element).marginTop));
  expect(trim).toBeLessThan(0);
  expect(row.note.top - trim - row.timeRow.bottom).toBeCloseTo(8, 1);

  // The time input is the picker's only: never seen, never in the way.
  await expect(page.getByTestId('history-reminder-input')).toHaveCSS('opacity', '0');
  await expect(page.getByTestId('history-reminder-input')).toHaveCSS('pointer-events', 'none');
});

test('switching on and picking a time are stored, written as the language does, and kept', async ({ page }) => {
  await open(page);
  const stored = (key: string) => page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);

  await expect(page.getByTestId('history-reminder-time')).toHaveText('Ώρα: 7:00 μ.μ.');
  await page.getByTestId('history-reminder-switch').click();
  await expect.poll(() => stored('practice_reminder_enabled')).toBe('true');
  // In a browser there is nothing to refuse.
  await expect(page.getByTestId('history-reminder-blocked')).toHaveCount(0);

  await page.getByTestId('history-reminder-input').evaluate((input: HTMLInputElement) => {
    input.value = '06:30';
    input.dispatchEvent(new Event('change'));
  });
  await expect(page.getByTestId('history-reminder-time')).toHaveText('Ώρα: 6:30 π.μ.');
  expect(await stored('practice_reminder_minute_of_day')).toBe('390');

  await page.reload();
  await expect(page.getByTestId('history-reminder-time')).toHaveText('Ώρα: 6:30 π.μ.');
  await expect(page.getByTestId('history-reminder-switch')).toHaveJSProperty('checked', true);
  await expect(page.getByTestId('history-reminder-input')).toHaveValue('06:30');
});

test('left open past midnight, the week moves to the new day', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 9, 23, 30) });
  await page.addInitScript(
    ([prefix, value]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      localStorage.setItem(`${prefix}practice_log`, value);
    },
    [PREFIX, JSON.stringify({ schemaVersion: 1, days: [{ date: '2026-12-09', sessions: 1, minutes: 5 }] })] as const,
  );
  await page.goto('/practice-history');
  await expect(page.getByTestId('history-today')).toHaveText('Σήμερα: ολοκληρώθηκε');
  await expect(page.getByTestId('history-bar').last()).toContainText('Τετ');

  await page.clock.runFor('00:31:00');
  await expect(page.getByTestId('history-today')).toHaveText('Σήμερα: όχι ακόμη');
  await expect(page.getByTestId('history-bar').last()).toContainText('Πέμ');
});
