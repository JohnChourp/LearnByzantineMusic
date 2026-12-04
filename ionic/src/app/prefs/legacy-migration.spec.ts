import { TestBed } from '@angular/core/testing';

import type { KeyValueStore } from '../settings/app-language';
import { NOTES_SCHEMA, RECORDINGS_INDEX_SCHEMA, type DatabaseSchema, type RowSink } from '../storage/app-databases';

import type { LegacyDataPlugin, LegacyEntry } from './legacy-data';
import {
  LEGACY_MIGRATION_KEY,
  LegacyMigration,
  TABLE_PAGE_SIZE,
  encodeLegacyValue,
  type MigrationReport,
} from './legacy-migration';

function memoryStore(): KeyValueStore & { values: Map<string, string> } {
  const values = new Map<string, string>();
  return {
    values,
    get: ({ key }) => Promise.resolve({ value: values.get(key) ?? null }),
    set: ({ key, value }) => {
      values.set(key, value);
      return Promise.resolve();
    },
  };
}

/** A table keyed by its primary key, as SQLite's `INSERT OR IGNORE` keeps it. */
function memorySink(): RowSink & { tables: Map<string, Map<unknown, readonly unknown[]>> } {
  const tables = new Map<string, Map<unknown, readonly unknown[]>>();
  return {
    tables,
    insertOrIgnore: (schema: DatabaseSchema, rows) => {
      const table = tables.get(schema.table) ?? tables.set(schema.table, new Map()).get(schema.table)!;
      const key = schema.columns.indexOf(schema.primaryKey);
      let inserted = 0;
      for (const row of rows) {
        if (table.has(row[key])) continue;
        table.set(row[key], row);
        inserted++;
      }
      return Promise.resolve(inserted);
    },
  };
}

/** What a v1.19.3 install leaves: the files, the Room tables (columns in Room's own order) and the grants. */
interface NativeInstall {
  files: Record<string, LegacyEntry[]>;
  tables: Record<string, { columns: string[]; rows: unknown[][] }>;
  grants: { uri: string; read: boolean; write: boolean }[];
}

function source(
  install: NativeInstall,
  fail?: { at: 'preferences' | 'table' },
): LegacyDataPlugin & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    readPreferences: ({ stores }) => {
      asked.push(...stores);
      if (fail?.at === 'preferences') return Promise.reject(new Error('preferences'));
      return Promise.resolve({
        stores: stores
          .filter((s) => s in install.files)
          .map((fileName) => ({ fileName, entries: install.files[fileName] })),
      });
    },
    readTable: ({ file, table, offset, limit }) => {
      if (fail?.at === 'table') return Promise.reject(new Error('table'));
      const found = install.tables[`${file}/${table}`];
      if (!found) return Promise.resolve({ exists: false, rows: [] });
      return Promise.resolve({ exists: true, columns: found.columns, rows: found.rows.slice(offset, offset + limit) });
    },
    persistedUriPermissions: () => Promise.resolve({ grants: install.grants }),
  };
}

const NOTE_COLUMNS = ['id', 'title', 'body', 'createdAtEpochMs', 'updatedAtEpochMs'];

function v1193(): NativeInstall {
  return {
    files: {
      learn_byzantine_music_settings: [
        { key: 'app_font_step', type: 'INT', value: 80 },
        { key: 'app_language_code', type: 'STRING', value: 'en' },
        { key: 'app_language_onboarding_completed', type: 'BOOLEAN', value: true },
        { key: 'app_theme_mode', type: 'STRING', value: 'dark' },
        { key: 'favorite_topic_ids', type: 'STRING_SET', value: ['zeta', 'alpha'] },
        { key: 'metronome_vibrate', type: 'BOOLEAN', value: false },
      ],
      learn_byzantine_music_notes: [
        { key: 'notes_folder_tree_uri', type: 'STRING', value: 'content://tree/notes' },
        { key: 'notes_last_sync_epoch_ms', type: 'LONG', value: '1796000000000' },
      ],
      learn_byzantine_music_recordings: [
        { key: 'recordings_folder_tree_uri', type: 'STRING', value: 'content://tree/rec' },
      ],
      eight_modes_base_shift_prefs: [{ key: 'mode_base_shift_moria_first_mode', type: 'INT', value: -4 }],
      learn_byzantine_music_lectern_pages: [
        { key: `lectern_pages_${'b'.repeat(64)}`, type: 'STRING', value: '{"v":1}' },
      ],
      learn_byzantine_music_practice: [{ key: 'practice_log', type: 'STRING', value: '{"schemaVersion":1}' }],
      learn_byzantine_music_device: [{ key: 'notifications_permission_asked', type: 'BOOLEAN', value: true }],
    },
    tables: {
      'notes.db/notes': {
        // Room's order differs from the schema's: the move goes by name.
        columns: ['title', 'id', 'body', 'updatedAtEpochMs', 'createdAtEpochMs'],
        rows: [
          ['Πρώτη', 'n1', 'Κείμενο', 20, 10],
          ['Δεύτερη', 'n2', '', 40, 30],
        ],
      },
    },
    grants: [{ uri: 'content://tree/rec', read: true, write: true }],
  };
}

describe('the move of the native app data', () => {
  let migration: LegacyMigration;
  let settings: ReturnType<typeof memoryStore>;
  let device: ReturnType<typeof memoryStore>;
  let sink: ReturnType<typeof memorySink>;

  function useInstall(
    install: NativeInstall,
    options: { android?: boolean; fail?: { at: 'preferences' | 'table' } } = {},
  ) {
    const plugin = source(install, options.fail);
    migration.useParts({ source: plugin, settings, device, sink, android: options.android ?? true });
    return plugin;
  }

  beforeEach(() => {
    migration = TestBed.inject(LegacyMigration);
    settings = memoryStore();
    device = memoryStore();
    sink = memorySink();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('stores every native type as Preferences keeps it, a set sorted', () => {
    expect(encodeLegacyValue({ key: 'a', type: 'INT', value: -4 })).toBe('-4');
    expect(encodeLegacyValue({ key: 'a', type: 'LONG', value: '9007199254740993' })).toBe('9007199254740993');
    expect(encodeLegacyValue({ key: 'a', type: 'BOOLEAN', value: false })).toBe('false');
    expect(encodeLegacyValue({ key: 'a', type: 'STRING', value: '' })).toBe('');
    expect(encodeLegacyValue({ key: 'a', type: 'STRING_SET', value: ['b', 'a'] })).toBe('["a","b"]');
  });

  it('moves every key under its own name, to the settings or this phone, and the notes by column name', async () => {
    const plugin = useInstall(v1193());
    const report = await migration.runOnce();

    expect(plugin.asked).toHaveLength(12);
    expect(Object.fromEntries(settings.values)).toEqual({
      app_font_step: '80',
      app_language_code: 'en',
      app_language_onboarding_completed: 'true',
      app_theme_mode: 'dark',
      favorite_topic_ids: '["alpha","zeta"]',
      metronome_vibrate: 'false',
      mode_base_shift_moria_first_mode: '-4',
      [`lectern_pages_${'b'.repeat(64)}`]: '{"v":1}',
      practice_log: '{"schemaVersion":1}',
    });
    expect(device.values.get('notes_folder_tree_uri')).toBe('content://tree/notes');
    expect(device.values.get('notes_last_sync_epoch_ms')).toBe('1796000000000');
    expect(device.values.get('recordings_folder_tree_uri')).toBe('content://tree/rec');
    expect(device.values.get('notifications_permission_asked')).toBe('true');
    expect([...sink.tables.get('notes')!.values()]).toEqual([
      ['n1', 'Πρώτη', 'Κείμενο', 10, 20],
      ['n2', 'Δεύτερη', '', 30, 40],
    ]);
    expect(report).toMatchObject<Partial<MigrationReport>>({
      outcome: 'moved',
      keysCopied: 13,
      keysKept: 0,
      unregistered: [],
      rows: { notes: 2, recordings_index: 0 },
      folderGrants: { recordings_folder_tree_uri: true, notes_folder_tree_uri: false },
    });
    expect(JSON.parse(device.values.get(LEGACY_MIGRATION_KEY)!)).toMatchObject({ outcome: 'moved', keysCopied: 13 });
  });

  it('runs once: a second launch reads nothing and changes nothing', async () => {
    useInstall(v1193());
    await migration.runOnce();
    const before = [new Map(settings.values), new Map(device.values), sink.tables.get('notes')!.size];

    const plugin = useInstall(v1193());
    await expect(migration.runOnce()).resolves.toMatchObject({ outcome: 'already-done' });
    expect(plugin.asked).toEqual([]);
    expect([settings.values, device.values, sink.tables.get('notes')!.size]).toEqual(before);
  });

  it('after a move cut short, runs whole again and changes nothing it already did', async () => {
    useInstall(v1193(), { fail: { at: 'table' } });
    await expect(migration.runOnce()).resolves.toMatchObject({ outcome: 'failed', error: 'Error: table' });
    expect(device.values.has(LEGACY_MIGRATION_KEY)).toBe(false);
    expect(settings.values.get('app_font_step')).toBe('80');

    useInstall(v1193());
    const report = await migration.runOnce();
    expect(report).toMatchObject({ outcome: 'moved', keysCopied: 0, keysKept: 13, rows: { notes: 2 } });
    expect(sink.tables.get('notes')!.size).toBe(2);
  });

  it('keeps what this app already holds, a key or a note', async () => {
    settings.values.set('app_theme_mode', 'high_contrast');
    await sink.insertOrIgnore(NOTES_SCHEMA, [['n1', 'Νεότερη', 'x', 1, 99]]);
    useInstall(v1193());
    const report = await migration.runOnce();
    expect(settings.values.get('app_theme_mode')).toBe('high_contrast');
    expect(sink.tables.get('notes')!.get('n1')).toEqual(['n1', 'Νεότερη', 'x', 1, 99]);
    expect(report).toMatchObject({ keysKept: 1, keysCopied: 12, rows: { notes: 1 } });
  });

  it('reads a long table page by page, and moves the recordings index too', async () => {
    const install = v1193();
    const rows = Array.from({ length: TABLE_PAGE_SIZE * 2 + 3 }, (_, i) => [
      `content://doc/${String(i).padStart(5, '0')}`,
      'content://tree/rec',
      'content://tree/rec',
      `${i}.flac`,
      `${i}.flac`,
      `${i}.flac`,
      0,
      1,
      null,
      i,
      i,
      'flac',
    ]);
    install.tables['recordings_index.db/recordings_index'] = { columns: [...RECORDINGS_INDEX_SCHEMA.columns], rows };
    useInstall(install);
    await expect(migration.runOnce()).resolves.toMatchObject({ rows: { recordings_index: rows.length } });
    expect(sink.tables.get('recordings_index')!.get('content://doc/00000')).toEqual(rows[0]);
  });

  it('names a key the registry does not know, and moves it all the same', async () => {
    const install = v1193();
    install.files['learn_byzantine_music_settings'].push({ key: 'old_unknown', type: 'INT', value: 1 });
    useInstall(install);
    const report = await migration.runOnce();
    expect(report.unregistered).toEqual(['learn_byzantine_music_settings:old_unknown']);
    expect(settings.values.get('old_unknown')).toBe('1');
  });

  it('refuses a Room table without a column of the schema', async () => {
    const install = v1193();
    install.tables['notes.db/notes'].columns = NOTE_COLUMNS.slice(0, 4);
    useInstall(install);
    await expect(migration.runOnce()).resolves.toMatchObject({ outcome: 'failed' });
    expect(device.values.has(LEGACY_MIGRATION_KEY)).toBe(false);
  });

  it('on a fresh install, moves nothing and marks the move done', async () => {
    useInstall({ files: {}, tables: {}, grants: [] });
    const report = await migration.runOnce();
    expect(report).toMatchObject({ outcome: 'moved', keysCopied: 0, rows: { notes: 0, recordings_index: 0 } });
    expect(report.folderGrants).toEqual({ recordings_folder_tree_uri: null, notes_folder_tree_uri: null });
    expect(device.values.has(LEGACY_MIGRATION_KEY)).toBe(true);
  });

  it('does nothing off Android, and never throws when the native files cannot be read', async () => {
    const plugin = useInstall(v1193(), { android: false });
    await expect(migration.runOnce()).resolves.toMatchObject({ outcome: 'not-android' });
    expect(plugin.asked).toEqual([]);

    useInstall(v1193(), { fail: { at: 'preferences' } });
    await expect(migration.runOnce()).resolves.toMatchObject({ outcome: 'failed', error: 'Error: preferences' });
    expect(settings.values.size).toBe(0);
  });
});
