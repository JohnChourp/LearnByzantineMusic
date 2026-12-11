import { type Page, expect, test } from '@playwright/test';

// «Οι Σημειώσεις Μου» (ClickUp 1amndjntq9e), against the native `NotesScreen` and its view model. The browser has no
// SQLite, so the page's plugin calls are answered here from a table in the page itself, as a phone's bridge would.
const PREFIX = 'CapacitorStorage.';
// The field itself: Ionic puts a disabled copy beside it while it scrolls it clear of the keyboard.
const FIELD = ':is(input, textarea):not(.cloned-input)';

interface NoteRow {
  id: string;
  title: string;
  body: string;
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
}

const AT = new Date(2026, 11, 9, 14, 5, 7).getTime();
const NOTES: NoteRow[] = [
  { id: 'a', title: 'Κύριε ἐκέκραξα', body: 'Ήχος Β΄', createdAtEpochMs: AT, updatedAtEpochMs: AT },
  { id: 'b', title: '', body: 'Θέλει\nαργό χρόνο', createdAtEpochMs: AT, updatedAtEpochMs: AT - 60_000 },
];

async function start(page: Page, rows: NoteRow[], path = '/notes'): Promise<void> {
  await page.addInitScript(
    ([prefix, table]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      const notes = new Map(table.map((row) => [row.id, row]));
      const answer = (method: string, { statement = '', values = [] as (string | number)[] }) => {
        if (method === 'query') {
          const all = [...notes.values()].sort((x, y) => y.updatedAtEpochMs - x.updatedAtEpochMs);
          return { values: statement.includes('WHERE id') ? all.filter((row) => row.id === values[0]) : all };
        }
        if (statement.startsWith('DELETE')) notes.delete(String(values[0]));
        else if (statement.startsWith('INSERT')) {
          const [id, title, body, createdAtEpochMs, updatedAtEpochMs] = values as [
            string,
            string,
            string,
            number,
            number,
          ];
          notes.set(id, { id, title, body, createdAtEpochMs, updatedAtEpochMs });
        }
        return { changes: { changes: 1 } };
      };
      const methods = ['addUpgradeStatement', 'createConnection', 'open', 'query', 'run'];
      Object.assign(window, {
        storedNotes: () => [...notes.values()],
        Capacitor: {
          PluginHeaders: [{ name: 'CapacitorSQLite', methods: methods.map((name) => ({ name, rtype: 'promise' })) }],
          nativePromise: (_plugin: string, method: string, options: object) => Promise.resolve(answer(method, options)),
        },
      });
    },
    [PREFIX, rows] as const,
  );
  await page.goto(path);
}

function stored(page: Page): Promise<NoteRow[]> {
  return page.evaluate(() => (window as unknown as { storedNotes: () => NoteRow[] }).storedNotes());
}

test('the home tile opens the notes: the newest in the editor, and each in the list', async ({ page }) => {
  await start(page, NOTES, '/');
  await page.getByTestId('home-tile-notes').click();
  await expect(page).toHaveURL(/\/notes$/);

  const notes = page.locator('app-notes');
  await expect(notes.getByTestId('lesson-title')).toHaveText('Οι Σημειώσεις Μου');
  await expect(notes.getByTestId('notes-title').locator(FIELD)).toHaveValue('Κύριε ἐκέκραξα');
  await expect(notes.getByTestId('notes-body').locator(FIELD)).toHaveValue('Ήχος Β΄');
  await expect(notes.getByTestId('notes-total')).toHaveText('2');
  const rows = notes.getByTestId('notes-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('aria-current', 'true');
  await expect(rows.nth(0)).toContainText('Τελευταία ενημέρωση: 09/12/2026 14:05:07');
  await expect(rows.nth(1)).toContainText('Χωρίς τίτλο');

  // A note opened from the list brings the editor to the top.
  await rows.nth(1).click();
  await expect(notes.getByTestId('notes-body').locator(FIELD)).toHaveValue('Θέλει\nαργό χρόνο');
  await expect(notes.getByTestId('notes-new')).toBeInViewport();
});

test('what is typed is saved by itself exactly as typed, and on the way out', async ({ page }) => {
  await start(page, [], '/');
  await page.getByTestId('home-tile-notes').click();
  const notes = page.locator('app-notes');
  await expect(notes.getByTestId('notes-empty')).toContainText('Καμία σημείωση ακόμη');
  await expect(notes.getByTestId('notes-hint')).toBeVisible();
  await expect(notes.getByTestId('notes-save')).toBeDisabled();

  await notes.getByTestId('notes-new').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Δημιουργήθηκε νέα σημείωση.');
  await notes.getByTestId('notes-title').locator(FIELD).pressSequentially('Ήχος ');
  const body = notes.getByTestId('notes-body').locator(FIELD);
  await body.pressSequentially('Πρώτη γραμμή\n');
  await expect(notes.getByTestId('notes-status')).toHaveText('Auto-save ολοκληρώθηκε.');
  expect((await stored(page)).map(({ title, body: text }) => [title, text])).toEqual([['Ήχος ', 'Πρώτη γραμμή\n']]);
  // Its own save does not touch what is in the field, nor the cursor.
  await body.pressSequentially('και δεύτερη');
  await expect(body).toHaveValue('Πρώτη γραμμή\nκαι δεύτερη');

  // Back before the autosave is due: nothing is lost, and the page opens on it again.
  await notes.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-tile-notes')).toBeVisible();
  expect((await stored(page))[0].body).toBe('Πρώτη γραμμή\nκαι δεύτερη');
  await page.getByTestId('home-tile-notes').click();
  await expect(notes.getByTestId('notes-body').locator(FIELD)).toHaveValue('Πρώτη γραμμή\nκαι δεύτερη');
});

test('the search ignores case and accents, and a new note clears it', async ({ page }) => {
  await start(page, NOTES);
  const notes = page.locator('app-notes');
  const search = notes.getByTestId('notes-search').locator(FIELD);
  await search.fill('ΑΡΓΟ');
  await expect(notes.getByTestId('notes-row')).toHaveCount(1);
  await expect(notes.getByTestId('notes-body').locator(FIELD)).toHaveValue('Θέλει\nαργό χρόνο');
  await search.fill('τίποτα');
  await expect(notes.getByTestId('notes-empty')).toHaveText('Δεν βρέθηκαν σημειώσεις για την αναζήτηση.');

  await notes.getByTestId('notes-new').click();
  await expect(search).toHaveValue('');
  await expect(notes.getByTestId('notes-row')).toHaveCount(3);
  await expect(notes.getByTestId('notes-title').locator(FIELD)).toHaveValue('');
});

test('a note is deleted only after its question', async ({ page }) => {
  await start(page, NOTES);
  const notes = page.locator('app-notes');
  await notes.getByTestId('notes-delete').click();
  await expect(page.getByTestId('notes-delete-dialog')).toContainText('Θέλεις να διαγράψεις την επιλεγμένη σημείωση;');
  await page.getByTestId('notes-delete-cancel').click();
  await expect(page.getByTestId('notes-delete-dialog')).toHaveCount(0);
  expect(await stored(page)).toHaveLength(2);

  await notes.getByTestId('notes-delete').click();
  await page.getByTestId('notes-delete-confirm').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Η σημείωση διαγράφηκε.');
  await expect(notes.getByTestId('notes-row')).toHaveCount(1);
  expect((await stored(page)).map((row) => row.id)).toEqual(['b']);
  await expect(notes.getByTestId('notes-body').locator(FIELD)).toHaveValue('Θέλει\nαργό χρόνο');
});

test('a long note scrolls inside its field, which never pushes the list away', async ({ page }) => {
  const long = { ...NOTES[0], body: Array.from({ length: 60 }, (_, i) => `Γραμμή ${i + 1}`).join('\n') };
  await start(page, [long]);
  const field = page.locator('app-notes').getByTestId('notes-body');
  await expect(field.locator(FIELD)).toHaveValue(long.body);
  const { height, scrolls } = await field.evaluate((element) => {
    const area = element.querySelector('textarea')!;
    return { height: element.getBoundingClientRect().height, scrolls: area.scrollHeight > area.clientHeight };
  });
  expect(height).toBeGreaterThan(14 * 24);
  expect(height).toBeLessThan(14 * 24 + 48);
  expect(scrolls).toBe(true);
});

test('a long list is drawn as it is scrolled', async ({ page }) => {
  const many = Array.from({ length: 150 }, (_, i) => ({ ...NOTES[0], id: `n${i}`, title: `Σημείωση ${i}` }));
  await start(page, many);
  const notes = page.locator('app-notes');
  await expect(notes.getByTestId('notes-count')).toHaveText('150');
  const rows = notes.getByTestId('notes-row');
  await expect(rows).toHaveCount(60);
  for (const count of [120, 150]) {
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows).toHaveCount(count);
  }
});

test('without its database the page says so and keeps quiet about notes', async ({ page }) => {
  await page.addInitScript(
    (prefix) => localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true'),
    PREFIX,
  );
  await page.goto('/notes');
  await expect(page.getByTestId('notes-status')).toHaveText(
    'Οι σημειώσεις δεν διαβάστηκαν. Κλείσε τη σελίδα και άνοιξέ την ξανά.',
  );
  await expect(page.getByTestId('notes-empty')).toHaveCount(0);
});
