import { type Page, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// «Δεδομένα μάθησης» on the settings page (ClickUp 1amndjntq9f, PR 3), end to end in the browser: the file saved,
// the data gone, the same file opened, confirmed, and everything back after the app starts again.
const SETTINGS = 'CapacitorStorage.';
const DEVICE = 'lbm_device.';

const saved: Record<string, string> = {
  [`${SETTINGS}app_language_onboarding_completed`]: 'true',
  [`${SETTINGS}app_font_step`]: '80',
  [`${SETTINGS}favorite_topic_ids`]: '["first_mode"]',
  [`${SETTINGS}learning_completed_step_ids`]: '["ascents","phthongs_names"]',
  [`${SETTINGS}metronome_bpm`]: '96',
  [`${DEVICE}recordings_output_format`]: 'WAV',
  // Stays on this device: never in the file.
  [`${DEVICE}notes_folder_tree_uri`]: 'content://notes',
};

async function openSettings(page: Page, values: Record<string, string>): Promise<void> {
  await page.addInitScript((seed) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
  }, values);
  await page.goto('/settings');
  await expect(page.getByTestId('settings-learning-data')).toBeVisible();
}

test('the file taken out comes back in: export, data gone, import, and the app starts again with it', async ({
  page,
}) => {
  await openSettings(page, saved);
  const download = page.waitForEvent('download');
  await page.getByTestId('settings-learning-data-export').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^LearnByzantineMusic-learning-data-\d{4}-\d{2}-\d{2}\.json$/);
  const text = await readFile((await file.path())!, 'utf8');
  expect(text).not.toContain('content://');
  await expect(page.locator('ion-toast')).toContainText('Τα δεδομένα μάθησης αποθηκεύτηκαν στο αρχείο.');

  // Another phone: only the language answered.
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('CapacitorStorage.app_language_onboarding_completed', 'true');
  });
  await page.reload();
  await expect(page.getByTestId('settings-learning-data')).toBeVisible();

  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('settings-learning-data-import').click();
  await (
    await chooser
  ).setFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(text) });
  const dialog = page.locator('ion-alert.lbm-learning-data-dialog');
  await expect(dialog.locator('.alert-title')).toHaveText('Εισαγωγή δεδομένων μάθησης;');
  await expect(dialog.locator('.alert-message')).toContainText('• Μέγεθος γραμμάτων');
  await expect(dialog.locator('.alert-message')).toContainText('• Πρόοδος «Από το μηδέν»: 2 από 9');
  await expect(dialog.locator('.alert-message')).toContainText('• Μορφή ηχογράφησης');
  await dialog.getByRole('button', { name: 'Εισαγωγή' }).click();

  // The app starts again from the home, with everything the file carried.
  await expect(page.getByTestId('home-search')).toBeVisible();
  const restored = await page.evaluate(() => ({ ...localStorage }));
  for (const [key, value] of Object.entries(saved)) {
    if (key.endsWith('notes_folder_tree_uri')) continue;
    expect(restored[key], key).toBe(value);
  }
  expect(restored[`${DEVICE}notes_folder_tree_uri`]).toBeUndefined();
});

test('a file that is not one of ours is refused, and nothing changes', async ({ page }) => {
  await openSettings(page, saved);
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('settings-learning-data-import').click();
  await (await chooser).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('ένα σημείωμα') });
  const dialog = page.locator('ion-alert.lbm-learning-data-dialog');
  await expect(dialog.locator('.alert-title')).toHaveText('Η εισαγωγή δεν έγινε');
  await expect(dialog.locator('.alert-message')).toHaveText(
    'Αυτό δεν είναι αρχείο «Δεδομένα μάθησης», ή έχει χαλάσει. Δεν άλλαξε τίποτα.',
  );
  await dialog.getByRole('button', { name: 'Εντάξει' }).click();
  expect(await page.evaluate((key) => localStorage.getItem(key), `${SETTINGS}app_font_step`)).toBe('80');
});

test('«Μηδενισμός προόδου» asks, then starts the path over', async ({ page }) => {
  await openSettings(page, saved);
  await page.getByTestId('settings-learning-data-reset').click();
  const dialog = page.locator('ion-alert.lbm-learning-data-dialog');
  await expect(dialog.locator('.alert-title')).toHaveText('Μηδενισμός προόδου;');
  await dialog.getByRole('button', { name: 'Μηδενισμός' }).click();
  await expect(page.locator('ion-toast')).toContainText('Η πρόοδος μηδενίστηκε.');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${SETTINGS}learning_completed_step_ids`)).toBeNull();
  expect(await page.evaluate((key) => localStorage.getItem(key), `${SETTINGS}app_font_step`)).toBe('80');
});
