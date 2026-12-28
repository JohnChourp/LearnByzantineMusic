import { type Page, expect, test } from '@playwright/test';

// «Γυμναστής Μελωδίας», writing the melody (ClickUp 1amndjntq9c), against the native `MelodyTrainerScreen`.
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page, given: Record<string, string> = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, prefs]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(prefs)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, given] as const,
  );
}

/**
 * Stands in for the microphone, which headless Chromium has none of: a steady tone at [hz] (moved through
 * `window.lbmTone`), or a refusal.
 */
async function fakeMicrophone(page: Page, hz: number | 'refused'): Promise<void> {
  await page.addInitScript((given) => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (given === 'refused') throw new DOMException('Permission denied', 'NotAllowedError');
      const context = new AudioContext();
      const out = context.createMediaStreamDestination();
      const tone = context.createOscillator();
      tone.frequency.value = given;
      tone.connect(out);
      tone.start();
      Object.assign(window, { lbmTone: tone, lbmMicStream: out.stream });
      await context.resume();
      return out.stream;
    };
  }, hz);
}

function item(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);
}

function stored(
  page: Page,
): Promise<{ notes: { phthong: string; octave: number; length: number; signs?: string[] }[] }> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), `${PREFIX}trainer_last_melody`);
}

test('opens from its tile; a melody written there is kept, and comes back after a reload', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-melody_trainer').click();
  await expect(page.getByTestId('lesson-title')).toHaveText('Γυμναστής Μελωδίας');
  await expect(page.getByTestId('trainer-empty')).toBeVisible();

  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-octave-up').click();
  await page.getByTestId('trainer-add-PA').click();
  await page.getByTestId('trainer-longer-0').click();
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 2,5 χρόνοι');
  await page.getByTestId('trainer-gorgo-1').click();
  await expect(page.getByTestId('trainer-gorgo-1')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trainer-beats-0')).toHaveText('1');
  await expect(page.getByTestId('trainer-beats-1')).toHaveText('0,5');

  expect((await stored(page)).notes).toEqual([
    { phthong: 'NI', octave: 0, length: 1.5 },
    { phthong: 'PA', octave: 1, length: 1, signs: ['gorgo'] },
  ]);

  await page.reload();
  await expect(page.getByTestId('trainer-note-1')).toContainText('Πα΄');
  await expect(page.getByTestId('trainer-gorgo-1')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 1,5 χρόνοι');
  // The octave is not kept: it starts at 0 each time, as natively.
  await expect(page.getByTestId('trainer-octave')).toHaveText('Οκτάβα: 0');

  await page.getByTestId('trainer-remove-0').click();
  await page.getByTestId('trainer-remove-0').click();
  await expect(page.getByTestId('trainer-empty')).toBeVisible();
  expect((await stored(page)).notes).toEqual([]);
});

test('an icon button is drawn at its native size, and takes a press on all of its 48 px square', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  const size = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((element) => {
        const box = element.getBoundingClientRect();
        return `${box.width}x${box.height}`;
      });
  // The reach takes no room: the frame of − and +, and the octave bar, are as tall as natively.
  await expect.poll(() => size('[data-testid="trainer-note-0"] .stepper')).toMatch(/x44$/);
  expect(await size('.octave')).toMatch(/x52$/);
  // The ripple stays the size the button is drawn.
  expect(await size('[data-testid="trainer-octave-down"] ion-ripple-effect')).toBe('44x44');
  expect(await size('[data-testid="trainer-syllable-0"] ion-ripple-effect')).toBe('40x40');
  expect(await size('[data-testid="trainer-remove-0"] ion-ripple-effect')).toBe('40x40');

  // A note's Тт and × meet with no gap, as natively, and neither reaches into the other (`a11y.spec.ts`).
  for (const id of ['trainer-octave-down', 'trainer-shorter-0']) {
    const button = page.getByTestId(id);
    await button.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const missed = await button.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      return [-23, 23]
        .flatMap((dx) => [-23, 23].map((dy) => [dx, dy]))
        .filter(([dx, dy]) => !element.contains(document.elementFromPoint(x + dx, y + dy)))
        .map(([dx, dy]) => `${dx},${dy}`);
    });
    expect({ id, missed }).toEqual({ id, missed: [] });
  }
});

test('a press at the bottom edge of «Καμία» is its own, not of the χρόα under it', async ({ page }) => {
  const melody =
    '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"length":1,"phthong":"PA"}],"baseShift":0,"bpm":80}';
  await seed(page, { trainer_last_melody: melody });
  await page.goto('/melody-trainer');
  const none = page.getByTestId('trainer-chroa-none');
  const under = page.getByTestId('trainer-chroa-SPATHI');
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  const [top, bottom] = [(await none.boundingBox())!, (await under.boundingBox())!];
  // The two meet: the one is under the other, with the chips' 6 px between them.
  expect(Math.round(bottom.y - top.y - top.height)).toBe(6);
  await none.click({ position: { x: top.width / 2, y: top.height - 2 } });
  await expect(none).toHaveAttribute('aria-pressed', 'true');
  await expect(under).toHaveAttribute('aria-pressed', 'false');
  // A press on the sign itself still picks its χρόα.
  await under.click({ position: { x: 30, y: 24 } });
  await expect(under).toHaveAttribute('aria-pressed', 'true');
});

test('a control that is off draws no ripple when pressed, as natively', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-octave-up').click();
  await expect(page.getByTestId('trainer-octave-up')).toBeDisabled();

  async function ripplesWhilePressed(id: string): Promise<number> {
    const ripples = () =>
      page.evaluate(
        (id) =>
          document
            .querySelector(`[data-testid="${id}"] ion-ripple-effect`)!
            .shadowRoot!.querySelectorAll('.ripple-effect').length,
        id,
      );
    // The ripple of an earlier press is gone first.
    await expect.poll(ripples).toBe(0);
    const box = (await page.getByTestId(id).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(300);
    const count = await ripples();
    await page.mouse.up();
    return count;
  }

  expect(await ripplesWhilePressed('trainer-octave-up')).toBe(0);
  // The same press on one that is on draws it.
  expect(await ripplesWhilePressed('trainer-octave-down')).toBe(1);
});

test('a ήχος takes the base «8 Ήχοι» keeps for it, and a base moved here is the one «8 Ήχοι» opens with', async ({
  page,
}) => {
  // Past «8 Ήχοι»'s first run, so its tour stands over nothing. The base is kept once, not on every page loaded.
  await seed(page, { voice_range_offered: 'true', eight_modes_tour_shown: 'true' });
  await page.goto('/melody-trainer');
  await page.evaluate((key) => localStorage.setItem(key, '6'), `${PREFIX}mode_base_shift_moria_second`);
  await page.reload();
  await expect(page.getByTestId('trainer-shift-diatonic')).toBeVisible();
  await page.getByTestId('trainer-scale-picker').click();
  await expect(page.locator('[role="option"]')).toHaveCount(9);
  await expect(page.getByTestId('trainer-scale-diatonic')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('trainer-scale-second').click();
  await expect(page.getByTestId('trainer-scale-second')).toBeHidden();
  await expect(page.getByTestId('trainer-scale-picker')).toContainText('Β’ Ήχος');
  await expect(page.getByTestId('trainer-shift-value')).toHaveText('+6 μόρια');

  const knob = page.getByTestId('trainer-shift-slider').getByRole('slider');
  await expect(knob).toHaveAccessibleName('Μεταφορά βάσης');
  await knob.focus();
  await knob.press('ArrowRight');
  await expect(page.getByTestId('trainer-shift-value')).toHaveText('+7 μόρια');
  await expect(knob).toHaveAttribute('aria-valuetext', '+7 μόρια');
  await expect.poll(() => item(page, 'mode_base_shift_moria_second')).toBe('7');
  expect(JSON.parse((await item(page, 'trainer_last_melody'))!)).toMatchObject({ mode: 'second', baseShift: 7 });

  await page.goto('/lessons/eight-modes?mode=second');
  await expect(page.getByTestId('modes-shift-value')).toHaveText('+7 μόρια');
  await page.goto('/melody-trainer');
  await expect(page.getByTestId('trainer-shift-value')).toHaveText('+7 μόρια');
  await page.getByTestId('trainer-shift-reset').click();
  await expect(page.getByTestId('trainer-shift-value')).toHaveText('0 μόρια');
  await expect(page.getByTestId('trainer-shift-reset')).toBeDisabled();
  await expect.poll(() => item(page, 'mode_base_shift_moria_second')).toBe('0');
});

test('an exercise is saved, kept over a reload, opened, renamed and deleted through its dialogs', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await expect(page.getByTestId('trainer-exercises-empty')).toBeVisible();
  await expect(page.getByTestId('trainer-save-as')).toBeDisabled();
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();

  const dialog = page.getByTestId('trainer-dialog');
  const name = page.getByTestId('trainer-dialog-name').locator('input');
  const buttons = (): Promise<string[]> =>
    dialog.locator('.dialog__actions button').evaluateAll((all) => all.map((b) => b.textContent!.trim()));
  await page.getByTestId('trainer-save-as').click();
  await expect(dialog.getByRole('heading')).toHaveText('Αποθήκευση άσκησης');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Οι ασκήσεις μου');
  expect(await buttons()).toEqual(['Άκυρο', 'Αποθήκευση']);
  await page.getByTestId('trainer-dialog-confirm').click();
  await expect(dialog).toContainText('Γράψε ένα όνομα.');
  await name.fill('Κύριε εκέκραξα');
  await page.getByTestId('trainer-dialog-confirm').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('trainer-exercise-0')).toHaveText(
    /Κύριε εκέκραξα\s*2 φθόγγοι · Διατονικός · 80 χρόνοι\/λεπτό/,
  );

  await page.reload();
  await expect(page.getByTestId('trainer-exercise-0')).toContainText('Κύριε εκέκραξα');
  // Opening over a melody being written asks first; «Άκυρο» keeps the melody.
  await page.getByTestId('trainer-add-GA').click();
  await page.getByTestId('trainer-exercise-open-0').click();
  await expect(dialog).toHaveText(/Να ανοίξει η «Κύριε εκέκραξα»; Η μελωδία που γράφεις τώρα θα αντικατασταθεί\./);
  expect(await buttons()).toEqual(['Άκυρο', 'Άνοιγμα']);
  await page.getByTestId('trainer-dialog-cancel').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 3 χρόνοι');
  await page.getByTestId('trainer-exercise-open-0').click();
  await page.getByTestId('trainer-dialog-confirm').click();
  await expect(page.getByTestId('trainer-total')).toHaveText('Σύνολο: 2 χρόνοι');

  await page.getByTestId('trainer-exercise-rename-0').click();
  await expect(dialog.getByRole('heading')).toHaveText('Μετονομασία άσκησης');
  await expect(name).toHaveValue('Κύριε εκέκραξα');
  expect(await buttons()).toEqual(['Άκυρο', 'Μετονομασία']);
  await name.fill('Δοξαστικό');
  await page.getByTestId('trainer-dialog-confirm').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('trainer-exercise-0')).toContainText('Δοξαστικό');

  // Back closes a dialog as «Άκυρο» does.
  await page.getByTestId('trainer-exercise-delete-0').click();
  await expect(dialog).toContainText('Να σβηστεί η «Δοξαστικό»; Δεν γίνεται αναίρεση.');
  expect(await buttons()).toEqual(['Άκυρο', 'Διαγραφή']);
  // Ionic takes it only once the dialog is up, past its opening animation, when the dialog has the focus.
  await expect(page.locator('ion-modal.lbm-m3-dialog').filter({ has: dialog })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('trainer-exercise-0')).toBeVisible();
  await page.getByTestId('trainer-exercise-delete-0').click();
  await page.getByTestId('trainer-dialog-confirm').click();
  await expect(page.getByTestId('trainer-exercises-empty')).toBeVisible();
  expect(JSON.parse((await item(page, 'trainer_exercises'))!)).toEqual({ schemaVersion: 1, exercises: [] });
});

test('plays the melody with all else off, until «Διακοπή» or its end; the tempo is kept; «Καθαρισμός» empties it', async ({
  page,
}) => {
  const notes = ['NI', 'PA', 'VOU'].map((phthong) => ({ phthong, octave: 0, length: 2 }));
  await seed(page);
  await page.goto('/melody-trainer');
  // Kept once, not on every page loaded, so the reload below shows what the page kept.
  await page.evaluate(([key, melody]) => localStorage.setItem(key, melody), [
    `${PREFIX}trainer_last_melody`,
    JSON.stringify({ schemaVersion: 1, bpm: 61, notes }),
  ] as const);
  await page.reload();
  const value = page.getByTestId('trainer-tempo-value');
  await expect(value).toHaveText('61 χρόνοι/λεπτό');
  await expect(page.getByTestId('agogi-line')).toHaveText('Αγωγή: βραδεία');
  const knob = page.getByTestId('trainer-tempo-slider').getByRole('slider');
  await expect(knob).toHaveAccessibleName('Ταχύτητα');
  await knob.focus();
  await knob.press('ArrowLeft');
  await expect(value).toHaveText('60 χρόνοι/λεπτό');
  await expect(knob).toHaveAttribute('aria-valuetext', '60 χρόνοι/λεπτό');
  await expect.poll(async () => JSON.parse((await item(page, 'trainer_last_melody'))!).bpm).toBe(60);
  await page.reload();
  await expect(value).toHaveText('60 χρόνοι/λεπτό');

  // A χρόνος a second, two for each of Νη, Πα and Βου: six seconds in all, time enough for every check on a busy machine.
  const off = ['trainer-add-NI', 'trainer-remove-0', 'trainer-gorgo-1', 'trainer-save-as', 'trainer-scale-picker'];
  const transport = (): Promise<boolean[]> =>
    Promise.all(['trainer-play', 'trainer-stop', 'trainer-clear'].map((id) => page.getByTestId(id).isEnabled()));
  await page.getByTestId('trainer-play').click();
  await expect(page.getByTestId('trainer-now-playing')).toHaveText('Παίζει: Νη');
  await expect(page.getByTestId('trainer-note-0')).toHaveClass(/note--active/);
  for (const id of off) await expect(page.getByTestId(id)).toBeDisabled();
  await expect(page.getByTestId('trainer-tempo-slider')).toHaveClass(/range-disabled/);
  await expect.poll(transport).toEqual([false, true, false]);
  await page.getByTestId('trainer-stop').click();
  await expect(page.getByTestId('trainer-now-playing')).toBeHidden();
  await expect(page.locator('.note--active')).toHaveCount(0);
  for (const id of off) await expect(page.getByTestId(id)).toBeEnabled();
  await expect.poll(transport).toEqual([true, false, true]);

  await page.getByTestId('trainer-play').click();
  await expect(page.getByTestId('trainer-note-1')).toHaveClass(/note--active/);
  await expect(page.getByTestId('trainer-now-playing')).toHaveText('Παίζει: Πα');
  await expect(page.getByTestId('trainer-play')).toBeEnabled({ timeout: 10000 });
  await expect(page.getByTestId('trainer-now-playing')).toBeHidden();

  await page.getByTestId('trainer-clear').click();
  await expect(page.getByTestId('trainer-empty')).toBeVisible();
  expect(JSON.parse((await item(page, 'trainer_last_melody'))!)).toMatchObject({ bpm: 60, notes: [] });
  await expect.poll(transport).toEqual([false, false, false]);
});

test('«Ψάλλε μαζί» loops the line until «Στάση», the guide fading round by round; its volumes are named sliders', async ({
  page,
}) => {
  const notes = ['NI', 'PA'].map((phthong) => ({ phthong, octave: 0, length: 1 }));
  await seed(page, { trainer_last_melody: JSON.stringify({ schemaVersion: 1, bpm: 120, notes }) });
  await page.goto('/melody-trainer');
  const start = page.getByTestId('trainer-sing-along');
  const round = page.getByTestId('trainer-sing-along-round');
  await expect(page.getByTestId('trainer-sing-along-ison')).toHaveText('Ίσο: Νη');

  const knob = page.getByTestId('trainer-volume-ison').getByRole('slider');
  await expect(knob).toHaveAccessibleName('Ίσο');
  await expect(knob).toHaveAttribute('aria-valuetext', 'Ίσο: ένταση 60%');
  await knob.focus();
  await knob.press('ArrowRight');
  await expect(knob).toHaveAttribute('aria-valuetext', 'Ίσο: ένταση 61%');

  // Half a second a χρόνος: a round of two χρόνοι is a second, and the guide is silent from the third.
  await start.click();
  await expect(start).toHaveText('Στάση');
  await expect(round).toHaveText(/Γύρος \d+ · /);
  await expect(page.getByTestId('trainer-sing-along-now')).toHaveText(/^(Νη|Πα)$/);
  for (const id of ['trainer-play', 'trainer-clear', 'trainer-add-NI', 'trainer-syllable-0']) {
    await expect(page.getByTestId(id)).toBeDisabled();
  }
  await expect(round).toHaveText(/Γύρος \d+ · ο οδηγός σιωπά, ψάλλε μόνος/, { timeout: 10000 });
  await expect(page.locator('.note--active')).toHaveCount(1);

  await start.click();
  await expect(start).toHaveText('Ψάλλε μαζί');
  await expect(round).toBeHidden();
  await expect(page.locator('.note--active')).toHaveCount(0);
  await expect(page.getByTestId('trainer-play')).toBeEnabled();
});

// Ionic rewrites the field's `ion-invalid` when it changes or loses the focus, which hid the reason (ClickUp 1amndjntq9h).
test('a refused exercise name says why, after typing too, when saving and when renaming', async ({ page }) => {
  const melody = { schemaVersion: 1, bpm: 80, notes: [{ phthong: 'NI', octave: 0, length: 1 }] };
  const exercises = ['Άσκηση', 'Άλλη'].map((name, i) => ({ name, savedAt: 1797400000000 - i, melody }));
  await seed(page, {
    trainer_last_melody: JSON.stringify(melody),
    trainer_exercises: JSON.stringify({ schemaVersion: 1, exercises }),
  });
  await page.goto('/melody-trainer');
  const name = page.getByTestId('trainer-dialog-name');
  const field = name.locator('input');
  const reason = name.locator('.error-text');
  const confirm = page.getByTestId('trainer-dialog-confirm');

  await page.getByTestId('trainer-save-as').click();
  await confirm.click();
  await expect(reason).toHaveText('Γράψε ένα όνομα.');
  await field.click();
  await page.keyboard.type('Άσκηση');
  await confirm.click();
  await expect(reason).toHaveText('Υπάρχει ήδη άσκηση με αυτό το όνομα.');
  await expect(reason).toBeVisible();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  // It stays while another name is typed, as natively, and the next good name is saved.
  await field.click();
  await page.keyboard.type(' 2');
  await expect(reason).toBeVisible();
  await confirm.click();
  await expect(name).toBeHidden();

  // Opened again, the field starts clean.
  await page.getByTestId('trainer-exercise-rename-1').click();
  await expect(field).toHaveValue('Άσκηση');
  await expect(reason).toBeHidden();
  await field.fill('Άλλη');
  await confirm.click();
  await expect(reason).toHaveText('Υπάρχει ήδη άσκηση με αυτό το όνομα.');
  await expect(reason).toBeVisible();
});

test('a syllable is typed in its dialog, shown on the line, kept with the melody, and taken off', async ({ page }) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();

  const dialog = page.getByTestId('trainer-syllable-dialog');
  const field = page.getByTestId('trainer-syllable-field').locator('input');
  const buttons = (): Promise<string[]> =>
    dialog.locator('.dialog__actions button').evaluateAll((all) => all.map((b) => b.textContent!.trim()));
  await expect(page.getByTestId('trainer-syllable-0')).toHaveAccessibleName('Συλλαβή του φθόγγου 1');
  await page.getByTestId('trainer-syllable-0').click();
  await expect(dialog.getByRole('heading')).toHaveText('Συλλαβή για τον Νη');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Συλλαβή');
  await expect(dialog).toContainText('Η συλλαβή που ψάλλεται σε αυτόν τον φθόγγο, έως 12 χαρακτήρες.');
  expect(await buttons()).toEqual(['Άκυρο', 'Εντάξει']);
  await field.fill('  Κύ  ');
  await page.getByTestId('trainer-syllable-save').click();
  await expect(dialog).toBeHidden();
  const detail = page.getByTestId('trainer-note-0').getByTestId('trainer-note-detail');
  await expect(detail).toHaveText('1 χρ. · Κύ');
  await expect
    .poll(async () => (await stored(page)).notes.map((note) => (note as { syllable?: string }).syllable))
    .toEqual(['Κύ', undefined]);

  await page.getByTestId('trainer-line-syllables').click();
  await expect(page.getByTestId('trainer-note-0').locator('.note__label')).toHaveText('Κύ');
  await expect(detail).toHaveText('1 χρ. · Νη');
  await expect(page.getByTestId('trainer-note-1').locator('.note__label')).toHaveText('Πα');

  await page.reload();
  await expect(page.getByTestId('trainer-note-0').getByTestId('trainer-note-detail')).toHaveText('1 χρ. · Κύ');
  await page.getByTestId('trainer-syllable-0').click();
  await expect(field).toHaveValue('Κύ');
  expect(await buttons()).toEqual(['Αφαίρεση', 'Άκυρο', 'Εντάξει']);
  await page.getByTestId('trainer-syllable-remove').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('trainer-note-0').getByTestId('trainer-note-detail')).toHaveText('1 χρ.');
});

test('the syllable dialog: «Άκυρο» and Escape change nothing, «Εντάξει» keeps it on its own note, 12 letters at most', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();
  const dialog = page.getByTestId('trainer-syllable-dialog');
  const field = page.getByTestId('trainer-syllable-field').locator('input');
  const detail = (index: number) => page.getByTestId(`trainer-note-${index}`).getByTestId('trainer-note-detail');

  await page.getByTestId('trainer-syllable-1').click();
  await expect(field).toHaveAttribute('maxlength', '12');
  await field.fill('ρι');
  await page.getByTestId('trainer-syllable-cancel').click();
  await expect(dialog).toBeHidden();
  await expect(detail(1)).toHaveText('1 χρ.');

  await page.getByTestId('trainer-syllable-1').click();
  await expect(page.locator('ion-modal.lbm-m3-dialog').filter({ has: dialog })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(detail(1)).toHaveText('1 χρ.');

  await page.getByTestId('trainer-syllable-1').click();
  await expect(field).toHaveValue('');
  await field.fill('Κύ');
  await page.getByTestId('trainer-syllable-save').click();
  await expect(dialog).toBeHidden();
  await expect(detail(1)).toHaveText('1 χρ. · Κύ');
  await expect(detail(0)).toHaveText('1 χρ.');
});

test('«Σωστός φθόγγος» hears the voice through the microphone and greens each note sung in tune', async ({ page }) => {
  await seed(page);
  // Νη of «Διατονικός» is 220 Hz, Πα 12 μόρια higher.
  await fakeMicrophone(page, 220);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();
  const status = page.getByTestId('trainer-practice-status-voice');
  await expect(status).toHaveText(/Μόνο φθόγγος/);
  // Both cards that judge the voice say what they leave out (1amndjnwycf).
  await expect(page.getByTestId('trainer-attractions')).toContainText('Οι έλξεις δεν υπολογίζονται');
  await expect(page.getByTestId('trainer-wait-attractions')).toContainText('Οι έλξεις δεν υπολογίζονται');

  await page.getByTestId('trainer-practice-switch-voice').click();
  await expect(page.getByTestId('trainer-practice-switch-voice')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trainer-note-0')).toHaveClass(/note--matched/);
  await expect(status).toHaveText('Άκουσμα… Τραγούδησε: Πα');
  await expect(page.getByTestId('trainer-practice-progress-voice')).toHaveText('Σωστά: 1/2');
  await expect(page.getByTestId('trainer-play')).toBeDisabled();

  await page.evaluate(() => {
    (window as unknown as { lbmTone: OscillatorNode }).lbmTone.frequency.value = 220 * 2 ** (12 / 72);
  });
  await expect(status).toHaveText('Ολοκληρώθηκε! Σωστοί φθόγγοι: 2/2');
  await expect(page.getByTestId('trainer-note-1')).toHaveClass(/note--matched/);
  await expect(page.getByTestId('trainer-practice-switch-voice')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('trainer-play')).toBeEnabled();

  // Turned on and off again: the greens go, and the hint comes back.
  await page.getByTestId('trainer-practice-switch-voice').click();
  await expect(page.getByTestId('trainer-practice-switch-voice')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('trainer-practice-switch-voice').click();
  await expect(page.locator('.note--matched')).toHaveCount(0);
  await expect(status).toHaveText(/Μόνο φθόγγος/);
});

test('«Σωστός χρόνος» counts down, then times the voice on the audio clock; a lost microphone is said', async ({
  page,
}) => {
  // Νη and Πα at 120 χρόνοι a minute: half a second a note.
  const notes = [
    { phthong: 'NI', octave: 0, length: 1 },
    { phthong: 'PA', octave: 0, length: 1 },
  ];
  await seed(page, { trainer_last_melody: JSON.stringify({ schemaVersion: 1, bpm: 120, notes }) });
  await fakeMicrophone(page, 220);
  await page.goto('/melody-trainer');
  const status = page.getByTestId('trainer-practice-status-rhythm');

  await page.getByTestId('trainer-practice-switch-rhythm').click();
  await expect(status).toHaveText('Ετοιμάσου… 5');
  await expect(page.getByTestId('trainer-practice-switch-voice')).toBeDisabled();
  await expect(status).toHaveText('Ετοιμάσου… 1', { timeout: 6000 });
  // The tone sounds from the start and never stops: the first note is on time and its length is cut at the second
  // note's start; the second, held past the end, is never let go, so the run ends 1,5 s after the melody.
  await expect(page.getByTestId('trainer-note-0')).toHaveClass(/note--matched/, { timeout: 4000 });
  await expect(status).toHaveText('Ολοκληρώθηκε! Σωστός χρόνος: 1/2', { timeout: 5000 });
  await expect(page.locator('.note--matched')).toHaveCount(1);

  await page.getByTestId('trainer-practice-switch-combo').click();
  await expect(page.getByTestId('trainer-practice-status-combo')).toHaveText('Ετοιμάσου… 5');
  await page.evaluate(() => {
    const stream = (window as unknown as { lbmMicStream: MediaStream }).lbmMicStream;
    stream.getAudioTracks()[0].dispatchEvent(new Event('ended'));
  });
  await expect(page.getByTestId('trainer-practice-status-combo')).toHaveText(
    'Το μικρόφωνο δεν είναι διαθέσιμο αυτή τη στιγμή.',
  );
  await expect(page.getByTestId('trainer-practice-switch-combo')).toHaveAttribute('aria-checked', 'false');
});

test('a refused microphone is said on the card that asked, and leaves everything as it was', async ({ page }) => {
  await seed(page);
  await fakeMicrophone(page, 'refused');
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-practice-switch-combo').click();
  await expect(page.getByTestId('trainer-practice-status-combo')).toHaveText(
    'Πρόσθεσε πρώτα φθόγγους για να χρησιμοποιήσεις τον φωνητικό έλεγχο.',
  );
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-practice-switch-combo').click();
  await expect(page.getByTestId('trainer-practice-status-combo')).toHaveText(
    'Χρειάζεται άδεια μικροφώνου για τον φωνητικό έλεγχο.',
  );
  await expect(page.getByTestId('trainer-practice-switch-combo')).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByTestId('trainer-play')).toBeEnabled();
});

test('«Παραλλαγή με αναμονή» waits on each note until the voice holds it, then gives its stars and narrows the tolerance', async ({
  page,
}) => {
  await seed(page);
  // Νη of «Διατονικός» is 220 Hz, Πα 12 μόρια higher.
  await fakeMicrophone(page, 220);
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();

  await page.getByTestId('trainer-wait-start').click();
  await expect(page.getByTestId('trainer-note-0')).toHaveClass(/note--matched/);
  await expect(page.getByTestId('trainer-wait-target')).toHaveText('Ψάλλε: Πα');
  await expect(page.getByTestId('trainer-wait-guidance')).toHaveText('↑ 12 μόρια πιο ψηλά');
  await expect(page.getByTestId('trainer-play')).toBeDisabled();
  await expect(page.getByTestId('trainer-practice-switch-voice')).toBeDisabled();
  // The hold bar at a quarter: its round cap reaches half its 4 px height, 2 px, past the hold, and the track starts
  // 4 px after that, as Material 3 draws it (ClickUp 1amndjnutgg). A real hold passes too fast to measure, so the bar
  // takes a quarter for the measurement and gets back what it had.
  const capped = await page.getByTestId('trainer-wait-hold').evaluate((element) => {
    const bar = element as HTMLElement;
    const started = bar.classList.contains('hold--started');
    const hold = bar.style.getPropertyValue('--hold');
    bar.classList.add('hold--started');
    bar.style.setProperty('--hold', '25%');
    const quarter = bar.getBoundingClientRect().width / 4;
    const fill = bar.querySelector('.hold__fill')!.getBoundingClientRect().width;
    const track = parseFloat(getComputedStyle(bar, '::before').left);
    bar.classList.toggle('hold--started', started);
    bar.style.setProperty('--hold', hold);
    return { cap: fill - quarter, gap: track - quarter };
  });
  expect(capped.cap).toBeCloseTo(2, 1);
  expect(capped.gap).toBeCloseTo(6, 1);

  await page.evaluate(() => {
    (window as unknown as { lbmTone: OscillatorNode }).lbmTone.frequency.value = 220 * 2 ** (12 / 72);
  });
  await expect(page.getByTestId('trainer-wait-stars')).toHaveText('★★★');
  await expect(page.getByTestId('trainer-wait-tolerance')).toHaveText('Ανοχή ±2,5 μόρια');
  await expect(page.locator('.note--matched')).toHaveCount(2);
  await expect(page.getByTestId('trainer-wait-start')).toHaveText('Ξεκίνα');
  await expect(page.getByTestId('trainer-play')).toBeEnabled();
});
