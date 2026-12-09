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
  expect(cards).toHaveLength(2);
  for (const card of cards) {
    expect(card.left).toBeCloseTo(16, 1);
    expect(card.right).toBeCloseTo(width - 16, 1);
  }
  expect(cards[1].top - cards[0].bottom).toBeCloseTo(12, 1);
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
