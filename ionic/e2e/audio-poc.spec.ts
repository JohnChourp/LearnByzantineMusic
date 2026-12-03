import { expect, test } from '@playwright/test';

// The audio PoC of subtask 02 (ClickUp 1amndjntq96) in desktop Chromium: the worklets load, a touch
// sounds and is timed, the metronome runs on the audio clock, and the results export as JSON. The real
// numbers come from the phones; this only proves the page works end to end.
test('the audio PoC opens from home, plays, times and exports', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('open-audio-poc').click();
  await expect(page.getByTestId('poc-platform')).toBeVisible();

  const ni = page.getByTestId('phthong-0');
  await ni.dispatchEvent('pointerdown');
  await expect(page.getByTestId('last-latency')).toContainText('ms');
  await ni.dispatchEvent('pointerup');

  await page.getByTestId('ison-toggle').click();
  await expect(page.getByTestId('ison-toggle')).toContainText('Σταμάτα');
  await page.getByTestId('ison-toggle').click();

  await page.getByTestId('metronome-start').click();
  await expect(page.getByTestId('metronome-beat')).toContainText(/Χρόνος [1-4]/, { timeout: 5_000 });

  await page.getByTestId('export').click();
  const json = JSON.parse((await page.getByTestId('exported').textContent()) ?? '[]') as { label: string }[];
  expect(json.map((row) => row.label)).toEqual(expect.arrayContaining(['sample rate', 'touch → sound (estimated)']));
});
