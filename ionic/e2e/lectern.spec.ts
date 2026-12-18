import { type Locator, type Page, expect, test } from '@playwright/test';

import { openFromOutside } from './from-outside';

// «Ψηφιακό αναλόγιο» (ClickUp 1amndjntq9e), against the native `LecternActivity` and `LecternReaderActivity`. The
// browser has no picker and no PDF reader, so the page's plugin calls are answered here, as a phone's bridge would.
const PREFIX = 'CapacitorStorage.';
const LIBRARY_KEY = 'lbm_device.lectern_library';

interface Entry {
  uri: string;
  title: string;
  lastPageIndex: number;
  openedAt: number;
}

interface Phone {
  library?: Entry[];
  /** What the picker answers, in turn; null is a picker closed without a choice. */
  picks?: ({ uri: string; title: string | null } | null)[];
  /** The providers that give no lasting access. */
  notKept?: string[];
  /** Why a PDF does not open, by its uri. */
  failures?: Record<string, string>;
  pages?: number;
  /** The pages that cannot be drawn. */
  blank?: number[];
}

/** The calls of the plugin that reached the phone, as `method argument`. */
const calls = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { calls: string[] }).calls);

async function start(page: Page, phone: Phone = {}, path = '/lectern'): Promise<void> {
  await page.addInitScript(
    ([prefix, key, { library = [], picks = [], notKept = [], failures = {}, pages = 3, blank = [] }]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      if (library.length > 0 && !localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify({ schemaVersion: 1, entries: library }));
      }
      const log: string[] = [];
      const held = { render: null as Promise<void> | null };
      let opened = 0;
      const sheet = (index: number, width: number) =>
        `data:image/svg+xml,${encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round(width * 1.6)}"><text>${index}</text></svg>`,
        )}`;
      const answer = async (
        method: string,
        options: { uri?: string; document?: number; pageIndex?: number; width?: number } = {},
      ): Promise<object> => {
        if (method === 'set') {
          const { reading, keys } = options as { reading?: boolean; keys?: boolean };
          log.push(`window${reading ? ' reading' : ''}${keys ? ' keys' : ''}`);
          return {};
        }
        log.push(`${method} ${options.uri ?? options.pageIndex ?? options.document ?? ''}`.trim());
        if (method === 'pick') {
          const pick = picks.shift() ?? null;
          return pick === null ? { cancelled: true } : { cancelled: false, ...pick };
        }
        if (method === 'keep') return { kept: !notKept.includes(options.uri!) };
        if (method === 'open') {
          const failure = failures[options.uri!];
          return failure ? { failure } : { document: ++opened, pageCount: pages, sha256: 'a'.repeat(64) };
        }
        if (method !== 'render') return {};
        await held.render;
        return { path: blank.includes(options.pageIndex!) ? null : sheet(options.pageIndex!, options.width!) };
      };
      Object.assign(window, {
        calls: log,
        held,
        Capacitor: {
          PluginHeaders: [
            {
              name: 'LecternPdf',
              methods: ['pick', 'keep', 'release', 'open', 'render', 'close'].map((name) => ({
                name,
                rtype: 'promise',
              })),
            },
            {
              name: 'LecternWindow',
              methods: [
                { name: 'set', rtype: 'promise' },
                { name: 'addListener', rtype: 'callback' },
                { name: 'removeListener', rtype: 'callback' },
              ],
            },
          ],
          nativeCallback: (_: string, method: string, __: object, turn: (event: { by: number }) => void) => {
            if (method === 'addListener') Object.assign(window, { turn });
            return Promise.resolve('1');
          },
          nativePromise: (_: string, method: string, options: object) => answer(method, options),
        },
      });
    },
    [PREFIX, LIBRARY_KEY, phone] as const,
  );
  await page.goto(path);
}

function stored(page: Page): Promise<Entry[]> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).entries, LIBRARY_KEY);
}

const entry = (name: string, lastPageIndex = 0): Entry => ({
  uri: `content://${name}`,
  title: `${name}.pdf`,
  lastPageIndex,
  openedAt: 1,
});

test('a PDF picked goes into the library, opens, and reopens where it was left', async ({ page }) => {
  await start(page, { picks: [null, { uri: 'content://Δοξαστάριο', title: 'Δοξαστάριο.pdf' }] }, '/');
  await page.getByTestId('home-tile-lectern').click();
  const lectern = page.locator('app-lectern');
  await expect(lectern.getByTestId('lesson-title')).toHaveText('Ψηφιακό αναλόγιο');
  await expect(lectern.getByTestId('lectern-empty')).toContainText('Δεν έχεις ανοίξει ακόμη PDF');

  // A picker closed without a choice changes nothing, and the next one opens.
  await lectern.getByTestId('lectern-open').click();
  await expect.poll(() => calls(page)).toEqual(['pick']);
  await expect(lectern.getByTestId('lectern-empty')).toBeVisible();
  await lectern.getByTestId('lectern-open').click();

  const reader = page.locator('app-lectern-reader');
  await expect(reader.getByTestId('reader-title')).toHaveText('Δοξαστάριο.pdf');
  await expect(reader.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 1 από 3');
  await expect(reader.getByTestId('reader-page-of')).toHaveText('1 / 3');
  await expect(reader.getByTestId('reader-previous')).toBeDisabled();
  // As wide as the screen, and drawn at its own resolution.
  const [shown, drawn, screen] = await reader
    .getByTestId('reader-page')
    .evaluate((image: HTMLImageElement) => [image.clientWidth, image.naturalWidth, innerWidth * devicePixelRatio]);
  expect([shown, drawn]).toEqual([page.viewportSize()!.width, Math.round(screen)]);

  await reader.getByTestId('reader-next').click();
  await reader.getByTestId('reader-next').click();
  await expect(reader.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 3 από 3');
  await expect(reader.getByTestId('reader-next')).toBeDisabled();

  await reader.getByTestId('reader-back').click();
  await expect(lectern.getByTestId('lectern-row')).toHaveText(/Δοξαστάριο\.pdf\s+Σελίδα 3/);
  await expect.poll(() => calls(page)).toContain('close 1');
  expect((await stored(page)).map(({ uri, lastPageIndex }) => [uri, lastPageIndex])).toEqual([
    ['content://Δοξαστάριο', 2],
  ]);
  await lectern.getByTestId('lectern-row').click();
  await expect(reader.getByTestId('reader-page-of')).toHaveText('3 / 3');
});

test('the last opened comes first, and one taken off the list gives its access back', async ({ page }) => {
  await start(page, { library: [entry('Α'), entry('Β', 4)] });
  const lectern = page.locator('app-lectern');
  const rows = lectern.getByTestId('lectern-row');
  await expect(rows).toHaveText([/Α\.pdf/, /Β\.pdf\s+Σελίδα 5/]);
  await rows.nth(1).click();
  // A file with fewer pages than before opens on its last one.
  await expect(page.getByTestId('reader-page-of')).toHaveText('3 / 3');
  await page.getByTestId('reader-back').click();
  await expect(rows).toHaveText([/Β\.pdf/, /Α\.pdf/]);

  await lectern.getByRole('button', { name: 'Αφαίρεση του «Β.pdf» από τη λίστα' }).click();
  await expect(page.locator('ion-toast')).toContainText('Αφαιρέθηκε από τη λίστα');
  await expect(rows).toHaveText([/Α\.pdf/]);
  expect(await calls(page)).toContain('release content://Β');
  expect((await stored(page)).map(({ uri }) => uri)).toEqual(['content://Α']);
});

test('a PDF that the list cannot keep opens this time, and says so', async ({ page }) => {
  await start(page, { picks: [{ uri: 'content://cloud', title: null }], notKept: ['content://cloud'] });
  await page.getByTestId('lectern-open').click();
  await expect(page.locator('ion-toast')).toContainText('ανοίγει μόνο αυτή τη φορά');
  await expect(page.getByTestId('reader-title')).toHaveText('PDF χωρίς όνομα');
  await expect(page.getByTestId('reader-page')).toBeVisible();
  await page.getByTestId('reader-back').click();
  await expect(page.getByTestId('lectern-empty')).toBeVisible();
});

test('a PDF that does not open says why; one that is gone can leave the list from there', async ({ page }) => {
  await start(page, {
    library: [entry('gone'), entry('locked')],
    failures: { 'content://gone': 'NOT_FOUND', 'content://locked': 'PASSWORD_PROTECTED' },
  });
  const rows = page.locator('app-lectern').getByTestId('lectern-row');
  await rows.nth(1).click();
  await expect(page.getByTestId('reader-failure')).toContainText('προστατεύεται με κωδικό');
  await expect(page.getByTestId('reader-remove')).toHaveCount(0);
  await expect(page.getByTestId('reader-next')).toHaveCount(0);
  await page.getByTestId('reader-back').click();

  await rows.filter({ hasText: 'gone' }).click();
  await expect(page.getByTestId('reader-failure')).toContainText('Το PDF δεν βρέθηκε');
  // A list that cannot be stored keeps the PDF, and says so.
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Object.assign(window, { storeAgain: () => (Storage.prototype.setItem = setItem) });
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });
  await page.getByTestId('reader-remove').click();
  await expect(page.locator('ion-toast')).toContainText('Η αλλαγή δεν αποθηκεύτηκε');
  await expect(rows).toHaveCount(2);
  expect(await calls(page)).not.toContain('release content://gone');

  await page.evaluate(() => (window as unknown as { storeAgain: () => void }).storeAgain());
  await rows.filter({ hasText: 'gone' }).click();
  await page.getByTestId('reader-remove').click();
  await expect(rows).toHaveText([/locked/]);
});

test('pages turned past quickly are not drawn, and one that cannot be drawn says so', async ({ page }) => {
  await start(page, { library: [entry('Α')], pages: 12, blank: [9] });
  await page.getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();
  await expect.poll(() => calls(page)).toContain('render 1');

  const before = (await calls(page)).length;
  await page.evaluate(() => {
    const { held } = window as unknown as { held: { render: Promise<void> | null } };
    held.render = new Promise((resolve) => Object.assign(window, { letGo: resolve }));
  });
  for (let turn = 0; turn < 8; turn++) await page.getByTestId('reader-next').click();
  // The page before stays on the screen meanwhile.
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 1 από 12');
  await page.evaluate(() => (window as unknown as { letGo: () => void }).letGo());
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 9 από 12');
  await expect
    .poll(async () => (await calls(page)).slice(before))
    .toEqual(['render 1', 'render 8', 'render 9', 'render 7']);

  await page.getByTestId('reader-next').click();
  await expect(page.getByTestId('reader-page-failed')).toHaveText('Η σελίδα 10 δεν μπόρεσε να εμφανιστεί.');
  await page.getByTestId('reader-next').click();
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 11 από 12');
});

const pageOf = (page: Page) => page.getByTestId('reader-page-of');

/** A tap at [x], a share of the page's width. */
async function tap(page: Page, x: number): Promise<void> {
  const box = (await page.getByTestId('reader-paper').boundingBox())!;
  await page.getByTestId('reader-paper').click({ position: { x: box.width * x, y: 300 } });
}

async function drag(page: Page, by: { x: number; y: number }): Promise<void> {
  await page.mouse.move(200, 400);
  await page.mouse.down();
  await page.mouse.move(200 + by.x, 400 + by.y, { steps: 4 });
  await page.mouse.up();
}

test('the sides of the page turn it, the middle hides the bar, and a swipe turns it too', async ({ page }) => {
  await start(page, { library: [entry('Α')], pages: 5 });
  await page.getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();

  await tap(page, 0.9);
  await tap(page, 0.7);
  await expect(pageOf(page)).toHaveText('3 / 5');
  await tap(page, 0.1);
  await expect(pageOf(page)).toHaveText('2 / 5');

  await tap(page, 0.5);
  await expect(page.getByTestId('reader-back')).toHaveCount(0);
  await tap(page, 0.9);
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 3 από 5');
  // A screen reader still has its buttons.
  await page.getByRole('button', { name: 'Επόμενη σελίδα' }).press('Enter');
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 4 από 5');
  await page.getByRole('button', { name: 'Προηγούμενη σελίδα' }).press('Enter');
  await expect(page.getByTestId('reader-page')).toHaveAttribute('alt', 'Σελίδα 3 από 5');
  await tap(page, 0.5);
  await expect(pageOf(page)).toHaveText('3 / 5');

  // A swipe turns once, though it ends on the side of the page.
  await drag(page, { x: -150, y: 10 });
  await expect(pageOf(page)).toHaveText('4 / 5');
  await drag(page, { x: 150, y: 10 });
  await expect(pageOf(page)).toHaveText('3 / 5');
  // A short drag, and one that goes more up than sideways, turn nothing and hide nothing.
  await drag(page, { x: -40, y: 0 });
  await drag(page, { x: -70, y: -200 });
  await drag(page, { x: 100, y: 180 });
  await expect(pageOf(page)).toHaveText('3 / 5');
});

test('a key the phone takes turns the page, and «Μετάβαση σε σελίδα» goes to another', async ({ page }) => {
  await start(page, { library: [entry('Α')], pages: 9 });
  await page.getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();
  const turn = (by: number) =>
    page.evaluate((by) => (window as unknown as { turn: (event: { by: number }) => void }).turn({ by }), by);
  for (const by of [-1, 1, 1, 1, -1]) await turn(by);
  await expect(pageOf(page)).toHaveText('3 / 9');

  await pageOf(page).click();
  const value = page.getByTestId('go-to-page-value');
  await expect(value).toHaveText('3 / 9');
  const knob = page.getByTestId('go-to-page-slider').getByRole('slider');
  for (let press = 0; press < 4; press++) await knob.press('ArrowRight');
  await expect(value).toHaveText('7 / 9');
  await page.getByTestId('go-to-page-cancel').click();
  await expect(page.getByTestId('go-to-page')).toHaveCount(0);
  await expect(pageOf(page)).toHaveText('3 / 9');

  // It starts from the open page again.
  await pageOf(page).click();
  await expect(value).toHaveText('3 / 9');
  for (let press = 0; press < 5; press++) await knob.press('ArrowRight');
  await page.getByTestId('go-to-page-confirm').click();
  await expect(pageOf(page)).toHaveText('8 / 9');
});

test('the window is the reader’s only while it is open', async ({ page }) => {
  await start(page, { library: [entry('Α')] });
  const windows = async () => (await calls(page)).filter((call) => call.startsWith('window'));
  await page.getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window reading keys');
  await pageOf(page).click();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window reading');
  await page.getByTestId('go-to-page-cancel').click();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window reading keys');
  await page.getByTestId('ison-bar-setting').click();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window reading');
  await page.getByTestId('page-setting-done').click();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window reading keys');
  await page.getByTestId('reader-back').click();
  await expect.poll(async () => (await windows()).at(-1)).toBe('window');
});

test('a page opened over the reader finds no dialog of it on top', async ({ page }) => {
  await start(page, { library: [entry('Α')] });
  await page.getByTestId('lectern-row').click();
  for (const [button, dialog] of [
    ['ison-bar-setting', 'page-setting'],
    ['reader-page-of', 'go-to-page'],
  ]) {
    await page.getByTestId(button).click();
    await expect(page.getByTestId(dialog)).toBeVisible();
    await openFromOutside(page, 'ison');
    await expect(page).toHaveURL(/eight-modes/);
    await expect(page.getByTestId(dialog)).toHaveCount(0);
    await page.goBack();
    await expect(page.getByTestId('reader-page')).toBeVisible();
    await expect(page.getByTestId(dialog)).toHaveCount(0);
  }

  // With the menu of «Ίσον σε…» open inside the dialog, both go.
  await page.getByTestId('ison-bar-setting').click();
  await page.getByTestId('page-setting').getByRole('button', { name: 'Πλ. Α’' }).click();
  await page.getByTestId('page-setting').getByTestId('modes-ison-selector').click();
  const choices = page.locator('[data-testid="modes-ison-option"]:visible');
  await expect(choices).not.toHaveCount(0);
  await openFromOutside(page, 'ison');
  await expect(page).toHaveURL(/eight-modes/);
  await expect(page.getByTestId('page-setting')).toHaveCount(0);
  await expect(choices).toHaveCount(0);
});

test('a ήχος that the phone could not store is said, once', async ({ page }) => {
  await start(page, { library: [entry('Α')] });
  await page.getByTestId('lectern-row').click();
  await page.getByTestId('ison-bar-setting').click();
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (key.includes('lectern_pages_')) throw new Error('full');
      setItem.call(this, key, value);
    };
  });
  const dialog = page.getByTestId('page-setting');
  await dialog.getByRole('button', { name: 'Πλ. Α’' }).click();
  await dialog.getByTestId('page-setting-slider').getByRole('slider').press('ArrowRight');
  await expect(page.locator('ion-toast')).toHaveCount(1);
  await expect(page.locator('ion-toast')).toContainText('Η αλλαγή δεν αποθηκεύτηκε');
});

test('the night tint darkens the page and the bar, and is gone with the reader', async ({ page }) => {
  await start(page, { library: [entry('Α')] });
  const ground = () => page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--lbm-page-bg').trim());
  // Empty until the app has put its theme on.
  await expect.poll(ground).not.toBe('');
  const light = await ground();
  await page.getByTestId('lectern-row').click();
  const sheet = page.getByTestId('reader-page');
  await expect(sheet).toHaveCSS('filter', 'none');
  await page.getByRole('button', { name: 'Νυχτερινή απόχρωση' }).click();
  await expect(sheet).toHaveCSS('filter', /lectern-night/);
  expect(await ground()).not.toBe(light);
  await page.getByRole('button', { name: 'Κανονικά χρώματα' }).click();
  await expect(sheet).toHaveCSS('filter', 'none');
  expect(await ground()).toBe(light);

  await page.getByTestId('reader-night').click();
  await page.getByTestId('reader-back').click();
  await expect(page.locator('app-lectern-reader')).toHaveCount(0);
  expect(await ground()).toBe(light);
});

test('the round buttons of the bar shade while pressed, as natively, and one that is off does not', async ({
  page,
}) => {
  await start(page, { library: [entry('Α')] });

  async function shadeWhilePressed(id: string): Promise<{ shades: number; size: string }> {
    const ripple = page.getByTestId(id).locator('ion-ripple-effect');
    const shades = () => ripple.evaluate((element) => element.shadowRoot!.querySelectorAll('.ripple-effect').length);
    const button = (await page.getByTestId(id).boundingBox())!;
    const drawn = (await ripple.boundingBox())!;
    await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(300);
    const pressed = await shades();
    // Let go somewhere else: the press is only looked at.
    await page.mouse.move(button.x + button.width / 2, button.y + 300);
    await page.mouse.up();
    return { shades: pressed, size: `${drawn.width}x${drawn.height}` };
  }

  await expect(page.getByTestId('lesson-back').locator('ion-ripple-effect')).toBeVisible();
  expect(await shadeWhilePressed('lesson-back')).toEqual({ shades: 1, size: '40x40' });
  await page.getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();
  // A page still coming in takes no press.
  await expect(page.locator('app-lectern-reader')).not.toHaveClass(/ion-page-invisible/);
  await page.waitForTimeout(600);
  for (const id of ['reader-back', 'reader-next', 'reader-night'])
    expect({ id, ...(await shadeWhilePressed(id)) }).toEqual({ id, shades: 1, size: '40x40' });
  await expect(page.getByTestId('reader-previous')).toBeDisabled();
  expect((await shadeWhilePressed('reader-previous')).shades).toBe(0);
});

test('without the bars the page is in the middle of the room under the status bar, as natively', async ({ page }) => {
  await start(page, { library: [entry('Α')], pages: 5 });
  await page.addStyleTag({ content: 'html { --ion-safe-area-top: 42px !important; }' });
  await page.getByTestId('lectern-row').click();
  const sheet = page.getByTestId('reader-page');
  await expect(sheet).toBeVisible();
  await tap(page, 0.5);
  await expect(page.getByTestId('reader-title')).toHaveCount(0);
  const height = page.viewportSize()!.height;
  await expect
    .poll(async () => {
      const box = (await sheet.boundingBox())!;
      return Math.abs(box.y + box.height / 2 - (42 + height) / 2);
    })
    .toBeLessThan(1);
});

// Roboto draws the accent of a first capital («Ήχος») before the letter, outside the box a long text is cut at: the cut
// leaves room there (`accent-room`, ClickUp 1amndjntq9h). The browser's font may reach less, so this measures the room.
test('a cut text leaves room for the accent of its first capital', async ({ page }) => {
  await start(page, { library: [entry('Ήχος Α')], pages: 5 });
  const room = (text: Locator) =>
    text.evaluate((element) => {
      const words = document.createRange();
      words.selectNodeContents(element);
      return words.getBoundingClientRect().left - element.getBoundingClientRect().left;
    });
  expect(await room(page.locator('.row__title'))).toBeGreaterThanOrEqual(4);
  await page.getByTestId('lectern-row').click();
  expect(await room(page.getByTestId('reader-title'))).toBeGreaterThanOrEqual(4);
  expect(await room(page.getByTestId('ison-bar-setting').locator('.setting__mode'))).toBeGreaterThanOrEqual(4);
});

test('two quick presses on back leave the reader only', async ({ page }) => {
  await start(page, { library: [entry('Α')] }, '/');
  await page.getByTestId('home-tile-lectern').click();
  await page.locator('app-lectern').getByTestId('lectern-row').click();
  await expect(page.getByTestId('reader-page')).toBeVisible();
  await page.getByTestId('reader-back').evaluate(async (back: HTMLElement) => {
    back.click();
    await new Promise((resolve) => setTimeout(resolve, 60));
    back.click();
  });
  await expect(page.locator('app-lectern-reader')).toHaveCount(0);
  await expect(page.locator('app-lectern').getByTestId('lectern-row')).toBeVisible();
  await expect(page).toHaveURL(/\/lectern$/);
});

test('a ήχος set on a page holds from there on, sounds, and is there the next time', async ({ page }) => {
  await start(page, { library: [entry('Α')], pages: 5 });
  await page.getByTestId('lectern-row').click();
  const [toggle, setting, detail] = ['toggle', 'setting', 'detail'].map((part) => page.getByTestId(`ison-bar-${part}`));
  await expect(setting).toContainText('Όρισε ήχο');
  await expect(toggle).toBeDisabled();
  await expect(page.getByTestId('ison-bar-apichima')).toHaveCount(0);

  await page.getByTestId('reader-next').click();
  await setting.click();
  const dialog = page.getByTestId('page-setting');
  await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('Ήχος από τη σελίδα 2');
  await expect(dialog.getByTestId('page-setting-slider')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Πλ. Α’' }).click();
  await expect(dialog.getByTestId('modes-ison-selector')).toContainText('Κε (βάση)');
  await dialog.getByTestId('page-setting-slider').getByRole('slider').press('ArrowRight');
  await expect(dialog.getByTestId('page-setting-shift')).toContainText('1');
  await dialog.getByTestId('modes-ison-selector').click();
  await page.getByTestId('modes-ison-option').filter({ hasText: 'Πα' }).click();
  await expect(dialog.getByTestId('modes-ison-selector')).toContainText('Πα');
  await dialog.getByTestId('page-setting-done').click();
  await expect(dialog).toHaveCount(0);
  await expect(detail).toHaveText('Ίσον σε Πα · +1 μόρια · ορίστηκε σε αυτή τη σελίδα');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('reader-next').click();
  await expect(detail).toContainText('από τη σελ. 2');
  await page.getByTestId('ison-bar-apichima').click();
  await expect(page.getByTestId('ison-bar-apichima')).not.toContainText('Απήχημα');
  await page.getByTestId('reader-previous').click();
  await expect(page.getByTestId('ison-bar-apichima')).toContainText('Απήχημα');
  await page.getByTestId('reader-previous').click();
  await expect(setting).toContainText('Όρισε ήχο');
  await expect(toggle).toBeDisabled();

  // The middle of the page hides both bars.
  await tap(page, 0.5);
  await expect(page.getByTestId('ison-bar')).toHaveCount(0);
  await tap(page, 0.5);
  await page.getByTestId('reader-next').click();
  await page.getByTestId('reader-back').click();
  const map = await page.evaluate((key) => localStorage.getItem(key), `${PREFIX}lectern_pages_${'a'.repeat(64)}`);
  expect(map).toBe(
    '{"schemaVersion":1,"assignments":[{"pageIndex":1,"mode":"plagal_first","shiftMoria":1,"ison":{"phthong":"PA","octave":0}}]}',
  );

  await page.getByTestId('lectern-row').click();
  await expect(detail).toContainText('Ίσον σε Πα');
  await setting.click();
  await dialog.getByTestId('page-setting-clear').click();
  await expect(dialog.getByTestId('page-setting-clear')).toHaveCount(0);
  await dialog.getByTestId('page-setting-done').click();
  await expect(setting).toContainText('Όρισε ήχο');
});
