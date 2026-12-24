import { type Page, expect, test } from '@playwright/test';

import { openFromOutside } from './from-outside';

// «Οι Σημειώσεις Μου» (ClickUp 1amndjntq9e), against the native `NotesScreen` and its view model. The browser has no
// SQLite and no folder picker, so the page's plugin calls are answered here from a table and a folder in the page itself,
// as a phone's bridge would.
const PREFIX = 'CapacitorStorage.';
const FOLDER_KEY = 'lbm_device.notes_folder_tree_uri';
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

/** What the phone's pickers answer, in turn, and whether the folder can be written; `storedFiles` is what is in it. */
interface Phone {
  folder?: string | null;
  picks?: (string | null)[];
  backup?: string | null;
  /** The notes are read only when the test calls `readNotes`. */
  slow?: boolean;
}

async function start(page: Page, rows: NoteRow[], path = '/notes', phone: Phone = {}): Promise<void> {
  await page.addInitScript(
    ([prefix, table, folderKey, { folder = 'content://notes', picks = [], backup = null, slow = false }]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      if (folder !== null && !localStorage.getItem(folderKey)) localStorage.setItem(folderKey, folder);
      const files: Record<string, string> = {};
      const waiting: Record<string, string> = {};
      const disk = { usable: true };
      const run = (file: { name: string; text: string } | null) => {
        if (!disk.usable && file) waiting[file.name] = file.text;
        const sent = disk.usable ? Object.keys(waiting) : [];
        // Two in the same millisecond: the folder keeps both, as a phone's does.
        if (disk.usable && file) {
          files[file.name in files ? file.name.replace('.json', '_1.json') : file.name] = file.text;
        }
        for (const name of sent) {
          files[name] = waiting[name];
          delete waiting[name];
        }
        return {
          written: disk.usable && file !== null,
          queued: !disk.usable && file !== null,
          synced: sent.length,
          error: disk.usable ? null : 'backup_folder_not_accessible',
          pending: Object.keys(waiting).length,
          name: disk.usable ? 'Σημειώσεις' : null,
        };
      };
      const backupAnswer = (method: string, options: { uri?: string; name?: string; text?: string }) => {
        if (method === 'pickFolder') {
          const uri = picks.shift() ?? null;
          return uri === null ? { cancelled: true } : { cancelled: false, uri, name: 'Σημειώσεις', granted: true };
        }
        if (method === 'status') {
          const granted = options.uri !== undefined;
          const name = granted && disk.usable ? 'Σημειώσεις' : null;
          return { name, granted, pending: Object.keys(waiting).length };
        }
        if (method === 'pickBackup') return backup === null ? { cancelled: true } : { cancelled: false, text: backup };
        return run(method === 'backUp' ? { name: options.name!, text: options.text! } : null);
      };
      const notes = new Map(table.map((row) => [row.id, row]));
      type Query = { statement: string; values: (string | number)[] };
      const answer = (method: string, options: Partial<Query> & { set?: Query[] }) => {
        const { statement = '', values = [] } = options;
        if (method === 'executeSet') {
          for (const query of options.set!) answer('run', query);
        } else if (method === 'query') {
          const all = [...notes.values()].sort((x, y) => y.updatedAtEpochMs - x.updatedAtEpochMs);
          return { values: statement.includes('WHERE id') ? all.filter((row) => row.id === values[0]) : all };
        }
        if (statement.startsWith('DELETE') && values.length === 0) notes.clear();
        else if (statement.startsWith('DELETE')) notes.delete(String(values[0]));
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
      const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
      let readNotes = () => {};
      const read = slow ? new Promise<void>((done) => (readNotes = done)) : Promise.resolve();
      Object.assign(window, {
        readNotes,
        storedNotes: () => [...notes.values()],
        storedFiles: () => files,
        disk,
        Capacitor: {
          PluginHeaders: [
            {
              name: 'CapacitorSQLite',
              methods: methods([
                'checkConnectionsConsistency',
                'addUpgradeStatement',
                'createConnection',
                'open',
                'query',
                'run',
                'executeSet',
              ]),
            },
            {
              name: 'NotesBackup',
              methods: methods(['pickFolder', 'status', 'backUp', 'syncPending', 'pickBackup']),
            },
          ],
          nativePromise: async (plugin: string, method: string, options: object) => {
            if (plugin === 'NotesBackup') return backupAnswer(method, options);
            if (method === 'query') await read;
            return answer(method, options);
          },
        },
      });
    },
    [PREFIX, rows, FOLDER_KEY, phone] as const,
  );
  await page.goto(path);
}

function stored(page: Page): Promise<NoteRow[]> {
  return page.evaluate(() => (window as unknown as { storedNotes: () => NoteRow[] }).storedNotes());
}

/** Each backup file of the folder, oldest first, as the notes in it. */
async function backups(page: Page): Promise<NoteRow[][]> {
  const files = await page.evaluate(() =>
    (window as unknown as { storedFiles: () => Record<string, string> }).storedFiles(),
  );
  return Object.keys(files)
    .sort()
    .map((name) => {
      expect(name).toMatch(/^notes_snapshot_\d{8}_\d{6}_\d{3}(_1)?\.json$/);
      return JSON.parse(files[name]).notes;
    });
}

function setFolderUsable(page: Page, usable: boolean): Promise<void> {
  return page.evaluate((value) => {
    (window as unknown as { disk: { usable: boolean } }).disk.usable = value;
  }, usable);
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

test('the fields take text only once the notes are read, so none of it is lost (1amndjnxbvq)', async ({ page }) => {
  await start(page, NOTES, '/notes', { slow: true });
  const notes = page.locator('app-notes');
  const title = notes.getByTestId('notes-title').locator(FIELD);
  const body = notes.getByTestId('notes-body').locator(FIELD);
  // The folder is known, the notes are not.
  await expect(notes.getByTestId('notes-new')).toBeEnabled();
  await expect(title).toBeDisabled();
  await expect(body).toBeDisabled();
  await page.evaluate(() => (window as unknown as { readNotes: () => void }).readNotes());
  await title.fill('Νέος τίτλος');
  await expect(body).toHaveValue('Ήχος Β΄');
  await expect(notes.getByTestId('notes-status')).toHaveText('Auto-save ολοκληρώθηκε.');
  expect((await stored(page)).find(({ id }) => id === 'a')?.title).toBe('Νέος τίτλος');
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

test('text typed with no note open begins a note of its own, and none of it is lost (1amndjnxbw4)', async ({
  page,
}) => {
  await start(page, [], '/');
  await page.getByTestId('home-tile-notes').click();
  const notes = page.locator('app-notes');
  const title = notes.getByTestId('notes-title').locator(FIELD);
  const body = notes.getByTestId('notes-body').locator(FIELD);
  await expect(notes.getByTestId('notes-hint')).toBeVisible();

  await title.pressSequentially('Δοξαστικό');
  await expect(notes.getByTestId('notes-hint')).toBeHidden();
  await expect(notes.getByTestId('notes-status')).toHaveText('Auto-save ολοκληρώθηκε.');
  await expect(notes.getByTestId('notes-total')).toHaveText('1');
  // «Νέα σημείωση» before the next autosave is due: the text typed so far stays in its own note.
  await body.pressSequentially('Ήχος Δ΄');
  await notes.getByTestId('notes-new').click();
  await expect(notes.getByTestId('notes-row')).toHaveCount(2);
  await expect(title).toHaveValue('');
  expect((await stored(page)).map((note) => [note.title, note.body]).sort()).toEqual([
    ['', ''],
    ['Δοξαστικό', 'Ήχος Δ΄'],
  ]);
});

test('text typed where a search finds nothing is a new note too, kept on the way out (1amndjnxbw4)', async ({
  page,
}) => {
  await start(page, NOTES, '/');
  await page.getByTestId('home-tile-notes').click();
  const notes = page.locator('app-notes');
  const body = notes.getByTestId('notes-body').locator(FIELD);
  await notes.getByTestId('notes-search').locator(FIELD).fill('τίποτα');
  // The hint comes with the fields: typing does not wait for a field that is still disabled.
  await expect(notes.getByTestId('notes-hint')).toBeVisible();
  await body.pressSequentially('Άλλη σκέψη');
  await notes.getByTestId('lesson-back').click();
  await expect(page.getByTestId('home-tile-notes')).toBeVisible();
  expect((await stored(page)).map((note) => note.body).sort()).toEqual(
    ['Άλλη σκέψη', 'Ήχος Β΄', 'Θέλει\nαργό χρόνο'].sort(),
  );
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

test('the delete question does not stay over a page a shortcut opens, and deletes nothing', async ({ page }) => {
  await start(page, NOTES);
  await page.locator('app-notes').getByTestId('notes-delete').click();
  await expect(page.getByTestId('notes-delete-dialog')).toBeVisible();
  await openFromOutside(page, 'shortcut');
  await expect(page).toHaveURL(/\/recordings$/);
  await expect(page.getByTestId('notes-delete-dialog')).toHaveCount(0);
  expect(await stored(page)).toHaveLength(2);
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

test('without a folder the page asks for one again and again, and nothing is written before it', async ({ page }) => {
  await start(page, [], '/notes', { folder: null, picks: [null, 'content://picked'] });
  const notes = page.locator('app-notes');
  // Cancelled once: the reason, and the picker again.
  await expect(page.locator('ion-toast')).toContainText('Για να συνεχίσεις, επίλεξε φάκελο backup/sync.');
  await expect(notes.getByTestId('notes-status')).toHaveText('Ο φάκελος backup επιλέχθηκε.');
  await expect(notes.getByTestId('notes-folder')).toHaveText('Σημειώσεις');
  expect(await page.evaluate((key) => localStorage.getItem(key), FOLDER_KEY)).toBe('content://picked');
  await notes.getByTestId('notes-new').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Δημιουργήθηκε νέα σημείωση.');
  expect(await backups(page)).toHaveLength(1);
});

test('where no picker can open, the notes can be read but not changed', async ({ page }) => {
  await start(page, NOTES, '/', { folder: null });
  await page.evaluate(() => {
    const bridge = (window as unknown as { Capacitor: { nativePromise: (...args: string[]) => Promise<unknown> } })
      .Capacitor;
    const answer = bridge.nativePromise;
    bridge.nativePromise = (plugin, method, ...rest) =>
      method === 'pickFolder' ? Promise.reject(new Error('no picker')) : answer(plugin, method, ...rest);
  });
  await page.getByTestId('home-tile-notes').click();
  const notes = page.locator('app-notes');
  await expect(notes.getByTestId('notes-folder-hint')).toHaveText('Για να συνεχίσεις, επίλεξε φάκελο backup/sync.');
  await expect(notes.getByTestId('notes-title').locator(FIELD)).toHaveValue('Κύριε ἐκέκραξα');
  await expect(notes.getByTestId('notes-title').locator(FIELD)).toBeDisabled();
  for (const id of ['notes-new', 'notes-save', 'notes-delete', 'notes-resync', 'notes-export', 'notes-import']) {
    await expect(notes.getByTestId(id)).toBeDisabled();
  }
  await expect(notes.getByTestId('notes-choose-folder')).toBeEnabled();
});

test('every change writes a backup; what a lost folder could not take waits, and is sent when asked', async ({
  page,
}) => {
  await start(page, NOTES);
  const notes = page.locator('app-notes');
  await expect(notes.getByTestId('notes-last-sync')).toHaveText('Δεν έχει ολοκληρωθεί sync ακόμη');
  await notes.getByTestId('notes-export').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Το backup εξήχθη επιτυχώς.');
  await expect(notes.getByTestId('notes-last-sync')).toContainText('Τελευταίο sync: ');
  expect(await backups(page)).toEqual([NOTES]);

  await setFolderUsable(page, false);
  await notes.getByTestId('notes-title').locator(FIELD).fill('Νέος τίτλος');
  await notes.getByTestId('notes-save').click();
  await expect(notes.getByTestId('notes-status')).toContainText('Αποθηκεύτηκε τοπικά, αλλά το sync φακέλου απέτυχε.');
  await expect(notes.getByTestId('notes-pending-chip')).toHaveText('Εκκρεμή backup για επανασυγχρονισμό: 1');
  await expect(notes.getByTestId('notes-pending')).toHaveText('1');
  await expect(notes.getByTestId('notes-folder')).toHaveText('Δεν έχει οριστεί φάκελος backup');
  expect((await stored(page)).find(({ id }) => id === 'a')?.title).toBe('Νέος τίτλος');
  await notes.getByTestId('notes-resync').click();
  await expect(notes.getByTestId('notes-status')).toContainText('Ο επανασυγχρονισμός απέτυχε.');

  await setFolderUsable(page, true);
  await notes.getByTestId('notes-resync').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Ο επανασυγχρονισμός ολοκληρώθηκε.');
  await expect(notes.getByTestId('notes-pending-chip')).toHaveCount(0);
  expect((await backups(page))[1][0].title).toBe('Νέος τίτλος');
  await notes.getByTestId('notes-resync').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Δεν υπάρχουν εκκρεμή backup για sync.');
});

test('an import puts the notes of the file in place of all, and a broken file changes nothing', async ({ page }) => {
  const imported = [{ ...NOTES[0], title: 'Από το backup', body: 'κείμενο', updatedAtEpochMs: AT + 1 }];
  const file = JSON.stringify({ schemaVersion: 1, exportedAtEpochMs: AT, notes: imported });
  await start(page, NOTES, '/notes', { backup: file });
  const notes = page.locator('app-notes');
  const titleField = notes.getByTestId('notes-title').locator(FIELD);
  // The same note is open before and after.
  await expect(titleField).toHaveValue('Κύριε ἐκέκραξα');
  await titleField.fill('Πριν');
  await notes.getByTestId('notes-import').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Η επαναφορά backup ολοκληρώθηκε.');
  await expect(titleField).toHaveValue('Από το backup');
  await expect(notes.getByTestId('notes-row')).toHaveCount(1);
  expect(await stored(page)).toEqual(imported);
  // What was there before, with the text just typed, is in the folder too.
  const [before, after] = await backups(page);
  expect(before.map(({ title }) => title)).toEqual(['Πριν', '']);
  expect(after).toEqual(imported);
});

test('a file that is not a backup is refused whole', async ({ page }) => {
  await start(page, NOTES, '/notes', { backup: '{ "schemaVersion": 1 }' });
  const notes = page.locator('app-notes');
  await notes.getByTestId('notes-import').click();
  await expect(notes.getByTestId('notes-status')).toHaveText('Μη έγκυρο backup αρχείο.');
  expect(await stored(page)).toEqual(NOTES);
  expect(await backups(page)).toEqual([]);
});
