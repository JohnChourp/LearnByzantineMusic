import { expect, test } from '@playwright/test';

test('the skeleton home opens', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('skeleton-note')).toBeVisible();
  await expect(page.locator('ion-title')).toHaveText('LearnByzantineMusic');
});
