import { type Page, expect, test } from '@playwright/test';

// The home and the theory pages (ClickUp 1amndjntq9b), against the native `MainActivity`, `EightModesNavigation`
// and `TheoryTopicActivity`.
const PREFIX = 'CapacitorStorage.';

async function openHome(page: Page, saved: Record<string, string> = {}): Promise<void> {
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
  await expect(page.getByTestId('home-search')).toBeVisible();
}

test('the home shows the tone of the week, the day’s practice and where the path stands', async ({ page }) => {
  await openHome(page, { learning_completed_step_ids: '["phthongs_names","time"]' });

  await expect(page.getByTestId('home-weekly-tone')).toBeVisible();
  await expect(page.getByTestId('home-daily-practice')).toContainText('Πεντάλεπτο της ημέρας');
  // No practice yet: no streak line.
  await expect(page.getByTestId('home-practice-status')).toHaveCount(0);

  // Jumped ahead to «Χρόνος»: the next step is the second, and two are done.
  await expect(page.getByTestId('home-path-step')).toHaveText('Βήμα 2 από 9');
  await expect(page.getByTestId('home-path-next')).toHaveText('Δίσημος, Τρίσημος, Τετράσημος');
  await expect(page.locator('.home-progress')).toHaveAttribute('aria-valuenow', '2');
  // The 2 of 9 in the brown with its 3 px round cap, the rest of the track 4 px after that, as Material 3 draws it.
  const bar = page.locator('.home-progress');
  const barWidth = await bar.evaluate((element) => element.getBoundingClientRect().width);
  // After its 0.3 s width transition.
  await expect
    .poll(() => bar.locator('.home-progress__fill').evaluate((element) => element.getBoundingClientRect().width))
    .toBeCloseTo((barWidth * 2) / 9 + 3, 1);
  await expect
    .poll(() => bar.evaluate((element) => parseFloat(getComputedStyle(element, '::before').left)))
    .toBeCloseTo((barWidth * 2) / 9 + 7, 1);
  await expect(page.getByTestId('home-path-continue')).toContainText('Συνέχεια');

  await expect(page.locator('button.nav-tile')).toHaveCount(17);
  await expect(page.locator('.home-footer')).toHaveText(/^powered by JohnChourp v\.\d+\.\d+\.\d+$/);
});

test('the app says that it is an aid beside a teacher, not a teacher (1amndjnx8mc)', async ({ page }) => {
  await openHome(page);
  await expect(page.locator('.home-hero__subtitle')).toHaveText('Βοήθημα για τη θεωρία και την εξάσκηση');
  await expect(page.getByTestId('home-learning-path')).toContainText('Δίπλα στον δάσκαλό σου, όχι στη θέση του.');
  await expect(page.getByTestId('home-aid')).toContainText('Δεν αντικαθιστά τον δάσκαλο');
  await page.getByTestId('home-tile-melody_trainer').click();
  await expect(page.getByTestId('trainer-aid')).toContainText('τα ακούει ο δάσκαλος');
});

test('«Ρυθμίσεις» opens the settings page, and counts nothing done', async ({ page }) => {
  // The last tile that said «Σύντομα» (ClickUp 1amndjntq9f). The tile carries no label the native one lacks (owner's
  // decision, 2026-12-06).
  await openHome(page);
  await expect(page.getByTestId('home-tile-settings')).not.toContainText('Σύντομα');
  await page.getByTestId('home-tile-settings').click();
  await expect(page.getByTestId('settings-font')).toBeVisible();
  await expect(page.locator('ion-toast')).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}learning_completed_step_ids`)).toBeNull();
  await page.goBack();
  await expect(page.getByTestId('home-path-step')).toHaveText('Βήμα 1 από 9');
});

test('the theory search finds a page, opens it lit, stars it and follows its links', async ({ page }) => {
  await openHome(page);
  await page.getByTestId('home-search').click();
  const search = page.getByTestId('pages-menu-search');
  // The keyboard starts in small letters, as natively.
  await expect(search).toHaveAttribute('autocapitalize', 'off');
  await expect(search).toBeFocused();
  // The cursor in the field and the keyboard down, as native, until the field itself is touched.
  await expect(search).toHaveAttribute('inputmode', 'none');
  await search.click();
  await expect(search).toHaveAttribute('inputmode', 'text');
  // Native's frame: the framework dialog's white ground with 2 px corners, the card's 18 px corners on it, 60 % dim.
  const menu = page.locator('ion-modal.lbm-pages-menu');
  await expect(menu.locator('.modal-wrapper')).toHaveCSS('border-radius', '2px');
  await expect(menu.locator('.modal-wrapper')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(menu.locator('ion-content')).toHaveCSS('border-radius', '18px');
  expect(
    await menu.evaluate((element) => getComputedStyle(element).getPropertyValue('--backdrop-opacity').trim()),
  ).toBe('0.6');
  // Centred between the bars, as the native dialog window: a 105 px status bar and a 120 px navigation bar.
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--ion-safe-area-top', '105px');
    document.documentElement.style.setProperty('--ion-safe-area-bottom', '120px');
  });
  await expect(menu.locator('.modal-wrapper')).toHaveCSS('margin-top', '-15px');
  await page.evaluate(() => {
    document.documentElement.style.removeProperty('--ion-safe-area-top');
    document.documentElement.style.removeProperty('--ion-safe-area-bottom');
  });
  await expect(page.locator('.pages-menu__row')).toHaveCount(9);

  await search.fill('ζζζ');
  await expect(page.getByTestId('pages-menu-empty')).toHaveText('Δεν βρέθηκε σελίδα');
  // Without its accents, as the native search.
  await search.fill('ενα ομοιο πενταχορδο');
  await expect(page.locator('.pages-menu__row')).toHaveText(['Πεντάχορδο ή τροχός']);
  await page.getByTestId('pages-menu-row-pentachord_trochos').click();

  // The page on top: during a transition the one under it is still there.
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Πεντάχορδο ή τροχός');
  await expect(shown.getByTestId('theory-topic-breadcrumb')).toHaveText('8 Ήχοι -> Πεντάχορδο ή τροχός');
  await expect(shown.getByTestId('theory-topic-body').locator('mark')).toHaveText(['ένα όμοιο πεντάχορδο']);

  const star = shown.getByTestId('theory-topic-favorite');
  await expect(star).toHaveText('☆');
  await star.click();
  await expect(star).toHaveText('★');
  await expect(star).toHaveAttribute('aria-label', 'Αφαίρεση από τα αγαπημένα');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}favorite_topic_ids`)).toBe(
    '["pentachord_trochos"]',
  );

  // Starred first, after the «8 Ήχοι» row, and ticked as the page it was opened on.
  await shown.getByTestId('theory-topic-menu').click();
  await expect(page.locator('.pages-menu__row').nth(1)).toHaveText('✓ Πεντάχορδο ή τροχός');
  // Its own row closes the menu and stays.
  await page.locator('.pages-menu__row').nth(1).click();
  await expect(page.locator('ion-modal')).toHaveCount(0);
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Πεντάχορδο ή τροχός');

  // A link goes one level deeper; back returns.
  await shown.getByTestId('theory-topic-body').locator('[data-topic=octave_diapason]').first().click();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Σύστημα διαπασών');
  await expect(shown.getByTestId('theory-topic-breadcrumb')).toHaveText(
    '8 Ήχοι -> Πεντάχορδο ή τροχός -> Σύστημα διαπασών',
  );
  await shown.getByTestId('theory-topic-back').click();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Πεντάχορδο ή τροχός');
});

test('«Κλίμακα» has its text, a title in quotes opens its page, and back from a first page goes home', async ({
  page,
}) => {
  await openHome(page);
  await page.goto('/theory/scale');
  // The page on top: during a transition the one under it is still there.
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Κλίμακα');
  // Until 2026-12-23 this page was a title and nothing else (1amndjnwyb3, 51).
  const body = shown.getByTestId('theory-topic-body');
  await expect(body).toContainText(/Μείζων: 12 μόρια\s+Ελάσσων: 10 μόρια\s+Ελάχιστος: 8 μόρια/);
  await body.locator('[data-topic=middle_acute_grave_diapason]').click();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Υπάτη, Μέση, Νήτη');
  await shown.getByTestId('theory-topic-back').click();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Κλίμακα');
  await shown.getByTestId('theory-topic-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('«Χρόες» is a page of the menu, found by its words, and links to the pentachord, not to itself (1amndjnu39d)', async ({
  page,
}) => {
  await openHome(page);
  await page.getByTestId('home-search').click();
  const search = page.getByTestId('pages-menu-search');
  await search.click();
  await search.fill('κλιτον');
  // «Φθορές» names the three χρόες too.
  await expect(page.locator('.pages-menu__row')).toHaveText(['Χρόες: Ζυγός, Κλιτόν, Σπάθη', 'Φθορές']);
  await page.getByTestId('pages-menu-row-chroai').click();
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Χρόες: Ζυγός, Κλιτόν, Σπάθη');
  await expect(shown.getByTestId('theory-topic-breadcrumb')).toHaveText('8 Ήχοι -> Χρόες: Ζυγός, Κλιτόν, Σπάθη');
  await expect(shown.getByTestId('theory-topic-body')).toContainText('Νη 12 Πα 14 Βου 12 Γα 4 Δι');
  await expect(shown.getByTestId('theory-topic-body').locator('[data-topic]')).toHaveText([
    '«Φθορές»',
    'πεντάχορδο',
    'πεντάχορδο',
  ]);
});

test('«Υφέσεις και διέσεις» is a page of the menu, with its twelve signs whole inside their boxes (1amndjnwyba)', async ({
  page,
}) => {
  await openHome(page);
  await page.getByTestId('home-search').click();
  const search = page.getByTestId('pages-menu-search');
  await search.click();
  await search.fill('ουρα χωρις γραμμη');
  await expect(page.locator('.pages-menu__row')).toHaveText(['Υφέσεις και διέσεις']);
  await page.getByTestId('pages-menu-row-yfeseis_dieseis').click();
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Υφέσεις και διέσεις');
  await expect(shown.getByTestId('theory-topic-body').locator('[data-topic]')).toHaveText(['«Κλίμακα»']);
  await expect(shown.getByTestId('accidentals-table').locator('tbody th')).toHaveText([
    '2 μόρια',
    '4 μόρια',
    '6 μόρια',
    '8 μόρια',
    '10 μόρια',
  ]);
  await expect(shown.getByTestId('accidentals-lasting')).toHaveCount(2);

  // The ink of each sign, as the font draws it, with what it lacks: nothing is cut by the edge of the box.
  await page.evaluate(() => document.fonts.ready);
  const outside = await shown.locator('app-accidentals svg').evaluateAll((signs) =>
    signs.flatMap((svg) => {
      const [x, y, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = "1000px 'Noto Sans Byzantine Music'";
      const text = svg.querySelector('text')!.textContent!;
      const ink = context.measureText(text);
      const boxes = [
        [
          -ink.actualBoundingBoxLeft,
          -ink.actualBoundingBoxAscent,
          ink.actualBoundingBoxRight,
          ink.actualBoundingBoxDescent,
        ],
        ...[...svg.querySelectorAll('path')].map((path) => {
          const box = path.getBBox();
          return [box.x, box.y, box.x + box.width, box.y + box.height];
        }),
      ];
      const inside = boxes.every(
        ([left, top, right, bottom]) => left >= x && top >= y && right <= x + width && bottom <= y + height,
      );
      return inside ? [] : [{ text, boxes }];
    }),
  );
  expect(outside).toEqual([]);
  await expect(shown.locator('app-accidentals svg')).toHaveCount(12);
});

test('«Φθορές» is a page of the menu, with its thirteen signs whole and as wide as their ink (1amndjnwyan)', async ({
  page,
}) => {
  await openHome(page);
  await page.getByTestId('home-search').click();
  const search = page.getByTestId('pages-menu-search');
  await search.click();
  await search.fill('εναρμονια φθορα');
  await expect(page.locator('.pages-menu__row')).toHaveText(['Φθορές']);
  await page.getByTestId('pages-menu-row-phthores').click();
  const shown = page.locator('app-theory-topic').last();
  await expect(shown.getByTestId('theory-topic-title')).toHaveText('Φθορές');
  await expect(shown.getByTestId('theory-topic-body').locator('[data-topic]')).toHaveText([
    '«Μαρτυρίες των φθόγγων»',
    'Ζυγός',
    'Κλιτόν',
    'Σπάθη',
  ]);
  await expect(shown.locator('app-phthora-sign svg')).toHaveCount(13);

  await page.evaluate(() => document.fonts.ready);
  const off = await shown.locator('app-phthora-sign svg').evaluateAll((signs) =>
    signs.flatMap((svg) => {
      const [x, y, width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
      const context = document.createElement('canvas').getContext('2d')!;
      context.font = "1000px 'Noto Sans Byzantine Music'";
      const ink = context.measureText(svg.querySelector('text')!.textContent!);
      const [left, right] = [-ink.actualBoundingBoxLeft - x, x + width - ink.actualBoundingBoxRight];
      const whole = -ink.actualBoundingBoxAscent >= y && ink.actualBoundingBoxDescent <= y + height;
      // The same air on both sides, so that a sign over a name stands in its middle.
      return whole && left > 0 && Math.abs(left - right) <= 2
        ? []
        : [{ box: svg.getAttribute('viewBox'), left, right }];
    }),
  );
  expect(off).toEqual([]);

  // Back from «Χρόες», which it opens and which opens it.
  await shown.locator('[data-topic="chroai"]').first().click();
  const chroai = page.locator('app-theory-topic').last();
  await expect(chroai.getByTestId('theory-topic-title')).toHaveText('Χρόες: Ζυγός, Κλιτόν, Σπάθη');
  await chroai.locator('[data-topic="phthores"]').click();
  await expect(page.locator('app-theory-topic').last().getByTestId('theory-topic-title')).toHaveText('Φθορές');

  // And from the testimonies, the same way (07.4).
  await page.locator('app-theory-topic').last().locator('[data-topic="testimonies"]').click();
  const testimonies = page.locator('app-theory-topic').last();
  await expect(testimonies.getByTestId('theory-topic-title')).toHaveText('Μαρτυρίες των φθόγγων');
  await testimonies.locator('[data-topic="phthores"]').click();
  await expect(page.locator('app-theory-topic').last().getByTestId('theory-topic-title')).toHaveText('Φθορές');
});

test('«Πεντάχορδο ή τροχός» draws the two systems side by side and plays each, until the page is left (1amndjnwybb)', async ({
  page,
}) => {
  // What the app tells its tone worklet, in order.
  await page.addInitScript(() => {
    const sent: string[] = [];
    Object.assign(window, { sentTones: sent });
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (this: MessagePort, message: { type?: string }, ...rest: unknown[]) {
      if (message?.type === 'start' || message?.type === 'stop') sent.push(message.type);
      return post.call(this, message, ...(rest as []));
    };
  });
  const tones = () => page.evaluate(() => [...(window as unknown as { sentTones: string[] }).sentTones]);
  await page.setViewportSize({ width: 320, height: 700 });
  await openHome(page, { app_font_step: '100' });
  await page.goto('/theory/pentachord_trochos');
  const shown = page.locator('app-theory-topic').first();
  const card = shown.locator('app-systems');
  await expect(card.getByTestId('systems-trochos-label')).toHaveCount(13);
  await page.evaluate(() => document.fonts.ready);
  // On the narrowest phone with the largest letters: every word inside the drawing, no two on each other, no overflow.
  const drawing = await card.getByTestId('systems-drawing').evaluate((svg) => {
    const box = svg.getBoundingClientRect();
    const words = [...svg.querySelectorAll('text')].map((text) => text.getBoundingClientRect());
    const inside = (r: DOMRect) =>
      r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
    const meet = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    return {
      outside: words.filter((r) => !inside(r)).length,
      meeting: words.flatMap((a, i) => words.slice(i + 1).filter((b) => meet(a, b))).length,
    };
  });
  expect(drawing).toEqual({ outside: 0, meeting: 0 });
  expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

  const trochos = card.getByTestId('systems-listen-trochos');
  const diapason = card.getByTestId('systems-listen-diapason');
  await trochos.scrollIntoViewIfNeeded();
  const place = await trochos.boundingBox();
  await trochos.click();
  await expect(trochos).toHaveText('Σταμάτα');
  // The button stays under the finger, so a second tap stops what the first began.
  expect(await trochos.boundingBox()).toEqual(place);
  await expect(card.getByTestId('systems-sounding')).toHaveCount(1);
  await diapason.click();
  await expect(trochos).toHaveText('Άκου τον τροχό');
  await expect(diapason).toHaveText('Σταμάτα');
  await expect(card.getByTestId('systems-sounding')).toHaveCount(1);

  // A link opens the next page over this one, which stays alive under it: nothing more sounds, and it is at rest on return.
  await shown.getByTestId('theory-topic-body').locator('[data-topic=octave_diapason]').first().click();
  const next = page.locator('app-theory-topic').last();
  await expect(next.getByTestId('theory-topic-title')).toHaveText('Σύστημα διαπασών');
  await expect(shown).toHaveClass(/ion-page-hidden/);
  const heard = await tones();
  expect(heard).toContain('start');
  await page.waitForTimeout(1000);
  expect(await tones()).toEqual(heard);
  await next.getByTestId('theory-topic-back').click();
  await expect(diapason).toHaveText('Άκου τη διαπασών');
  await expect(card.getByTestId('systems-sounding')).toHaveCount(0);
});

test('a double tap on the search opens one menu', async ({ page }) => {
  await openHome(page);
  await page.getByTestId('home-search').dblclick();
  await expect(page.locator('.pages-menu__row').first()).toBeVisible();
  await expect(page.locator('ion-modal')).toHaveCount(1);
});

// The native `TextView`s of the topic card keep Android's font padding: one line is 1.4 em tall, as measured on the
// phone (ClickUp 1amndjntq9h); a plain 1.2 em line left the card about 8 dp lower.
test('a theory page’s breadcrumb and title are as tall as the native TextViews', async ({ page }) => {
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/theory/scale');
  for (const [selector, size] of [
    ['.theory-topic__breadcrumb', 12],
    ['.theory-topic__title', 28],
  ] as const) {
    const box = await page.locator(selector).boundingBox();
    expect(box?.height).toBeCloseTo(size * 1.4, 0);
  }
});

test('left open over Saturday noon and midnight, the home moves to the new tone', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 26, 11, 30) });
  await openHome(page);
  const tone = page.getByTestId('home-weekly-tone');
  await expect(tone).toContainText('Αυτή την εβδομάδα: Δ’ Ήχος');
  await expect(tone).not.toContainText('Από τον εσπερινό απόψε');

  await page.clock.runFor('00:31:00');
  await expect(tone).toContainText('Από τον εσπερινό απόψε: Πλάγιος του Α’');

  await page.clock.runFor('12:00:00');
  await expect(tone).toContainText('Αυτή την εβδομάδα: Πλάγιος του Α’');
  await expect(tone).not.toContainText('Από τον εσπερινό απόψε');
});
