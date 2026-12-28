import { type Locator, type Page, expect, test } from '@playwright/test';

// The size of the letters, the touch targets, the labels and the safe areas (ClickUp 1amndjntq98).
const PREFIX = 'CapacitorStorage.';
const TOUCH_TARGET = 48;

async function openShowcase(page: Page, saved: Record<string, string> = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, values]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(values)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, saved] as const,
  );
  await page.goto('/showcase');
  await expect(page.getByTestId('showcase-search')).toBeVisible();
}

/**
 * Where a finger lands: the points [TOUCH_TARGET] / 2 px around the control's centre, minus half a pixel, each
 * hit-tested. The control must own every one of them, whatever it looks like.
 */
async function missedPoints(control: Locator): Promise<string[]> {
  await control.scrollIntoViewIfNeeded();
  // Away from the screen's edge, where the reach of a control just in view would lie off the screen.
  await control.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  return control.evaluate((element, reach) => {
    const box = element.getBoundingClientRect();
    const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
    // A control cut off by a row that scrolls sideways is short of its reach too.
    if (box.left < 0 || box.right > innerWidth) return ['cut off'];
    const r = reach / 2 - 0.5;
    const points: [string, number, number][] = [
      ['top', x, y - r],
      ['bottom', x, y + r],
      ['left', x - r, y],
      ['right', x + r, y],
    ];
    return points
      .filter(([, px, py]) => {
        const hit = document.elementFromPoint(px, py);
        return !(hit && (hit === element || element.contains(hit)));
      })
      .map(([side]) => side);
  }, TOUCH_TARGET);
}

async function expectTouchTargets(controls: Locator): Promise<void> {
  const all = await controls.all();
  expect(all.length).toBeGreaterThan(0);
  const short: string[] = [];
  for (const control of all) {
    const missed = await missedPoints(control);
    if (missed.length > 0) {
      const name = (await control.getAttribute('data-testid')) ?? (await control.innerText()).trim();
      short.push(`${name}: ${missed.join(', ')}`);
    }
  }
  expect(short).toEqual([]);
}

/**
 * Controls that meet another with no gap, as natively: a row of 48 px icon buttons, a menu's options, a button on a
 * slider. Their own box is their reach. Where two meet, Chrome's hit test at the test phone's 2.625 device pixels a
 * CSS pixel puts the edge up to a pixel off the boxes', so [missedPoints] would blame the half pixel next to it.
 */
async function expectBoxes(controls: Locator): Promise<void> {
  const all = await controls.all();
  expect(all.length).toBeGreaterThan(0);
  for (const control of all) {
    const box = await control.evaluate((element) => element.getBoundingClientRect().toJSON() as DOMRect);
    const name = await control.getAttribute('data-testid');
    expect({ name, width: box.width >= TOUCH_TARGET, height: box.height >= TOUCH_TARGET }).toEqual({
      name,
      width: true,
      height: true,
    });
  }
}

/**
 * A note's Тт and ×, drawn at 40 px with no gap between them. A press is the one it lands on, as natively, where
 * Compose gives a press inside a button to it before its neighbour's reach: so each reaches 48 px but towards the
 * other, 44 px across. Each owns the whole of its box, a pixel in from each edge, and the two meet.
 */
async function expectMeeting(first: Locator, second: Locator): Promise<void> {
  const owned = (control: Locator) =>
    control.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const points: [string, number, number][] = [
        ['top', x, box.top + 1],
        ['bottom', x, box.bottom - 1],
        ['left', box.left + 1, y],
        ['right', box.right - 1, y],
      ];
      const missed = points
        .filter(([, px, py]) => {
          const hit = document.elementFromPoint(px, py);
          return !(hit && element.contains(hit));
        })
        .map(([side]) => side);
      return { box: [box.left, box.right, box.width, box.height], missed };
    });
  await first.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const [a, b] = [await owned(first), await owned(second)];
  expect({
    name: await first.getAttribute('data-testid'),
    missed: [a.missed, b.missed],
    gap: Math.round(b.box[0] - a.box[1]),
    sizes: [...a.box.slice(2), ...b.box.slice(2)].map(Math.round),
  }).toEqual({
    name: await first.getAttribute('data-testid'),
    missed: [[], []],
    gap: 0,
    sizes: [44, TOUCH_TARGET, 44, TOUCH_TARGET],
  });
}

test('the saved size of the letters sizes the page, and the showcase changes and keeps it', async ({ page }) => {
  await openShowcase(page, { app_font_step: '100' });
  // At 1.2× the sizes follow Android 14's curve, as native: 16 sp is 18.8 px rather than 19.2.
  await expect(page.locator('html')).toHaveCSS('font-size', '18.8px');
  // headlineMedium is 26 sp: 27.07 px on the curve, not 26 × 1.2, so the title keeps to one line as natively.
  await expect(page.locator('.home-hero__title')).toHaveCSS('font-size', '27.07px');
  // The native spacing in px, not Ionic's heading margins: below the title only Compose's trim, under a pixel.
  const titleBottom = await page.locator('.home-hero__title').evaluate((title) => getComputedStyle(title).marginBottom);
  expect(parseFloat(titleBottom)).toBeLessThanOrEqual(0);
  expect(parseFloat(titleBottom)).toBeGreaterThan(-1);
  await expect(page.locator('.section-header__title').first()).toHaveCSS('margin-top', '0px');

  await page
    .getByTestId('showcase-font')
    .locator('ion-segment-button', { hasText: /^\s*20%\s*$/ })
    .click();
  await expect(page.locator('html')).toHaveCSS('font-size', '12.8px');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}app_font_step`)).toBe('20');
});

test('every control is at least 48 × 48 px to touch, at the smallest letters too', async ({ page }) => {
  await openShowcase(page, { app_font_step: '20' });
  await expectTouchTargets(
    page.locator('ion-back-button, ion-segment-button, button.quantity-info__toggle, ion-button'),
  );

  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
  await expectTouchTargets(page.locator('.home-search, .home-button, button.quantity-info__toggle, button.nav-tile'));

  // «Πεντάλεπτο της ημέρας»: a step's buttons, and the result's.
  await page.getByTestId('home-practice-start').click();
  await expect(page.getByTestId('daily-counter')).toBeVisible();
  // Once the page has slid in, with the home hidden under it.
  await expect(page.locator('app-home')).toHaveClass(/ion-page-hidden/);
  await expectTouchTargets(page.locator('app-daily-practice button'));
  for (let step = 0; step < 4; step++) await page.getByTestId('daily-next').click();
  await expect(page.getByTestId('daily-result')).toBeVisible();
  await expectTouchTargets(page.locator('app-daily-practice button'));

  await page.goto('/theory/pentachord_trochos');
  await expect(page.getByTestId('theory-topic-title')).toBeVisible();
  await expectTouchTargets(page.locator('.theory-topic__actions button, app-systems button'));

  // The Melody Trainer's icon buttons are drawn at 40 and 44 px. Only a control that is on takes a press
  // (`controls.scss`): with an exercise kept and its melody on a ήχος whose base is moved, all of them are.
  const melody =
    '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"length":1,"phthong":"PA"}],"baseShift":0,"bpm":80}';
  await page.evaluate(
    ([prefix, kept]) => {
      localStorage.setItem(`${prefix}trainer_last_melody`, kept);
      localStorage.setItem(`${prefix}mode_base_shift_moria_second`, '6');
      localStorage.setItem(
        `${prefix}trainer_exercises`,
        `{"schemaVersion":1,"exercises":[{"name":"Άσκηση","savedAt":1,"melody":${kept}}]}`,
      );
    },
    [PREFIX, melody] as const,
  );
  await page.goto('/melody-trainer');
  await page.getByTestId('trainer-add-NI').click();
  await page.getByTestId('trainer-add-PA').click();
  await expect(page.getByTestId('trainer-gorgo-1')).toBeEnabled();
  await expect(page.getByTestId('trainer-shift-reset')).toBeEnabled();
  await expect(page.getByTestId('trainer-exercise-open-0')).toBeVisible();
  // Once its cards have slid into place: the last ones come in 300 ms after the page.
  await page.locator('app-melody-trainer').evaluate((trainer) =>
    Promise.all(
      trainer
        .getAnimations({ subtree: true })
        .filter((a) => a instanceof CSSAnimation && a.animationName === 'lesson-appear')
        .map((a) => a.finished),
    ),
  );
  const flush = '.exercise button, [data-testid="trainer-shift-reset"]';
  const meeting = '[data-testid^="trainer-syllable-"], [data-testid^="trainer-remove-"]';
  await expectTouchTargets(page.locator(`app-melody-trainer button:enabled:not(${flush}, ${meeting})`));
  await expectBoxes(page.locator(flush));
  const rows = await page.locator('[data-testid^="trainer-syllable-"]').count();
  expect(rows).toBeGreaterThan(0);
  for (let row = 0; row < rows; row++) {
    await expectMeeting(page.getByTestId(`trainer-syllable-${row}`), page.getByTestId(`trainer-remove-${row}`));
  }

  // Its ήχος menu, and its dialog's buttons.
  await page.getByTestId('trainer-scale-picker').click();
  await expect(page.locator('[role="option"]')).toHaveCount(9);
  // Measured once it is open, past the animation that grows it.
  await expect(page.locator('ion-popover.lbm-dropdown-menu')).toBeFocused();
  await expectBoxes(page.locator('[role="option"]'));
  await page.getByTestId('trainer-scale-second').click();
  await expect(page.getByTestId('trainer-scale-second')).toBeHidden();
  await page.getByTestId('trainer-save-as').click();
  const dialog = page.getByTestId('trainer-dialog');
  await expect(page.locator('ion-modal.lbm-m3-dialog').filter({ has: dialog })).toBeFocused();
  await expectTouchTargets(dialog.locator('button'));

  // And a note's syllable dialog.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByTestId('trainer-syllable-0').click();
  const syllable = page.getByTestId('trainer-syllable-dialog');
  await expect(page.locator('ion-modal.lbm-m3-dialog').filter({ has: syllable })).toBeFocused();
  await expectTouchTargets(syllable.locator('button'));
});

test('a press on a button reaches its own link, under the reach around it', async ({ page }) => {
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
  // A button with a plain link: only Ionic's inner <a> follows it.
  await page.evaluate(() => {
    const button = document.createElement('ion-button');
    button.setAttribute('href', '#lbm-link-probe');
    button.setAttribute('data-testid', 'link-probe');
    button.textContent = 'probe';
    document.querySelector('ion-content')?.append(button);
  });
  const probe = page.getByTestId('link-probe');
  await expect(probe).toBeVisible();
  await probe.scrollIntoViewIfNeeded();
  const centre = await probe.evaluate((element) => {
    const box = element.getBoundingClientRect();
    // The topmost element there, inside the button: its inner link, not the reach around it.
    const [top] = element.shadowRoot?.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2) ?? [];
    return top?.closest('.button-native')?.tagName ?? top?.tagName ?? 'nothing';
  });
  expect(centre).toBe('A');
  await probe.click();
  await expect(page).toHaveURL(/#lbm-link-probe$/);
});

test('the language dialog buttons are 48 px to touch', async ({ page }) => {
  await page.addInitScript((prefix) => localStorage.setItem(`${prefix}app_font_step`, '20'), PREFIX);
  await page.goto('/');
  const buttons = page.locator('ion-alert .alert-button');
  await expect(buttons.first()).toBeVisible();
  // The dialog grows in from 90 %: measured once it is drawn at its size.
  await expect
    .poll(() => buttons.first().evaluate((button) => button.getBoundingClientRect().height))
    .toBeGreaterThanOrEqual(48);
  await expectTouchTargets(buttons);
});

test('every dialog has 48 px buttons, and the native framework dialogs dim the screen as natively', async ({
  page,
}) => {
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/');
  await expect(page.getByTestId('home-search')).toBeVisible();
  // A plain alert, as the analysis page's (Compose's dialogs natively), one of the recordings' framework dialogs,
  // and one with a text box, whose message area is the one above a native `EditText` instead of the framework's
  // two-line area (`overlays.scss`).
  for (const [cssClass, dim, withInput, messageMinHeight] of [
    ['', '0.32', false, 'auto'],
    ['lbm-framework-dialog', '0.6', false, '45px'],
    ['lbm-framework-dialog lbm-framework-dialog--text', '0.6', true, '46px'],
  ] as const) {
    await page.evaluate(
      async ([css, input]) => {
        type Alert = HTMLElement & { present(): Promise<void> };
        const alert: Alert = Object.assign(document.createElement('ion-alert') as Alert, {
          header: 'Διαγραφή',
          message: 'Να διαγραφεί;',
          cssClass: css,
          inputs: input ? [{ type: 'text', value: 'Ηχογράφηση' }] : [],
          buttons: [{ text: 'Ακύρωση', role: 'cancel' }, { text: 'Διαγραφή' }],
        });
        document.body.append(alert);
        await alert.present();
      },
      [cssClass, withInput] as const,
    );
    const alert = page.locator('ion-alert').last();
    const buttons = alert.locator('.alert-button');
    await expect.poll(() => buttons.first().evaluate((button) => button.getBoundingClientRect().height)).toBe(50);
    await expectTouchTargets(buttons);
    expect(
      await alert.evaluate((element) => getComputedStyle(element).getPropertyValue('--backdrop-opacity').trim()),
    ).toBe(dim);
    await expect(alert.locator('.alert-message')).toHaveCSS('min-height', messageMinHeight);
    await expect(alert.locator('.alert-input')).toHaveCount(withInput ? 1 : 0);
    await alert.evaluate(async (element) => {
      await (element as HTMLElement & { dismiss(): Promise<boolean> }).dismiss();
      element.remove();
    });
  }
});

test('every image and control is named for a screen reader', async ({ page }) => {
  await openShowcase(page);
  const images = await page.locator('ion-content img').all();
  expect(images).toHaveLength(6);
  for (const image of images) await expect(image).toHaveAttribute('alt', /^Νεύμα: \S/);
  await expect(page.locator('img[alt="Νεύμα: Ίσον"]')).toHaveCount(1);

  const controls = [...(await page.getByRole('button').all()), ...(await page.getByRole('tab').all())];
  expect(controls.length).toBeGreaterThanOrEqual(10);
  for (const control of controls) await expect(control).toHaveAccessibleName(/\S/);

  // The search row has nothing behind it yet: it says so rather than ignore a press.
  await expect(page.getByTestId('showcase-search')).toHaveAttribute('aria-disabled', 'true');
  for (const heading of await page.locator('.showcase-settings h2').all()) {
    await expect(heading).toHaveCSS('margin-bottom', '0px');
  }

  // The decorative icons are hidden from it, themselves or by what holds them, as the native ones have no
  // contentDescription.
  expect(await page.locator('ion-content ion-icon').count()).toBeGreaterThan(10);
  const spokenIcons = await page
    .locator('ion-content ion-icon:not([aria-hidden="true"]):not([aria-hidden="true"] *)')
    .count();
  expect(spokenIcons).toBe(0);
});

test('the quantity characters card says whether it is open', async ({ page }) => {
  await openShowcase(page);
  const toggle = page.getByTestId('quantity-info-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#quantity-info-body')).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#quantity-info-body')).toBeHidden();
});

test('the page keeps clear of a notch and a home indicator', async ({ page }) => {
  await openShowcase(page);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--ion-safe-area-top', '40px');
    document.documentElement.style.setProperty('--ion-safe-area-bottom', '30px');
  });
  await expect(page.locator('ion-header ion-toolbar')).toHaveCSS('padding-top', '40px');
  // The pages end above the home indicator, as native pads every screen by it, and keep only their own gap.
  await expect(page.locator('ion-router-outlet')).toHaveCSS('bottom', '30px');
  await expect(page.locator('.home-column')).toHaveCSS('padding-bottom', '16px');
});

test('the theme chosen on the showcase is painted and kept', async ({ page }) => {
  await openShowcase(page);
  await page.getByTestId('showcase-theme').locator('ion-segment-button').nth(1).click();
  await expect(page.locator('html')).toHaveClass(/lbm-theme-dark/);
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}app_theme_mode`)).toBe('dark');
});

test('every setting option fits its button at the largest letters', async ({ page }) => {
  await openShowcase(page, { app_font_step: '100' });
  const options = page.locator('.showcase-settings ion-segment-button');
  await options.first().scrollIntoViewIfNeeded();
  const cut = await options.evaluateAll((buttons) =>
    buttons
      .map((button) => {
        const label = button.querySelector('ion-label');
        if (!label) return `${button.textContent?.trim()}: no label`;
        const [outer, inner] = [button.getBoundingClientRect(), label.getBoundingClientRect()];
        const clipped =
          label.scrollHeight > label.clientHeight + 1 ||
          label.scrollWidth > label.clientWidth + 1 ||
          inner.top < outer.top - 0.5 ||
          inner.bottom > outer.bottom + 0.5;
        return clipped ? (label.textContent ?? '').trim() : '';
      })
      .filter((text) => text !== ''),
  );
  expect(cut).toEqual([]);
});

test('the voice dialog of «Ρυθμίσεις» is named for a screen reader', async ({ page }) => {
  // Named by `aria-label`: Ionic moves only that into its `role=dialog` (ClickUp 1amndjnutgg).
  await page.addInitScript((prefix) => {
    localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
  }, PREFIX);
  await page.goto('/settings');
  await page.getByTestId('settings-voice-find').click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Βρες τη φωνή σου');
});
