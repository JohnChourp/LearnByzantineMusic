import { type Page, expect, test } from '@playwright/test';

import { expectFingerWide } from './finger';

// The lessons of subtask 07 (ClickUp 1amndjntq9b), against the native `PhthongsNamesScreen`, `TestimoniesScreen`,
// `QualityScreen` (PR 2), `AscentsScreen`, `DescentsScreen` and `ClimbingCompositionsScreen` (PR 3), `TimeScreen` and
// `DuotrioquatroScreen` (PR 4).
const PREFIX = 'CapacitorStorage.';

async function seed(page: Page): Promise<void> {
  await page.addInitScript((prefix) => {
    localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
  }, PREFIX);
}

test('«Ονόματα Φθόγγων» opens from its tile, counts as done, and its octave and staircase answer a tap', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-phthongs_names').click();
  const lesson = page.locator('app-phthongs-names');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Ονόματα Φθόγγων');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}learning_completed_step_ids`)).toContain(
    'phthongs_names',
  );

  // Α → Πα … Η → Νη.
  await expect(lesson.locator('.origin__chip')).toHaveCount(7);
  await expect(lesson.locator('.origin__chip').first()).toContainText('Α');
  await expect(lesson.locator('.origin__chip').first()).toContainText('Πα');

  // Eight steps of the octave, Νη first and again last; one chosen at a time.
  const octave = lesson.getByTestId('phthongs-octave').locator('button');
  await expect(octave).toHaveCount(8);
  await expect(octave.first()).toHaveAttribute('aria-pressed', 'true');
  await octave.nth(3).click();
  await expect(octave.nth(3)).toHaveAttribute('aria-pressed', 'true');
  await expect(octave.first()).toHaveAttribute('aria-pressed', 'false');

  // A tread jumps to its phthong; playing climbs from there, and pausing stops it.
  const tread = (position: number) => lesson.locator(`.staircase__tread[data-position="${position}"]`);
  await expect(lesson.locator('.staircase__tread')).toHaveCount(8);
  await tread(6).click();
  await expect(tread(6)).toHaveAttribute('aria-pressed', 'true');
  await lesson.getByTestId('staircase-play').click();
  await expect(tread(7)).toHaveAttribute('aria-pressed', 'true');
  await expect(lesson.getByTestId('staircase-direction')).toHaveText('Κατεβαίνοντας');
  await lesson.getByTestId('staircase-play').click();
  await expect(lesson.getByTestId('staircase-play')).toHaveAttribute('aria-label', 'Αναπαραγωγή');

  await lesson.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('«Μαρτυρίες»: the fifteen signs in three rows; each row opens and closes its own card, and the page stays still', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/lessons/testimonies');
  const lesson = page.locator('app-testimonies');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Μαρτυρίες');
  for (const [position, name, signs] of [
    ['ypati', 'Υπάτη', 2],
    ['mesi', 'Μέση', 7],
    ['niti', 'Νήτη', 6],
  ] as const) {
    await expect(lesson.getByRole('group', { name, exact: true })).toHaveAttribute(
      'data-testid',
      `testimonies-${position}`,
    );
    await expect(lesson.getByTestId(`testimonies-${position}`).locator('button')).toHaveCount(signs);
  }

  // Πα: four modes start there (1881 Committee; 1amndjnwyb3, 49).
  // A long press on the sign is the button's, not the WebView's own on an image.
  const pa = lesson.getByTestId('testimony-mesi-PA');
  const detail = lesson.getByTestId('testimony-detail-mesi');
  await expect(pa.locator('img')).toHaveCSS('pointer-events', 'none');
  await pa.click();
  await expect(pa).toHaveAttribute('aria-pressed', 'true');
  await expect(detail.getByRole('heading')).toHaveText('Πα · Μέση');
  await expect(detail.getByTestId('testimony-mode')).toHaveText([
    /Α’ Ήχος/,
    /Δ’ Ήχος.*στιχηραρικά/,
    /Πλάγιος του Α’/,
    /Πλάγιος του Β’.*δικό του σημάδι/,
  ]);

  // No mode starts on the Πα of the Νήτη: its card, under its own row, says what the sign is. The card of the Μέση stays
  // open, so the tapped sign does not move under the finger.
  const high = lesson.getByTestId('testimony-niti-PA');
  // Fully open first: until then it still pushes the rows under it down.
  await expect
    .poll(() => lesson.locator('.detail--open').evaluate((card) => card.getAnimations().length), { timeout: 5000 })
    .toBe(0);
  await high.scrollIntoViewIfNeeded();
  const place = (await high.boundingBox())!.y;
  await high.click();
  const highDetail = lesson.getByTestId('testimony-detail-niti');
  await expect(highDetail).toContainText('Μαρτυρία του φθόγγου Πα, στη θέση Νήτη.');
  await expect(highDetail.getByTestId('testimony-mode')).toHaveCount(0);
  await expect(lesson.locator('.detail--open')).toHaveCount(2);
  await expect(pa).toHaveAttribute('aria-pressed', 'true');
  expect((await high.boundingBox())!.y).toBe(place);

  await high.click();
  await pa.click();
  await expect(lesson.locator('.detail--open')).toHaveCount(0);
  await expect(lesson.locator('.detail[aria-hidden="true"]')).toHaveCount(3);

  // The testimonies of the other genera (§§ 46 to 48): eleven, two of them the page's own pictures, each in its tile.
  const genera = lesson.getByTestId('genera');
  await expect(genera.getByTestId('genus-second').locator('figcaption')).toHaveText(['Νη', 'Γα', 'Δι', 'Νη΄']);
  await expect(genera.getByTestId('genus-plagal_second').locator('figcaption')).toHaveText(['Πα', 'Δι']);
  await expect(genera.getByTestId('genus-enharmonic').locator('figcaption')).toHaveText([
    'Ζω',
    'Νη',
    'Βου',
    'Γα',
    'Ζω΄',
  ]);
  await expect(genera.locator('img')).toHaveCount(2);
  await expect(genera.getByRole('img', { name: 'Μαρτυρία του φθόγγου Ζω, στη θέση Νήτη. Εναρμόνιο.' })).toHaveCount(1);
  const uncut = await genera.locator('.signs__tile').evaluateAll((tiles) =>
    tiles.map((tile) => {
      const [around, sign] = [tile, tile.querySelector('svg, img')!].map((element) => element.getBoundingClientRect());
      return (
        sign.left >= around.left && sign.right <= around.right && sign.top >= around.top && sign.bottom <= around.bottom
      );
    }),
  );
  expect(uncut).toEqual(Array(11).fill(true));

  // The signs at the start of a hymn (1881 Committee, §§ 57 to 112): fourteen, four of them the page's own pictures.
  const openings = lesson.getByTestId('openings');
  await expect(openings.getByRole('heading', { level: 3 })).toHaveCount(8);
  await expect(openings.getByTestId('opening')).toHaveCount(14);
  await expect(openings.locator('img')).toHaveCount(4);
  await expect(openings.getByRole('img', { name: 'Αρκτική μαρτυρία: Βαρύς.' })).toHaveCount(3);
  await expect(openings.getByTestId('openings-varys').locator('figcaption')).toHaveText([
    'Από τον Γα',
    'Από τον Ζω',
    'Διατονικός, από τον Ζω',
  ]);
  await expect(openings.locator('.sign__music').first()).toHaveCSS('font-family', /Noto Sans Byzantine Music/);
  // A phone draws the names of the φθόγγοι in its own letters: wider ones are not cut, and stay in their tile.
  await page.evaluate(() => document.documentElement.style.setProperty('--ion-font-family', 'Verdana'));
  const names = openings.locator('.signs__tile text:not(.sign__music)');
  await expect(names).toHaveText(['Πα', 'Κε', 'Πα', 'Πα', 'Γα', 'Νη']);
  const room = await names.evaluateAll((texts) =>
    texts.map((text) => ({
      drawing: getComputedStyle(text.closest('svg')!).overflow,
      inside: text.getBoundingClientRect().right < text.closest('.signs__tile')!.getBoundingClientRect().right,
    })),
  );
  expect(room).toEqual(Array(6).fill({ drawing: 'visible', inside: true }));

  // Opened first, back goes to the home.
  await lesson.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-search')).toBeVisible();
});

test('«Ποιότητος» has the eight signs, their highlighted glyphs, and a replay where there is something to replay', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/lessons/quality');
  const lesson = page.locator('app-quality');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Ποιότητος');
  await expect(lesson.getByTestId('quality-taxonomy').locator('li')).toHaveCount(8);
  await expect(lesson.locator('[data-testid^="quality-sign-"]')).toHaveCount(8);
  // The six of the 1881 Committee first, and the note on the one it does not have (1amndjnwyb3, 32).
  await expect(lesson.getByTestId('quality-taxonomy').locator('li').nth(7)).toContainText('Υφέν');
  await expect(lesson.getByTestId('quality-sign-YFEN')).toContainText('Η Επιτροπή του 1881 δεν το έχει στα έξι');
  // The book's own example of the ομαλόν, and what the σύνδεσμος joins (§ 31 and § 33; 1amndjnwyc4).
  await expect(lesson.getByTestId('quality-sign-OMALON')).toContainText('Παράδειγμα της Επιτροπής του 1881');
  await expect(lesson.getByTestId('quality-sign-SYNDESMOS')).toContainText('Κάτω από ολίγον με τρεις απλές');

  // The υφέν: its glyph named for a screen reader and tinted, an «=» and a replay.
  const yfen = lesson.getByTestId('quality-sign-YFEN');
  await expect(yfen.locator('h2')).toHaveText('Υφέν');
  await expect(yfen.getByRole('img', { name: 'Σημάδι ποιότητος: Υφέν' })).toBeVisible();
  await expect(yfen.locator('.neume-stack__glyph--highlight').first()).toBeVisible();
  await expect(yfen.getByTestId('quality-equals')).toHaveCount(2);
  // The reveal runs again on a fresh diagram: the marked «=» is replaced, by the card's replay and by a tap on the row.
  const equals = yfen.getByTestId('quality-equals').first();
  const mark = () => equals.evaluate((el) => el.setAttribute('data-old', ''));
  await mark();
  await yfen.getByTestId('quality-replay').click();
  await expect(equals).not.toHaveAttribute('data-old');
  await mark();
  await yfen.locator('.example[role="button"]').first().press('Space');
  await expect(equals).not.toHaveAttribute('data-old');

  // The ψηφιστόν reads as it is written: nothing to replay.
  await expect(lesson.getByTestId('quality-sign-PSIFISTON').getByTestId('quality-replay')).toHaveCount(0);
  await expect(lesson.getByTestId('quality-sign-VAREIA').getByTestId('quality-tone')).toHaveText(['Σωστά', 'Πρόσεξε']);
  await expect(lesson.getByTestId('quality-nasal-hint')).toHaveCount(1);
  await expect(lesson.getByTestId('quality-sign-ENDOFONON').getByTestId('quality-nasal-hint')).toBeVisible();
});

test('«Ανιόντες» opens from its tile; the ladder climbs by the picked character, and each leap shows its forms', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-ascents').click();
  const lesson = page.locator('app-intervals');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Ανιόντες');
  expect(await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}learning_completed_step_ids`)).toContain(
    'ascents',
  );

  // The Ολίγον first: +1.
  const characters = lesson.getByTestId('interval-characters').locator('button');
  await expect(characters).toHaveText(['Ίσον', 'Ολίγον', 'Πεταστή', 'Κεντήματα', 'Κέντημα', 'Υψηλή']);
  await expect(characters.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(lesson.getByTestId('interval-caption')).toHaveText('Το «Ολίγον» ανεβάζει τη φωνή κατά +1 φωνή.');

  // The Υψηλή lifts the marker four rungs; the Ίσον keeps the same φωνή.
  await characters.nth(5).click();
  await expect(lesson.getByTestId('interval-caption')).toHaveText('Το «Υψηλή» ανεβάζει τη φωνή κατά +4 φωνές.');
  await expect(lesson.locator('.ladder__label--lit')).toHaveCount(5);
  await expect(lesson.getByTestId('interval-marker')).toHaveAttribute('style', /--at: 185px/);
  await characters.nth(0).click();
  await expect(lesson.getByTestId('interval-caption')).toHaveText('Το «Ίσον» κρατάει την ίδια φωνή.');
  await expect(lesson.locator('.ladder__label--lit')).toHaveCount(1);

  // Six simple characters, the Ίσον with a 0 badge.
  await expect(lesson.locator('.simple__badge')).toHaveText(['0', '+1', '+1', '+1', '+2', '+4']);
  await expect(lesson.getByRole('img', { name: 'Νεύμα: Υψηλή' })).toBeVisible();

  // +2 has three forms, the others two, each named for a screen reader.
  const leaps = lesson.getByTestId('interval-leaps').locator('button');
  await expect(leaps).toHaveCount(14);
  await expect(lesson.getByTestId('interval-leap-form')).toHaveCount(3);
  await leaps.nth(13).click();
  await expect(lesson.getByTestId('interval-leap-value')).toHaveText('+15 φωνές');
  await expect(lesson.getByTestId('interval-leap-form')).toHaveCount(2);
  await expect(lesson.locator('.leaps__base')).toHaveText(['με Ολίγον', 'με Πεταστή']);
  await expect(lesson.getByRole('img', { name: 'Νεύματα για ανάβαση +15 φωνές' })).toHaveCount(2);
});

test('«Κατιόντες» drops from the start, and each fall has one form', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/descents');
  const lesson = page.locator('app-intervals');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Κατιόντες');
  await expect(lesson.locator('.ladder__label').first()).toHaveText('Αφετηρία');
  await expect(lesson.getByTestId('interval-caption')).toHaveText('Το «Απόστροφος» κατεβάζει τη φωνή κατά -1 φωνή.');

  await lesson.getByTestId('interval-characters').locator('button').nth(3).click();
  await expect(lesson.getByTestId('interval-caption')).toHaveText('Το «Χαμηλή» κατεβάζει τη φωνή κατά -4 φωνές.');
  await expect(lesson.locator('.ladder__label--lit')).toHaveCount(5);
  await expect(lesson.locator('.simple__badge')).toHaveText(['-1', '-2', '-2', '-4']);

  const leaps = lesson.getByTestId('interval-leaps').locator('button');
  await expect(leaps).toHaveCount(14);
  await leaps.nth(13).click();
  await expect(lesson.getByTestId('interval-leap-value')).toHaveText('-15 φωνές');
  await expect(lesson.getByTestId('interval-leap-form')).toHaveCount(1);
  await expect(lesson.getByRole('img', { name: 'Νεύματα για κατάβαση -15 φωνές' })).toBeVisible();

  // The falls of one φωνή after the other, each opening into its απόστροφοι (§ 19, p. 37; 1amndjnwyc1).
  const stepwise = lesson.getByTestId('interval-stepwise');
  await expect(stepwise.getByTestId('climbing-row')).toHaveCount(5);
  await expect(stepwise.getByTestId('climbing-row').nth(4)).toContainText('Δύο υπορροές: τέσσερις φωνές κάτω');
});

test('«Συνθέσεις ανάβασης»: the legend, the compositions that open into their neumes, and the δίγοργον in thirds', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/lessons/climbing-compositions');
  const lesson = page.locator('app-climbing');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Συνθέσεις ανάβασης');
  await expect(lesson.getByTestId('climbing-legend').locator('li')).toHaveCount(13);
  await expect(lesson.getByRole('img', { name: 'Νεύμα: Δίγοργον' })).toBeVisible();
  await expect(lesson.getByTestId('climbing-simple').getByTestId('climbing-row')).toHaveCount(5);
  // The rest of the table of § 19 of the 1881 Committee (1amndjnwyc2).
  await expect(lesson.getByTestId('climbing-leaps').getByTestId('climbing-row')).toHaveCount(4);
  await expect(lesson.getByTestId('climbing-over').getByTestId('climbing-row')).toHaveCount(7);
  await expect(lesson.getByTestId('climbing-over')).toContainText('Η πεταστή κρατά όμως την ποιότητά της.');
  await expect(lesson.getByTestId('climbing-gorgo').getByTestId('climbing-row')).toHaveCount(5);
  await expect(lesson.getByTestId('climbing-digorgo').getByTestId('climbing-row')).toHaveCount(1);
  await expect(lesson.getByTestId('climbing-timing').locator('.timing__chip')).toHaveText(['⅓', '⅔', '⅓', '⅓', '⅓']);

  // The reveal runs again on a fresh diagram: by the section's replay and by a key on the row.
  const gorgo = lesson.getByTestId('climbing-gorgo');
  const equals = gorgo.getByTestId('climbing-equals').first();
  const mark = () => equals.evaluate((el) => el.setAttribute('data-old', ''));
  await mark();
  await gorgo.getByTestId('climbing-replay').click();
  await expect(equals).not.toHaveAttribute('data-old');
  await mark();
  await gorgo.getByTestId('climbing-row').first().press('Enter');
  await expect(equals).not.toHaveAttribute('data-old');
});

test('«Χαρακτήρες Χρόνου» opens from its tile; every example plays, lights its notes and stops', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-time').click();
  const lesson = page.locator('app-time');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Χαρακτήρες Χρόνου');
  await expect(lesson.getByTestId('time-intro').getByTestId('time-symbol-row')).toHaveCount(4);
  // Where the two signs go (1881 Committee, § 21).
  await expect(lesson.getByTestId('time-intro').getByTestId('time-placement').locator('p')).toHaveText([
    /^Η απλή μπαίνει κάτω από όλους τους χαρακτήρες ποσότητος, εκτός από τα κεντήματα\./,
    /^Το κλάσμα μπαίνει σε όλους τους χαρακτήρες ποσότητος, εκτός από την υπορροή και τα κεντήματα\.$/,
  ]);
  await expect(lesson.getByTestId('time-pauses').getByTestId('time-symbol-row')).toHaveCount(3);
  await expect(lesson.getByTestId('time-card')).toHaveCount(10);
  await expect(lesson.getByTestId('time-equation')).toHaveCount(13);
  await expect(lesson.getByRole('img', { name: 'Νεύμα: Κλάσμα' })).toBeVisible();

  // Γοργόν: ½ ½ = 1 χρόνο. «Άκου» turns into «Σταμάτα», lights the sounding note, and ends on its own.
  const gorgo = lesson.getByTestId('time-card').first();
  await expect(gorgo.locator('.chip')).toHaveText(['½', '½', '1 χρόνο']);
  const listen = gorgo.getByTestId('time-listen');
  await listen.click();
  await expect(listen).toHaveAttribute('aria-pressed', 'true');
  await expect(listen).toContainText('Σταμάτα');
  await expect(gorgo.locator('.tile--lit')).toHaveCount(1);
  await expect(listen).toContainText('Άκου', { timeout: 5000 });
  await expect(gorgo.locator('.tile--lit')).toHaveCount(0);

  // One example at a time: a row's «Άκου» stops the equation, and «Σταμάτα» stops the row.
  await listen.click();
  const klasma = lesson.getByTestId('time-row-listen').first();
  await klasma.click();
  await expect(listen).toHaveAttribute('aria-pressed', 'false');
  await expect(klasma).toHaveAttribute('aria-label', 'Σταμάτα');
  await klasma.click();
  await expect(klasma).toHaveAttribute('aria-label', /^Άκου: /);

  // Σταυρός, the last example: the note keeps half its χρόνος, the sign lights up while the other half is silent.
  const stavros = lesson.getByTestId('time-card').last();
  await expect(stavros.getByRole('heading')).toHaveText('Σταυρός');
  await expect(stavros.locator('.chip')).toHaveText(['½', '½ παύση', '1 χρόνο']);
  await stavros.getByTestId('time-listen-slow').click();
  await expect(stavros.getByTestId('time-term').nth(0)).toHaveClass(/tile--lit/);
  await expect(stavros.getByTestId('time-term').nth(1)).toHaveClass(/tile--lit/, { timeout: 5000 });
  await expect(stavros.locator('.tile--lit')).toHaveCount(0, { timeout: 5000 });

  // The five αγωγές of the Committee, with the numbers of § 10.
  await expect(lesson.getByRole('table', { name: 'Αγωγή' })).toBeVisible();
  await expect(lesson.getByTestId('time-agogi').locator('tbody tr')).toHaveText([
    /Βραδεία\s*56 ως 80/,
    /Μέση\s*80 ως 100/,
    /Μετρία\s*100 ως 168/,
    /Ταχεία\s*168 ως 208/,
    /Χύμα\s*208 ως το διπλάσιο της ταχείας/,
  ]);
});

test('«Δίσημος, Τρίσημος, Τετράσημος»: the metronome counts the chosen grouping and keeps its switches', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-duotrioquatro').click();
  const lesson = page.locator('app-duotrioquatro');
  await expect(lesson.getByTestId('lesson-title')).toHaveText('Δίσημος, Τρίσημος, Τετράσημος');
  await expect(lesson.getByTestId('duotrio-concept').locator('.legend__badge')).toHaveCount(3);
  await expect(lesson.getByTestId('duotrio-groupings').getByRole('img')).toHaveCount(3);

  // Δίσημος first, two cells; Τρίσημος makes three, with the θέση lit.
  await expect(lesson.getByTestId('beat-cell')).toHaveCount(2);
  await lesson.getByTestId('duotrio-grouping').nth(1).click();
  await expect(lesson.getByTestId('beat-cell')).toHaveCount(3);
  await expect(lesson.getByTestId('beat-counter')).toHaveText('Χρόνος 1 από 3');
  await expect(lesson.getByTestId('beat-tempo')).toHaveText('Ταχύτητα: 80 χτύποι/λεπτό');
  await expect(lesson.getByTestId('agogi-line')).toHaveText('Αγωγή: βραδεία ή μέση');

  // Playing, it counts on; a tap on a cell stops it on that χρόνος.
  await lesson.getByTestId('beat-play').click();
  await expect(lesson.getByTestId('beat-play')).toHaveAttribute('aria-label', 'Παύση');
  await expect(lesson.getByTestId('beat-counter')).toHaveText('Χρόνος 2 από 3', { timeout: 5000 });
  await lesson.getByTestId('beat-cell').nth(2).click();
  await expect(lesson.getByTestId('beat-play')).toHaveAttribute('aria-label', 'Αναπαραγωγή');
  await expect(lesson.getByTestId('beat-counter')).toHaveText('Χρόνος 3 από 3');

  // «Πόδι» is kept under the native name.
  await lesson.getByTestId('beat-foot').click();
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), `${PREFIX}metronome_foot_mode`))
    .toBe('true');
});

test('the lesson controls are a finger wide', async ({ page }) => {
  await seed(page);
  // In the smallest letters, where a control as wide as its word is at its narrowest.
  await page.addInitScript((prefix) => localStorage.setItem(`${prefix}app_font_step`, '20'), PREFIX);
  for (const [path, selector] of [
    ['/lessons/phthongs-names', 'app-phthongs-names button'],
    ['/lessons/testimonies', 'app-testimonies .column, app-testimonies [data-testid="lesson-back"]'],
    ['/lessons/quality', 'app-quality button'],
    ['/lessons/ascents', 'app-intervals button'],
    ['/lessons/descents', 'app-intervals button'],
    ['/lessons/climbing-compositions', 'app-climbing button'],
    ['/lessons/time', 'app-time button'],
    ['/lessons/duotrioquatro', 'app-duotrioquatro button'],
  ] as const) {
    await page.goto(path);
    await expectFingerWide(page.locator(selector), path);
  }
});

// The short shade of a pressed control, as natively (ClickUp 1amndjntq9h).
for (const [path, ids] of [
  ['testimonies', ['testimony-mesi-PA']],
  ['time', ['time-row-listen', 'time-listen', 'time-listen-slow']],
] as const) {
  test(`the pressed controls of /lessons/${path} show a ripple`, async ({ page }) => {
    await seed(page);
    await page.goto(`/lessons/${path}`);
    for (const id of ids) {
      const button = page.locator(`app-${path}`).getByTestId(id).first();
      await button.scrollIntoViewIfNeeded();
      const box = (await button.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect
        .poll(() =>
          button
            .locator('ion-ripple-effect')
            .evaluate((element) => element.shadowRoot!.querySelectorAll('.ripple-effect').length),
        )
        .toBe(1);
      await page.mouse.up();
    }
  });
}

/**
 * The words and the buttons of the page on screen that pass the inside of their own card by more than 6 px, each with how
 * far. A row that scrolls sideways is meant to, a drawing's letters have empty room around them, and the picked step of
 * the staircase stands out by 4.
 */
function wordsPastTheirCard(): string[] {
  const past: string[] = [];
  const cards = document.querySelectorAll(
    '.ion-page:not(.ion-page-hidden) :is(.lesson-card, .detail--open .detail__card)',
  );
  if (cards.length === 0) return ['no card on the page'];
  for (const card of cards) {
    const style = getComputedStyle(card);
    const box = card.getBoundingClientRect();
    const left = box.left + parseFloat(style.paddingLeft);
    const right = box.right - parseFloat(style.paddingRight);
    for (const element of card.querySelectorAll('*')) {
      const button = element.matches('button');
      const words = [...element.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim(),
      );
      if ((!button && !words) || element.closest('svg, .lesson-scroll-row, .detail:not(.detail--open)')) continue;
      const range = document.createRange();
      range.selectNodeContents(element);
      const at = (button ? element : range).getBoundingClientRect();
      const by = Math.round(Math.max(at.right - right, left - at.left));
      if (at.width > 0 && by > 6) past.push(`${element.textContent!.trim() || element.ariaLabel} +${by}`);
    }
  }
  return past;
}

// The four places that passed it: the «Άκου» of «Χαρακτήρες Χρόνου», by 49 px, the card of a testimony, by 59 in English,
// «Τετράσημος», and «Composition» on the quality page (ClickUp 1amndjnwyc3).
for (const language of ['el', 'en']) {
  test(`on the narrowest phone with the largest letters every word stays in its card (${language})`, async ({
    page,
  }) => {
    await seed(page);
    await page.addInitScript(
      ([prefix, code]) => {
        localStorage.setItem(`${prefix}app_font_step`, '100');
        localStorage.setItem(`${prefix}app_language_code`, code);
      },
      [PREFIX, language],
    );
    await page.setViewportSize({ width: 320, height: 700 });
    for (const [name, host] of [
      ['phthongs-names', 'app-phthongs-names'],
      ['quality', 'app-quality'],
      ['ascents', 'app-intervals'],
      ['descents', 'app-intervals'],
      ['climbing-compositions', 'app-climbing'],
      ['time', 'app-time'],
      ['duotrioquatro', 'app-duotrioquatro'],
      ['testimonies', 'app-testimonies'],
    ]) {
      await page.goto(`/lessons/${name}`);
      await expect(page.locator(host).getByTestId('theory-source-line')).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(wordsPastTheirCard), name).toEqual([]);
    }
    // Every testimony that opens its card, one position after the other.
    await expect(page.locator('app-testimonies .columns')).toHaveCount(3);
    for (const row of await page.locator('app-testimonies .columns').all()) {
      for (const column of await row.locator('.column').all()) {
        await column.click();
        await expect(column).toHaveAttribute('aria-pressed', 'true');
        expect(await page.evaluate(wordsPastTheirCard), (await column.textContent())!.trim()).toEqual([]);
      }
    }
  });
}

// The sign is drawn in a dark red that no theme changes: on a dark paper it was hardly there (ClickUp 1amndjnwyc3).
for (const theme of ['light', 'dark', 'high_contrast']) {
  test(`the picked testimony stands on a light paper in the ${theme} theme`, async ({ page }) => {
    await seed(page);
    await page.addInitScript(
      ([prefix, mode]) => localStorage.setItem(`${prefix}app_theme_mode`, mode),
      [PREFIX, theme],
    );
    await page.goto('/lessons/testimonies');
    const pa = page.locator('app-testimonies').getByTestId('testimony-mesi-PA');
    await expect(pa.locator('.tile')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await pa.click();
    await expect(pa).toHaveAttribute('aria-pressed', 'true');
    await expect(pa.locator('.tile')).toHaveCSS('background-color', 'rgb(247, 232, 211)');
  });
}
