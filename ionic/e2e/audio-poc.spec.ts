import { expect, test } from '@playwright/test';

// The audio PoC of subtask 02 (ClickUp 1amndjntq96) in desktop Chromium: the worklets load, a touch
// sounds and is timed, the metronome runs on the audio clock, and the results export as JSON. The real
// numbers come from the phones; this only proves the page works end to end.
test('the audio PoC opens, plays, times and exports', async ({ page }) => {
  // The first-launch language choice is done (ClickUp 1amndjntq98); it is tested in app.spec.ts.
  await page.addInitScript(() => localStorage.setItem('CapacitorStorage.app_language_onboarding_completed', 'true'));
  // Debug builds only, and not from the home, which is the native one (ClickUp 1amndjntq9b).
  await page.goto('/poc/audio');
  await expect(page.getByTestId('poc-platform')).toBeVisible();

  // The first press starts the audio, whose output clock has no valid timestamp yet, so it records no
  // latency on purpose; later presses do.
  const ni = page.getByTestId('phthong-0');
  await expect(async () => {
    await ni.dispatchEvent('pointerdown');
    await page.waitForTimeout(200);
    await ni.dispatchEvent('pointerup');
    await expect(page.getByTestId('last-latency')).toContainText('ms', { timeout: 500 });
  }).toPass({ timeout: 10_000 });

  await page.getByTestId('ison-toggle').click();
  await expect(page.getByTestId('ison-toggle')).toContainText('Σταμάτα');
  await page.getByTestId('ison-toggle').click();

  await page.getByTestId('metronome-start').click();
  await expect(page.getByTestId('metronome-beat')).toContainText(/Χρόνος [1-4]/, { timeout: 5_000 });

  await page.getByTestId('export').click();
  const json = JSON.parse((await page.getByTestId('exported').textContent()) ?? '[]') as { label: string }[];
  expect(json.map((row) => row.label)).toEqual(expect.arrayContaining(['sample rate', 'touch → sound (estimated)']));
});
