import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';

import type { KeyValueStore } from '../settings/app-language';
import { AppDatabases, DATABASE_SCHEMAS, type DatabaseSchema, type RowSink } from '../storage/app-databases';

import { NATIVE_STORES, groupOfStore, registeredKey, DEVICE_GROUP } from './app-prefs';
import { LegacyData, type LegacyDataPlugin, type LegacyEntry } from './legacy-data';
import { AppPrefStores } from './pref-stores';

/**
 * Set once the native app's data has moved, in this phone's own preferences file: its value is the report of that
 * move. A backup of the native app restored on a new phone brings no such key, so its data moves there too.
 */
export const LEGACY_MIGRATION_KEY = 'legacy_migration_v1_done';

/** Rows read from a Room table at a time. */
export const TABLE_PAGE_SIZE = 500;

/** The native folder keys whose permission this app must still hold after the update. */
export const FOLDER_KEYS = ['recordings_folder_tree_uri', 'notes_folder_tree_uri'] as const;

export interface MigrationReport {
  outcome: 'not-android' | 'already-done' | 'moved' | 'failed';
  /** Keys written, and keys this app already had, which were left as they are. */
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

function emptyReport(outcome: MigrationReport['outcome']): MigrationReport {
  return { outcome, keysCopied: 0, keysKept: 0, unregistered: [], rows: {}, folderGrants: {} };
}

/**
 * The move of an Android user's data from the native app, once, at the first launch after the update from Google
 * Play (decision 2 of subtask 00; ClickUp 1amndjntq99):
 *
 * - Every key of the twelve native preferences files, under its own name, into this app's settings or device file
 *   (`app-prefs.ts`). A key this app already holds keeps its value.
 * - Every row of the notes and of the recordings index, into the same tables (`app-databases.ts`), with
 *   `INSERT OR IGNORE`: a row already there by its primary key stays as it is.
 * - Last, the key [LEGACY_MIGRATION_KEY]. A move cut short runs again whole at the next launch, and changes
 *   nothing it already did; one that completed never runs again.
 *
 * The old files are only read. A move that fails is logged, the app starts all the same, and the move is tried
 * again at the next launch.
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

  /** Moves the data unless it has moved already. Never throws: a failure is in the report and in the log. */
  async runOnce(): Promise<MigrationReport> {
    if (!this.isAndroid()) return emptyReport('not-android');
    try {
      if ((await this.device.get({ key: LEGACY_MIGRATION_KEY })).value !== null) {
        return emptyReport('already-done');
      }
      const report = emptyReport('moved');
      await this.movePreferences(report);
      for (const schema of DATABASE_SCHEMAS) {
        report.rows[schema.name] = await this.moveTable(schema);
      }
      await this.checkFolderGrants(report);
      await this.device.set({
        key: LEGACY_MIGRATION_KEY,
        value: JSON.stringify({ at: new Date().toISOString(), ...report }),
      });
      if (report.unregistered.length > 0) {
        console.warn('Moved native preferences the registry does not know:', report.unregistered);
      }
      return report;
    } catch (error) {
      console.error('The native app data could not be moved; trying again at the next launch.', error);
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
        if ((await target.get({ key: entry.key })).value !== null) {
          report.keysKept++;
          continue;
        }
        await target.set({ key: entry.key, value: encodeLegacyValue(entry) });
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

  private async checkFolderGrants(report: MigrationReport): Promise<void> {
    const { grants } = await this.source.persistedUriPermissions();
    for (const key of FOLDER_KEYS) {
      const folder = (await this.device.get({ key })).value;
      report.folderGrants[key] =
        folder === null ? null : grants.some((grant) => grant.uri === folder && grant.read && grant.write);
    }
  }
}
