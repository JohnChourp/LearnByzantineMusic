import { TestBed } from '@angular/core/testing';

import type { Note } from '../logic/notes/notes-editor-sync';

import { LAST_SYNC_ERROR_KEY, LAST_SYNC_KEY, NOTES_FOLDER_KEY, NotesBackup } from './notes-backup';
import type { BackupRun } from './notes-backup-plugin';

const AT = new Date(2026, 11, 11, 9, 8, 7, 6).getTime();
const NOTE: Note = { id: 'a', title: 'Α', body: 'α', createdAtEpochMs: 1, updatedAtEpochMs: 2 };
const FOLDER = 'content://tree/notes';

describe('NotesBackup (native NotesBackupManager, NotesPrefs)', () => {
  let stored: Map<string, string>;
  let backup: NotesBackup;
  let now: number;
  const files = { pickFolder: vi.fn(), status: vi.fn(), backUp: vi.fn(), syncPending: vi.fn(), pickBackup: vi.fn() };

  function run(part: Partial<BackupRun> = {}): BackupRun {
    return { written: true, queued: false, synced: 0, error: null, pending: 0, name: 'Σημειώσεις', ...part };
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stored = new Map([[NOTES_FOLDER_KEY, FOLDER]]);
    now = AT;
    backup = TestBed.inject(NotesBackup);
    backup.useParts({
      files,
      now: () => now,
      store: {
        get: async ({ key }) => ({ value: stored.get(key) ?? null }),
        set: async ({ key, value }) => void stored.set(key, value),
      },
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows what the native app had stored, and the folder as it is now', async () => {
    stored.set(LAST_SYNC_KEY, '1796000000000').set(LAST_SYNC_ERROR_KEY, 'backup_file_write_failed');
    files.status.mockResolvedValue({ name: 'Σημειώσεις', granted: true, pending: 2 });
    expect(await backup.refresh()).toBe(true);
    expect(files.status).toHaveBeenCalledWith({ uri: FOLDER });
    expect(backup.state()).toEqual({
      folderUri: FOLDER,
      folderName: 'Σημειώσεις',
      pending: 2,
      lastSyncEpochMs: 1796000000000,
      lastSyncError: 'backup_file_write_failed',
    });
  });

  it('has no folder to use without one, without its permission, or when the phone does not answer', async () => {
    files.status.mockResolvedValue({ name: null, granted: false, pending: 0 });
    expect(await backup.refresh()).toBe(false);
    files.status.mockRejectedValue(new Error('plugin'));
    expect(await backup.refresh()).toBe(false);
    stored.clear();
    files.status.mockResolvedValue({ name: null, granted: false, pending: 0 });
    expect(await backup.refresh()).toBe(false);
    expect(files.status).toHaveBeenLastCalledWith({});
    expect(backup.state().folderUri).toBeNull();
  });

  it('keeps the folder chosen, and tells a closed picker from a permission not given', async () => {
    files.pickFolder.mockResolvedValueOnce({ cancelled: true });
    expect(await backup.chooseFolder()).toBe('cancelled');
    files.pickFolder.mockRejectedValueOnce(Object.assign(new Error('no'), { code: 'FOLDER_PERMISSION' }));
    expect(await backup.chooseFolder()).toBe('denied');
    files.pickFolder.mockRejectedValueOnce(new Error('no picker'));
    expect(await backup.chooseFolder()).toBe('failed');
    expect(stored.get(NOTES_FOLDER_KEY)).toBe(FOLDER);

    files.pickFolder.mockResolvedValueOnce({ cancelled: false, uri: 'content://new', name: 'Νέος', granted: true });
    expect(await backup.chooseFolder()).toBe('chosen');
    expect(stored.get(NOTES_FOLDER_KEY)).toBe('content://new');
    expect([backup.state().folderUri, backup.state().folderName]).toEqual(['content://new', 'Νέος']);
  });

  it('keeps showing the folder chosen while a backup into the one before it still runs (review 3)', async () => {
    let end = (_: BackupRun): void => undefined;
    files.backUp.mockReturnValueOnce(new Promise((resolve) => (end = resolve)));
    const running = backup.backUp([NOTE]);
    await vi.waitFor(() => expect(files.backUp).toHaveBeenCalled());
    files.pickFolder.mockResolvedValueOnce({ cancelled: false, uri: 'content://new', name: 'Νέος', granted: true });
    await backup.chooseFolder();
    end(run({ written: false, queued: true, error: 'backup_folder_not_accessible', pending: 1, name: null }));
    expect(await running).toBe('failed');
    expect(backup.state()).toMatchObject({ folderUri: 'content://new', folderName: 'Νέος', pending: 1 });
  });

  it('has a folder when one is chosen while the one before it is looked at (review 3)', async () => {
    let answer = (_: object): void => undefined;
    files.status.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const ready = backup.refresh();
    await vi.waitFor(() => expect(files.status).toHaveBeenCalled());
    files.pickFolder.mockResolvedValueOnce({ cancelled: false, uri: 'content://new', name: 'Νέος', granted: true });
    await backup.chooseFolder();
    answer({ name: null, granted: false, pending: 2 });
    expect(await ready).toBe(true);
    expect(backup.state()).toMatchObject({ folderUri: 'content://new', folderName: 'Νέος', pending: 2 });
  });

  it('opens one picker for two taps, and is silent while another is open (review 5)', async () => {
    let close = (_: object): void => undefined;
    files.pickFolder.mockReturnValueOnce(new Promise((resolve) => (close = resolve)));
    const taps = [backup.chooseFolder(), backup.chooseFolder()];
    close({ cancelled: true });
    expect(await Promise.all(taps)).toEqual(['cancelled', 'cancelled']);
    expect(files.pickFolder).toHaveBeenCalledTimes(1);
    files.pickBackup.mockResolvedValueOnce({ cancelled: false, text: '{}' });
    expect(await Promise.all([backup.pickBackup(), backup.pickBackup()])).toEqual(['{}', null]);
    expect(files.pickBackup).toHaveBeenCalledTimes(1);

    const open = Object.assign(new Error('A picker is already open'), { code: 'PICKER_OPEN' });
    files.pickFolder.mockRejectedValueOnce(open);
    expect(await backup.chooseFolder()).toBe('busy');
    files.pickBackup.mockRejectedValueOnce(open);
    expect(await backup.pickBackup()).toBeNull();
    files.pickBackup.mockRejectedValueOnce(new Error('read'));
    await expect(backup.pickBackup()).rejects.toThrow('read');
  });

  it('writes every note as one file named by its time, and keeps when', async () => {
    stored.set(LAST_SYNC_ERROR_KEY, 'backup_file_write_failed');
    files.backUp.mockResolvedValue(run());
    expect(await backup.backUp([NOTE])).toBe('done');
    const [{ uri, name, text }] = files.backUp.mock.calls[0];
    expect([uri, name]).toEqual([FOLDER, 'notes_snapshot_20261211_090807_006.json']);
    expect(JSON.parse(text)).toEqual({ schemaVersion: 1, exportedAtEpochMs: AT, notes: [NOTE] });
    expect([stored.get(LAST_SYNC_KEY), stored.get(LAST_SYNC_ERROR_KEY)]).toEqual([String(AT), '']);
    expect([backup.state().lastSyncEpochMs, backup.state().lastSyncError]).toEqual([AT, null]);
  });

  it('keeps why a snapshot did not arrive, and when the last one did', async () => {
    stored.set(LAST_SYNC_KEY, '5');
    files.backUp.mockResolvedValueOnce(
      run({ written: false, queued: true, error: 'backup_folder_not_accessible', pending: 1, name: null }),
    );
    expect(await backup.backUp([NOTE])).toBe('failed');
    expect(stored.get(LAST_SYNC_KEY)).toBe('5');
    expect(stored.get(LAST_SYNC_ERROR_KEY)).toBe('backup_folder_not_accessible');
    expect(backup.state()).toMatchObject({
      pending: 1,
      folderName: null,
      lastSyncError: 'backup_folder_not_accessible',
    });

    // Its own is in the folder, an older one is not.
    files.backUp.mockResolvedValueOnce(run({ error: 'backup_file_write_failed', pending: 1 }));
    expect(await backup.backUp([NOTE])).toBe('partial');
    expect(stored.get(LAST_SYNC_KEY)).toBe(String(AT));
  });

  it('sends what waits when asked, and says when nothing did', async () => {
    files.syncPending.mockResolvedValueOnce(run({ written: false, synced: 2 }));
    expect(await backup.syncPending()).toBe('done');
    expect(stored.get(LAST_SYNC_KEY)).toBe(String(AT));
    now = AT + 1;
    files.syncPending.mockResolvedValueOnce(run({ written: false }));
    expect(await backup.syncPending()).toBe('nothing');
    expect(stored.get(LAST_SYNC_KEY)).toBe(String(AT));
    files.syncPending.mockResolvedValueOnce(run({ written: false, error: 'backup_file_write_failed', pending: 1 }));
    expect(await backup.syncPending()).toBe('failed');
  });

  it('goes on after a run the phone did not answer, one run at a time', async () => {
    let answer = (): void => undefined;
    files.backUp.mockReturnValueOnce(new Promise((_, reject) => (answer = () => reject(new Error('plugin')))));
    files.backUp.mockResolvedValueOnce(run());
    const [first, second] = [backup.backUp([]), backup.backUp([NOTE])];
    await vi.waitFor(() => expect(files.backUp).toHaveBeenCalledTimes(1));
    answer();
    expect(await first).toBe('failed');
    expect(await second).toBe('done');
  });

  it('gives the text of the file picked, or null when none was', async () => {
    files.pickBackup.mockResolvedValueOnce({ cancelled: true });
    expect(await backup.pickBackup()).toBeNull();
    files.pickBackup.mockResolvedValueOnce({ cancelled: false, text: '{}' });
    expect(await backup.pickBackup()).toBe('{}');
  });
});
