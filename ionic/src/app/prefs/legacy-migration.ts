import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import type { KeyValueStore } from '../settings/app-language';
import { AppDatabases, DATABASE_SCHEMAS, type DatabaseSchema, type RowSink } from '../storage/app-databases';

import { NATIVE_STORES, groupOfStore, registeredKey, DEVICE_GROUP } from './app-prefs';
import { LegacyData, type LegacyDataPlugin, type LegacyEntry } from './legacy-data';
import { AppPrefStores } from './pref-stores';

/**
 * Set once the native app's data has moved, in the settings file, which Google backup keeps together with the data
 * it describes: its value is the report of that move. A backup of this app restored on a new phone brings it, so
 * the native files restored beside it never move a second time over what the user changed since. A backup of the
 * native app brings no such key, so its data moves there too.
 */
export const LEGACY_MIGRATION_KEY = 'legacy_migration_v1_done';

/**
 * This phone's failed attempts, `{count, lastError, at}`, kept until the move succeeds: for a screen to say that the
 * old data could not be moved, while [LEGACY_MIGRATION_KEY] is missing.
 */
export const LEGACY_MIGRATION_FAILURES_KEY = 'legacy_migration_v1_failures';

/** How long the app waits for the move before it starts; past that, the move goes on behind the first screen. */
export const MIGRATION_START_TIMEOUT_MS = 10_000;

/**
 * Decision 3 of subtask 00: MP3 and opus are gone, and whoever had chosen one records in m4a. The native app already
 * recorded MP3 as M4A, having no MP3 encoder.
 */
export const RECORDINGS_FORMAT_KEY = 'recordings_output_format';
const RETIRED_FORMATS: ReadonlySet<string> = new Set(['MP3', 'OPUS']);
export const RETIRED_FORMAT_REPLACEMENT = 'M4A';

export interface MigrationFailures {
  count: number;
  lastError: string;
  at: string;
}

/** Rows read from a Room table at a time. */
export const TABLE_PAGE_SIZE = 500;

/** The native folder keys whose permission this app must still hold after the update. */
export const FOLDER_KEYS = ['recordings_folder_tree_uri', 'notes_folder_tree_uri'] as const;

export interface MigrationReport {
  outcome: 'not-android' | 'already-done' | 'moved' | 'failed' | 'timed-out';
  /** Keys written, and keys that already held the native value. */
  keysCopied: number;
  keysKept: number;
  /** Old keys the registry does not know: moved all the same, named here to be looked at. */
  unregistered: string[];
  /** New rows per database; a row already there by its primary key stays as it is. */
  rows: Record<string, number>;
  /** Per folder key: whether the permission for its stored folder is still held; null without a folder. */
  folderGrants: Record<string, boolean | null>;
  error?: string;
}

/**
 * A preferences value as this app stores it. Capacitor's `Preferences` keeps strings: a number as its digits, a
 * flag as `true` or `false`, a set of strings as a JSON array (sorted), and a string as it is.
 */
export function encodeLegacyValue(entry: LegacyEntry): string {
  switch (entry.type) {
    case 'INT':
      return String(entry.value);
    case 'BOOLEAN':
      return entry.value ? 'true' : 'false';
    case 'STRING_SET':
      return JSON.stringify([...entry.value].sort());
    default:
      return entry.value;
  }
}

/** The value a native entry is stored as here: [encodeLegacyValue], with a retired recording format settled. */
export function migratedValue(entry: LegacyEntry): string {
  const value = encodeLegacyValue(entry);
  return entry.key === RECORDINGS_FORMAT_KEY && RETIRED_FORMATS.has(value) ? RETIRED_FORMAT_REPLACEMENT : value;
}

function emptyReport(outcome: MigrationReport['outcome']): MigrationReport {
  return { outcome, keysCopied: 0, keysKept: 0, unregistered: [], rows: {}, folderGrants: {} };
}

/**
 * The move of an Android user's data from the native app, once, at the first launch after the update from Google
 * Play (decision 2 of subtask 00; ClickUp 1amndjntq99):
 *
 * - Every key of the twelve native preferences files, under its own name, into this app's settings or device file
 *   (`app-prefs.ts`). Until the move has completed the native value wins: whatever this app holds by then is what
 *   a move cut short already wrote, or a default the first screens saved while the move had failed.
 * - A retired recording format (MP3, opus) becomes m4a ([migratedValue]).
 * - Every row of the notes and of the recordings index, into the same tables (`app-databases.ts`), with
 *   `INSERT OR IGNORE`: a row already there by its primary key came from the same move, or was edited since.
 * - Last, the key [LEGACY_MIGRATION_KEY]. A move cut short runs again whole at the next launch, and changes
 *   nothing it already did; one that completed never runs again.
 *
 * The old files are only read. A move that fails is logged and counted ([LEGACY_MIGRATION_FAILURES_KEY]), the app
 * starts all the same, and the move is tried again at the next launch.
 */
@Injectable({ providedIn: 'root' })
export class LegacyMigration {
  private source: LegacyDataPlugin = LegacyData;
  private stores = inject(AppPrefStores);
  private settings: KeyValueStore = this.stores.settings;
  private device: KeyValueStore = this.stores.device;
  private sink: RowSink = inject(AppDatabases);
  private isAndroid = (): boolean => Capacitor.getPlatform() === 'android';

  /** For tests: what is read and where it is written. */
  useParts(parts: {
    source: LegacyDataPlugin;
    settings: KeyValueStore;
    device: KeyValueStore;
    sink: RowSink;
    android: boolean;
  }): void {
    this.source = parts.source;
    this.settings = parts.settings;
    this.device = parts.device;
    this.sink = parts.sink;
    this.isAndroid = () => parts.android;
  }

  /**
   * [runOnce], waited for at most [timeoutMs]: the app's start never hangs on a native call. A move that takes
   * longer goes on, and what it writes still wins over the first screens' defaults (see the class header).
   */
  runWithin(timeoutMs: number): Promise<MigrationReport> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<MigrationReport>((resolve) => {
      timer = setTimeout(() => {
        console.error(`The native app data is still moving after ${timeoutMs} ms; the app starts meanwhile.`);
        resolve(emptyReport('timed-out'));
      }, timeoutMs);
    });
    return Promise.race([this.runOnce(), late]).finally(() => clearTimeout(timer));
  }

  /** This phone's failed attempts, or null when there were none. */
  async failures(): Promise<MigrationFailures | null> {
    const stored = (await this.device.get({ key: LEGACY_MIGRATION_FAILURES_KEY })).value;
    if (stored === null) return null;
    try {
      return JSON.parse(stored) as MigrationFailures;
    } catch {
      return null;
    }
  }

  /** Moves the data unless it has moved already. Never throws: a failure is in the report and in the log. */
  async runOnce(): Promise<MigrationReport> {
    if (!this.isAndroid()) return emptyReport('not-android');
    try {
      if ((await this.settings.get({ key: LEGACY_MIGRATION_KEY })).value !== null) {
        return emptyReport('already-done');
      }
      const report = emptyReport('moved');
      await this.movePreferences(report);
      for (const schema of DATABASE_SCHEMAS) {
        report.rows[schema.name] = await this.moveTable(schema);
      }
      await this.checkFolderGrants(report);
      await this.settings.set({
        key: LEGACY_MIGRATION_KEY,
        value: JSON.stringify({ at: new Date().toISOString(), ...report }),
      });
      if (report.unregistered.length > 0) {
        console.warn('Moved native preferences the registry does not know:', report.unregistered);
      }
      return report;
    } catch (error) {
      console.error('The native app data could not be moved; trying again at the next launch.', error);
      await this.countFailure(String(error));
      return { ...emptyReport('failed'), error: String(error) };
    }
  }

  private async movePreferences(report: MigrationReport): Promise<void> {
    const byFile = new Map(NATIVE_STORES.map((store) => [store.fileName, store.name]));
    const { stores } = await this.source.readPreferences({ stores: [...byFile.keys()] });
    for (const { fileName, entries } of stores) {
      const storeName = byFile.get(fileName);
      if (storeName === undefined) throw new Error(`a preferences file that was not asked for: ${fileName}`);
      const target = groupOfStore(storeName) === DEVICE_GROUP ? this.device : this.settings;
      for (const entry of entries) {
        if (!registeredKey(entry.key)) report.unregistered.push(`${fileName}:${entry.key}`);
        const value = migratedValue(entry);
        if ((await target.get({ key: entry.key })).value === value) {
          report.keysKept++;
          continue;
        }
        await target.set({ key: entry.key, value });
        report.keysCopied++;
      }
    }
  }

  private async moveTable(schema: DatabaseSchema): Promise<number> {
    let inserted = 0;
    for (let offset = 0; ; offset += TABLE_PAGE_SIZE) {
      const page = await this.source.readTable({
        file: schema.roomFile,
        table: schema.table,
        orderBy: schema.primaryKey,
        offset,
        limit: TABLE_PAGE_SIZE,
      });
      if (!page.exists || page.rows.length === 0) return inserted;
      const positions = schema.columns.map((column) => {
        const position = page.columns?.indexOf(column) ?? -1;
        if (position < 0) throw new Error(`${schema.roomFile}: ${schema.table} has no column ${column}`);
        return position;
      });
      inserted += await this.sink.insertOrIgnore(
        schema,
        page.rows.map((row) => positions.map((position) => row[position] ?? null)),
      );
      if (page.rows.length < TABLE_PAGE_SIZE) return inserted;
    }
  }

  /** Counts a failed attempt; a store that cannot be written either leaves the count as it was. */
  private async countFailure(lastError: string): Promise<void> {
    try {
      const count = ((await this.failures())?.count ?? 0) + 1;
      const failures: MigrationFailures = { count, lastError, at: new Date().toISOString() };
      await this.device.set({ key: LEGACY_MIGRATION_FAILURES_KEY, value: JSON.stringify(failures) });
    } catch (error) {
      console.error('The failed move could not be counted.', error);
    }
  }

  private async checkFolderGrants(report: MigrationReport): Promise<void> {
    const { grants } = await this.source.persistedUriPermissions();
    for (const key of FOLDER_KEYS) {
      const folder = (await this.device.get({ key })).value;
      report.folderGrants[key] =
        folder === null ? null : grants.some((grant) => grant.uri === folder && grant.read && grant.write);
    }
  }
}
