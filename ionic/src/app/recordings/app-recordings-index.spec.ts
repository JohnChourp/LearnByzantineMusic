import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DatabaseSync } from 'node:sqlite';

import type { RecorderPlugin } from '../audio/native/recorder';
import type { FolderScan, RecordingFilesPlugin } from '../audio/native/recording-files';
import {
  OWNED_RECORDINGS_KEY,
  type OwnedRecordingEntry,
  decodeOwnedRecordings,
  encodeOwnedRecordings,
} from '../logic/recordings/owned-recordings';
import type { IndexRow, ManagerListItem, SqlQuery } from '../logic/recordings/recordings-index';
import type { KeyValueStore } from '../settings/app-language';
import { RECORDINGS_INDEX_SCHEMA } from '../storage/app-databases';

import { AppRecordings } from './app-recordings';
import { AppRecordingsIndex, REINDEX_THROTTLE_MS, type IndexTable } from './app-recordings-index';

const ROOT = 'content://tree/root';
const ROOT_DOC = `${ROOT}/document/root`;

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    get: async ({ key }) => ({ value: values[key] ?? null }),
    set: async ({ key, value }) => {
      values[key] = value;
    },
  };
}

function owned(name: string): OwnedRecordingEntry {
  return {
    rootUri: ROOT,
    uri: `${ROOT_DOC}/${name}`,
    name,
    mimeType: 'audio/flac',
    parentUri: ROOT_DOC,
    relativePath: name,
    parentRelativePath: '/',
    createdTs: 10,
    updatedTs: 10,
  };
}

function audio(name: string, parentUri = ROOT_DOC, relativePath = name): ManagerListItem {
  return {
    type: 'AUDIO_FILE',
    name,
    uri: `${ROOT_DOC}/${name}`,
    parentUri,
    mimeType: 'audio/flac',
    relativePath,
    createdTs: 0,
    updatedTs: 0,
  };
}

/** A scan the test lets finish when it wants, and a table that records what was written. */
function parts() {
  const scans: { rootUri: string; finish: (scan: FolderScan) => void }[] = [];
  const files = {
    scan: ({ rootUri }: { rootUri: string }) =>
      new Promise<FolderScan>((finish) => {
        scans.push({ rootUri, finish });
      }),
    createFolder: vi.fn(async () => ({ created: true })),
    rename: vi.fn(),
    move: vi.fn(),
    delete: vi.fn(),
    exists: vi.fn(async () => ({ exists: true })),
  };
  const writes: { rootUri: string; rows: readonly IndexRow[] }[] = [];
  const answers = { rows: [] as Record<string, unknown>[] };
  const table: IndexTable = {
    query: async (_query: SqlQuery) => answers.rows,
    replaceRoot: async (rootUri, rows) => {
      writes.push({ rootUri, rows });
    },
  };
  return { files, scans, writes, table, answers };
}

/**
 * Answers the queries from a real SQLite with the rows of the last scan: it reads a text its own way, not JavaScript's
 * (ClickUp 1amndjny1k5).
 */
function answerFromSqlite({ table, writes }: Pick<ReturnType<typeof parts>, 'table' | 'writes'>): void {
  const { columns, versions } = RECORDINGS_INDEX_SCHEMA;
  table.query = async ({ statement, values }) => {
    const db = new DatabaseSync(':memory:');
    for (const sql of versions.flatMap((version) => version.statements)) db.exec(sql);
    const insert = db.prepare(
      `INSERT INTO recordings_index (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    );
    for (const row of writes[writes.length - 1].rows) {
      insert.run(...columns.map((column) => row[column as keyof IndexRow]));
    }
    const rows = db.prepare(statement).all(...values);
    db.close();
    return rows;
  };
}

function readable(entries: FolderScan['entries'] = []): FolderScan {
  return { readable: true, rootDocUri: ROOT_DOC, rootName: 'Recordings', entries, errors: 0 };
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

function setUp(store = memoryStore()) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const recordings = TestBed.inject(AppRecordings);
  recordings.useParts({ store, recorder: {} as RecorderPlugin, native: true });
  const index = TestBed.inject(AppRecordingsIndex);
  const fake = parts();
  let clock = 100_000;
  index.useParts({ files: fake.files as unknown as RecordingFilesPlugin, table: fake.table, now: () => clock });
  return { index, store, ...fake, advance: (ms: number) => (clock += ms) };
}

/** The index and the manager's changes (ClickUp 1amndjntq9a, PR 3). */
describe('the recordings index service', () => {
  it('runs one scan at a time: an ask meanwhile is queued once, and later asks join it', async () => {
    const { index, scans, writes } = setUp();

    const first = index.reindex(ROOT, true);
    await settle();
    const second = index.reindex(ROOT, true);
    const third = index.reindex(ROOT, true);
    await settle();
    expect(scans).toHaveLength(1);
    expect(third).toBe(second);
    expect(index.indexing()).toBe(true);

    scans[0].finish(readable());
    await first;
    await settle();
    expect(scans).toHaveLength(2);
    scans[1].finish(readable());
    await second;
    await settle();
    expect(writes).toHaveLength(2);
    expect(index.indexing()).toBe(false);
  });

  it('skips an ask within the throttle unless forced', async () => {
    const { index, scans, advance } = setUp();
    const first = index.reindex(ROOT);
    await settle();
    scans[0].finish(readable());
    await first;

    advance(REINDEX_THROTTLE_MS - 1);
    expect(await index.reindex(ROOT)).toBeNull();
    const forced = index.reindex(ROOT, true);
    await settle();
    expect(scans).toHaveLength(2);
    scans[1].finish(readable());
    expect((await forced)?.readable).toBe(true);
  });

  it('does not skip an ask for another folder than the last one scanned', async () => {
    const { index, scans } = setUp();
    const first = index.reindex(ROOT);
    await settle();
    scans[0].finish(readable());
    await first;

    const other = index.reindex('content://tree/other');
    await settle();
    expect(scans).toHaveLength(2);
    scans[1].finish({ ...readable(), rootDocUri: 'other-doc' });
    expect((await other)?.rootDocUri).toBe('other-doc');
    expect(await index.reindex('content://tree/other')).toBeNull();
  });

  it('writes the scan as rows of the root, and leaves them alone when the folder cannot be read', async () => {
    const { index, scans, writes } = setUp();
    const versionBefore = index.version();
    const run = index.reindex(ROOT, true);
    await settle();
    scans[0].finish(
      readable([
        {
          uri: `${ROOT_DOC}/a.flac`,
          parentUri: ROOT_DOC,
          relativePath: 'a.flac',
          name: 'a.flac',
          isDirectory: false,
          mimeType: 'audio/flac',
          lastModified: 5,
        },
        {
          uri: `${ROOT_DOC}/x.txt`,
          parentUri: ROOT_DOC,
          relativePath: 'x.txt',
          name: 'x.txt',
          isDirectory: false,
          mimeType: 'text/plain',
          lastModified: 5,
        },
      ]),
    );
    expect(await run).toEqual({
      readable: true,
      rootDocUri: ROOT_DOC,
      rootName: 'Recordings',
      indexedItems: 1,
      errors: 0,
    });
    expect(writes[0].rows.map((row) => row.name)).toEqual(['a.flac']);
    expect(index.version()).toBe(versionBefore + 1);

    const lost = index.reindex(ROOT, true);
    await settle();
    scans[1].finish({ ...readable(), readable: false, errors: 1 });
    expect((await lost)?.readable).toBe(false);
    expect(writes).toHaveLength(1);
  });

  it('lists the path of every recording the last scan saw', async () => {
    const { index, answers } = setUp();
    answers.rows = [{ relativePath: 'a.flac' }, { relativePath: 'A/b.m4a' }];
    expect(await index.audioPaths(ROOT)).toEqual(['a.flac', 'A/b.m4a']);
  });

  it('lists every folder and recording, as the last scan saw them', async () => {
    const { index, answers } = setUp();
    answers.rows = [
      { docUri: 'uri:A', relativePath: 'A', name: 'A', isDirectory: 1, mimeType: null, updatedTs: 5 },
      { docUri: 'uri:b', relativePath: 'A/b.m4a', name: 'b.m4a', isDirectory: 0, mimeType: 'audio/mp4', updatedTs: 7 },
    ];
    expect(await index.items(ROOT)).toEqual([
      { uri: 'uri:A', relativePath: 'A', name: 'A', isDirectory: true, mimeType: null, updatedTs: 5 },
      { uri: 'uri:b', relativePath: 'A/b.m4a', name: 'b.m4a', isDirectory: false, mimeType: 'audio/mp4', updatedTs: 7 },
    ]);
  });

  it('follows a renamed recording in the list, forgets a vanished one, and scans after each', async () => {
    const store = memoryStore({ [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([owned('a.flac'), owned('b.flac')]) });
    const { index, files, scans } = setUp(store);
    files.rename.mockResolvedValueOnce({
      outcome: 'SUCCESS',
      uri: `${ROOT_DOC}/c.flac`,
      mimeType: null,
      lastModified: 77,
    });

    const renamed = index.rename(ROOT, audio('a.flac'), 'c.flac');
    await settle();
    scans[0].finish(readable());
    expect(await renamed).toBe('SUCCESS');
    expect(files.rename).toHaveBeenCalledWith({
      rootUri: ROOT,
      uri: `${ROOT_DOC}/a.flac`,
      parentUri: ROOT_DOC,
      name: 'c.flac',
      isDirectory: false,
    });
    let list = decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]);
    expect(list.map((entry) => [entry.name, entry.uri, entry.updatedTs, entry.mimeType])).toContainEqual([
      'c.flac',
      `${ROOT_DOC}/c.flac`,
      77,
      'audio/flac',
    ]);

    files.rename.mockResolvedValueOnce({ outcome: 'REMOVED' });
    const removed = index.rename(ROOT, audio('b.flac'), 'd.flac');
    await settle();
    scans[1].finish(readable());
    expect(await removed).toBe('REMOVED');
    list = decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]);
    expect(list.map((entry) => entry.name)).toEqual(['c.flac']);
  });

  it('refuses a move to where the item is, or of a folder into itself, without touching the folder', async () => {
    const { index, files } = setUp();
    expect(await index.move(ROOT, audio('a.flac'), { uri: ROOT_DOC, relativePath: '', displayPath: '/' })).toBe(
      'SAME_PARENT',
    );
    const folder: ManagerListItem = { ...audio('A'), type: 'FOLDER', relativePath: 'A' };
    expect(await index.move(ROOT, folder, { uri: `${ROOT_DOC}/A/B`, relativePath: 'A/B', displayPath: '/A/B' })).toBe(
      'BLOCKED_SELF_OR_DESCENDANT',
    );
    expect(files.move).not.toHaveBeenCalled();
  });

  it('moves a tracked recording in the list with the folder, and keeps it when a delete fails', async () => {
    const store = memoryStore({ [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([owned('a.flac')]) });
    const { index, files, scans } = setUp(store);
    files.move.mockResolvedValueOnce({ moved: true, uri: `${ROOT_DOC}/Hymn/a.flac`, lastModified: 50 });
    const gone: string[] = [];
    index.gone.subscribe((item) => gone.push(item.uri));

    const moved = index.move(ROOT, audio('a.flac'), {
      uri: `${ROOT_DOC}/Hymn`,
      relativePath: 'Hymn',
      displayPath: '/Hymn',
    });
    await settle();
    scans[0].finish(readable());
    expect(await moved).toBe('SUCCESS');
    const [entry] = decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]);
    expect([entry.uri, entry.parentUri, entry.relativePath, entry.parentRelativePath]).toEqual([
      `${ROOT_DOC}/Hymn/a.flac`,
      `${ROOT_DOC}/Hymn`,
      'Hymn/a.flac',
      '/Hymn',
    ]);

    files.delete.mockResolvedValueOnce({ outcome: 'FAILED' });
    const failed = index.delete(ROOT, { ...audio('a.flac'), uri: entry.uri });
    await settle();
    scans[1].finish(readable());
    expect(await failed).toBe('FAILED');
    expect(decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY])).toHaveLength(1);

    files.delete.mockResolvedValueOnce({ outcome: 'REMOVED' });
    const removed = index.delete(ROOT, { ...audio('a.flac'), uri: entry.uri });
    await settle();
    scans[2].finish(readable());
    expect(await removed).toBe('REMOVED');
    expect(decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY])).toEqual([]);
    // Every page's player hears of the move and the delete, never of the failed delete.
    expect(gone).toEqual([audio('a.flac').uri, entry.uri]);
  });

  it('tells whether a recording is still there, and says yes when the folder cannot be asked', async () => {
    const { index, files } = setUp();
    expect(await index.exists(ROOT, audio('a.flac').uri)).toBe(true);
    expect(files.exists).toHaveBeenCalledWith({ rootUri: ROOT, uri: audio('a.flac').uri });
    files.exists.mockResolvedValueOnce({ exists: false });
    expect(await index.exists(ROOT, audio('a.flac').uri)).toBe(false);
    files.exists.mockRejectedValueOnce(new Error('FOLDER_UNAVAILABLE'));
    expect(await index.exists(ROOT, audio('a.flac').uri)).toBe(true);
  });

  it('forgets a recording deleted outside the app: out of my recordings and every player', async () => {
    const store = memoryStore({ [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([owned('a.flac'), owned('b.flac')]) });
    const { index } = setUp(store);
    const gone: string[] = [];
    index.gone.subscribe((item) => gone.push(item.uri));
    await index.forgetRemoved(audio('a.flac'));
    expect(decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]).map((entry) => entry.name)).toEqual(['b.flac']);
    expect(gone).toEqual([audio('a.flac').uri]);
  });

  it('reports a change even when the scan after it fails', async () => {
    const { index, scans } = setUp();
    const created = index.createFolder(ROOT, ROOT_DOC, 'New');
    await settle();
    scans[0].finish(Promise.reject(new Error('gone')) as unknown as FolderScan);
    expect(await created).toBe(true);
  });

  it('gives an ask for another folder its own scan, never the queued one of the first', async () => {
    const { index, scans } = setUp();
    const first = index.reindex(ROOT, true);
    await settle();
    const queued = index.reindex(ROOT, true);
    const other = index.reindex('content://tree/other', true);
    expect(other).not.toBe(queued);

    scans[0].finish(readable());
    await first;
    await settle();
    scans[1].finish(readable());
    await queued;
    await settle();
    expect(scans.map((scan) => scan.rootUri)).toEqual([ROOT, ROOT, 'content://tree/other']);
    scans[2].finish({ ...readable(), rootDocUri: 'other-doc' });
    expect((await other)?.rootDocUri).toBe('other-doc');
  });

  it('counts the throttle from the end of a slow scan too', async () => {
    const { index, scans, advance } = setUp();
    const slow = index.reindex(ROOT);
    await settle();
    advance(REINDEX_THROTTLE_MS + 1_000);
    scans[0].finish(readable());
    await slow;
    advance(REINDEX_THROTTLE_MS - 1);
    expect(await index.reindex(ROOT)).toBeNull();
    advance(1);
    const later = index.reindex(ROOT);
    await settle();
    expect(scans).toHaveLength(2);
    scans[1].finish(readable());
    await later;
  });

  it("moves the tracked recordings of a renamed folder to their new places, and drops a deleted folder's", async () => {
    const inA = { ...owned('x.flac'), uri: `${ROOT_DOC}/A/x.flac`, relativePath: 'A/x.flac', parentRelativePath: '/A' };
    const store = memoryStore({ [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([inA, owned('top.flac')]) });
    const { index, files, scans, answers } = setUp(store);
    files.rename.mockResolvedValueOnce({ outcome: 'SUCCESS', uri: `${ROOT_DOC}/C`, mimeType: null, lastModified: 1 });
    answers.rows = [
      { docUri: `${ROOT_DOC}/C/x.flac`, parentUri: `${ROOT_DOC}/C`, relativePath: 'C/x.flac', updatedTs: 9 },
    ];
    const folderA: ManagerListItem = { ...audio('A'), type: 'FOLDER', relativePath: 'A' };

    const renamed = index.rename(ROOT, folderA, 'C');
    await settle();
    scans[0].finish(readable());
    expect(await renamed).toBe('SUCCESS');
    let list = decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]);
    expect(list.map((entry) => [entry.uri, entry.relativePath, entry.parentRelativePath])).toEqual([
      [`${ROOT_DOC}/C/x.flac`, 'C/x.flac', '/C'],
      [`${ROOT_DOC}/top.flac`, 'top.flac', '/'],
    ]);

    files.delete.mockResolvedValueOnce({ outcome: 'SUCCESS' });
    const deleted = index.delete(ROOT, { ...folderA, name: 'C', uri: `${ROOT_DOC}/C`, relativePath: 'C' });
    await settle();
    scans[1].finish(readable());
    expect(await deleted).toBe('SUCCESS');
    list = decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]);
    expect(list.map((entry) => entry.relativePath)).toEqual(['top.flac']);
  });

  // ClickUp 1amndjnuzj0: the iPhone's folder lists a name with its accents apart from their letters (NFD).
  it('keeps a recording in my recordings through renames to accented names, as the iPhone lists them', async () => {
    const root = 'file:///Files/Recordings';
    const onIphone = (relativePath: string, isDirectory: boolean): FolderScan['entries'][number] => {
      const path = relativePath.normalize('NFD');
      const slash = path.lastIndexOf('/');
      return {
        uri: `${root}/${path}`,
        parentUri: slash < 0 ? root : `${root}/${path.slice(0, slash)}`,
        relativePath: path,
        name: path.slice(slash + 1),
        isDirectory,
        mimeType: isDirectory ? null : 'audio/flac',
        lastModified: 9,
      };
    };
    const inA = { ...owned('x.flac'), rootUri: root, uri: `${root}/A/x.flac`, relativePath: 'A/x.flac' };
    const store = memoryStore({ [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([inA]) });
    const { index, files, scans, writes, table } = setUp(store);
    answerFromSqlite({ table, writes });
    const renameTo = async (item: ManagerListItem, name: string, listed: FolderScan['entries']) => {
      const entry = listed[listed.length - 1];
      files.rename.mockResolvedValueOnce({ outcome: 'SUCCESS', uri: entry.uri, mimeType: null, lastModified: 9 });
      const renamed = index.rename(root, item, name);
      await settle();
      scans[scans.length - 1].finish(readable(listed));
      expect(await renamed).toBe('SUCCESS');
      return decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]).map((it) => it.uri);
    };

    const file = [onIphone('A', true), onIphone('A/Κύριε.flac', false)];
    const recording = { ...audio('x.flac', `${root}/A`, 'A/x.flac'), uri: inA.uri };
    expect(await renameTo(recording, 'Κύριε.flac', file)).toEqual([file[1].uri]);

    const folder = [onIphone('Πάσχα', true), onIphone('Πάσχα/Κύριε.flac', false)];
    const folderA: ManagerListItem = { ...audio('A'), type: 'FOLDER', relativePath: 'A' };
    expect(await renameTo(folderA, 'Πάσχα', folder)).toEqual([folder[1].uri]);

    const again = [onIphone('Μεγάλη Εβδομάδα', true), onIphone('Μεγάλη Εβδομάδα/Κύριε.flac', false)];
    const [row] = writes[writes.length - 1].rows;
    const folderB: ManagerListItem = { ...folderA, name: row.name, uri: row.docUri, relativePath: row.relativePath };
    expect(await renameTo(folderB, 'Μεγάλη Εβδομάδα', again)).toEqual([again[1].uri]);
  });

  // ClickUp 1amndjny1k5: an emoji is two characters to JavaScript and one to SQLite.
  it('keeps a recording in my recordings when its folder takes a name with an emoji, or goes into such a folder', async () => {
    const listed = (relativePath: string, isDirectory: boolean): FolderScan['entries'][number] => {
      const slash = relativePath.lastIndexOf('/');
      return {
        uri: `${ROOT_DOC}/${relativePath}`,
        parentUri: slash < 0 ? ROOT_DOC : `${ROOT_DOC}/${relativePath.slice(0, slash)}`,
        relativePath,
        name: relativePath.slice(slash + 1),
        isDirectory,
        mimeType: isDirectory ? null : 'audio/flac',
        lastModified: 9,
      };
    };
    const inFolder = (folder: string, name: string): OwnedRecordingEntry => ({
      ...owned(name),
      uri: `${ROOT_DOC}/${folder}/${name}`,
      relativePath: `${folder}/${name}`,
      parentRelativePath: `/${folder}`,
    });
    const store = memoryStore({
      [OWNED_RECORDINGS_KEY]: encodeOwnedRecordings([inFolder('A', 'x.flac'), inFolder('B', 'y.flac')]),
    });
    const { index, files, scans, writes, table } = setUp(store);
    answerFromSqlite({ table, writes });
    const places = () =>
      decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY])
        .map(({ uri, relativePath }) => [uri, relativePath])
        .sort();
    const folder = (name: string): ManagerListItem => ({ ...audio(name), type: 'FOLDER' });

    files.rename.mockResolvedValueOnce({ outcome: 'SUCCESS', uri: `${ROOT_DOC}/🎵 Πάσχα` });
    const renamed = index.rename(ROOT, folder('A'), '🎵 Πάσχα');
    await settle();
    const inEmoji = [listed('🎵 Πάσχα', true), listed('🎵 Πάσχα/x.flac', false)];
    scans[0].finish(readable([...inEmoji, listed('B', true), listed('B/y.flac', false)]));
    expect(await renamed).toBe('SUCCESS');
    expect(places()).toEqual([
      [`${ROOT_DOC}/B/y.flac`, 'B/y.flac'],
      [`${ROOT_DOC}/🎵 Πάσχα/x.flac`, '🎵 Πάσχα/x.flac'],
    ]);

    files.move.mockResolvedValueOnce({ moved: true, uri: `${ROOT_DOC}/🎵 Πάσχα/B` });
    const target = { uri: `${ROOT_DOC}/🎵 Πάσχα`, relativePath: '🎵 Πάσχα', displayPath: '/🎵 Πάσχα' };
    const moved = index.move(ROOT, folder('B'), target);
    await settle();
    scans[1].finish(readable([...inEmoji, listed('🎵 Πάσχα/B', true), listed('🎵 Πάσχα/B/y.flac', false)]));
    expect(await moved).toBe('SUCCESS');
    expect(places()).toEqual([
      [`${ROOT_DOC}/🎵 Πάσχα/B/y.flac`, '🎵 Πάσχα/B/y.flac'],
      [`${ROOT_DOC}/🎵 Πάσχα/x.flac`, '🎵 Πάσχα/x.flac'],
    ]);
  });
});
