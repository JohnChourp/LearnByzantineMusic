import { Injectable } from '@angular/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';

/**
 * The app's SQLite databases, with the native Room schemas (`room-schemas/<database>-1.json`) table for table, column
 * for column and index for index (ClickUp 1amndjntq99), so a row moves from the native app unchanged.
 *
 * Each version's statements are added once and never edited: a later schema is a new version with its own
 * statements, which the plugin runs on a phone still at an older one.
 */
export interface DatabaseSchema {
  /** The plugin's name; on the phone the file is `<name>SQLite.db`, beside Room's own `<name>.db`. */
  name: string;
  /** The native Room file the user's rows come from. */
  roomFile: string;
  table: string;
  /** Its primary key, the order rows are read in. */
  primaryKey: string;
  columns: readonly string[];
  versions: readonly { toVersion: number; statements: readonly string[] }[];
}

export const NOTES_SCHEMA: DatabaseSchema = {
  name: 'notes',
  roomFile: 'notes.db',
  table: 'notes',
  primaryKey: 'id',
  columns: ['id', 'title', 'body', 'createdAtEpochMs', 'updatedAtEpochMs'],
  versions: [
    {
      toVersion: 1,
      statements: [
        'CREATE TABLE IF NOT EXISTS `notes` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `body` TEXT NOT NULL, ' +
          '`createdAtEpochMs` INTEGER NOT NULL, `updatedAtEpochMs` INTEGER NOT NULL, PRIMARY KEY(`id`))',
        'CREATE INDEX IF NOT EXISTS `index_notes_updatedAtEpochMs` ON `notes` (`updatedAtEpochMs`)',
        'CREATE INDEX IF NOT EXISTS `index_notes_createdAtEpochMs` ON `notes` (`createdAtEpochMs`)',
      ],
    },
  ],
};

/** The recordings index: rebuilt from the folder, so the backup rules leave it out, as the native ones do. */
export const RECORDINGS_INDEX_SCHEMA: DatabaseSchema = {
  name: 'recordings_index',
  roomFile: 'recordings_index.db',
  table: 'recordings_index',
  primaryKey: 'docUri',
  columns: [
    'docUri',
    'rootUri',
    'parentUri',
    'relativePath',
    'name',
    'nameNormalized',
    'isDirectory',
    'isAudio',
    'mimeType',
    'createdTs',
    'updatedTs',
    'fileExtension',
  ],
  versions: [
    {
      toVersion: 1,
      statements: [
        'CREATE TABLE IF NOT EXISTS `recordings_index` (`docUri` TEXT NOT NULL, `rootUri` TEXT NOT NULL, ' +
          '`parentUri` TEXT NOT NULL, `relativePath` TEXT NOT NULL, `name` TEXT NOT NULL, ' +
          '`nameNormalized` TEXT NOT NULL, `isDirectory` INTEGER NOT NULL, `isAudio` INTEGER NOT NULL, ' +
          '`mimeType` TEXT, `createdTs` INTEGER NOT NULL, `updatedTs` INTEGER NOT NULL, `fileExtension` TEXT, ' +
          'PRIMARY KEY(`docUri`))',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri` ON `recordings_index` (`rootUri`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_parentUri` ON `recordings_index` ' +
          '(`rootUri`, `parentUri`)',
        'CREATE UNIQUE INDEX IF NOT EXISTS `index_recordings_index_rootUri_relativePath` ON `recordings_index` ' +
          '(`rootUri`, `relativePath`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_isDirectory` ON `recordings_index` ' +
          '(`rootUri`, `isDirectory`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_isAudio` ON `recordings_index` ' +
          '(`rootUri`, `isAudio`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_nameNormalized` ON `recordings_index` ' +
          '(`rootUri`, `nameNormalized`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_createdTs` ON `recordings_index` ' +
          '(`rootUri`, `createdTs`)',
        'CREATE INDEX IF NOT EXISTS `index_recordings_index_rootUri_updatedTs` ON `recordings_index` ' +
          '(`rootUri`, `updatedTs`)',
      ],
    },
  ],
};

export const DATABASE_SCHEMAS: readonly DatabaseSchema[] = [NOTES_SCHEMA, RECORDINGS_INDEX_SCHEMA];

/** The latest version of [schema]. */
export function schemaVersion(schema: DatabaseSchema): number {
  return Math.max(...schema.versions.map((v) => v.toVersion));
}

/** `INSERT OR IGNORE` of a whole row: a row already there, by its primary key, stays as it is. */
export function insertOrIgnoreStatement(schema: DatabaseSchema): string {
  const columns = schema.columns.map((c) => `\`${c}\``).join(', ');
  const values = schema.columns.map(() => '?').join(', ');
  return `INSERT OR IGNORE INTO \`${schema.table}\` (${columns}) VALUES (${values})`;
}

/** Where rows are written; the SQLite databases on a phone, replaceable in tests. */
export interface RowSink {
  /** Inserts [rows] (values in the order of the schema's columns) in one transaction; returns how many were new. */
  insertOrIgnore(schema: DatabaseSchema, rows: readonly (readonly unknown[])[]): Promise<number>;
}

@Injectable({ providedIn: 'root' })
export class AppDatabases implements RowSink {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private readonly open = new Map<string, Promise<SQLiteDBConnection>>();
  private leftovers: Promise<unknown> | undefined;

  /** The open connection to [schema]'s database, created and brought to its latest version on first use. */
  connection(schema: DatabaseSchema): Promise<SQLiteDBConnection> {
    let connection = this.open.get(schema.name);
    if (!connection) {
      connection = this.connect(schema);
      this.open.set(schema.name, connection);
      // A failed open is tried again by the next caller.
      connection.catch(() => this.open.delete(schema.name));
    }
    return connection;
  }

  async insertOrIgnore(schema: DatabaseSchema, rows: readonly (readonly unknown[])[]): Promise<number> {
    if (rows.length === 0) return 0;
    const db = await this.connection(schema);
    const statement = insertOrIgnoreStatement(schema);
    const result = await db.executeSet(
      rows.map((values) => ({ statement, values: [...values] })),
      true,
    );
    return result.changes?.changes ?? 0;
  }

  private async connect(schema: DatabaseSchema): Promise<SQLiteDBConnection> {
    // A new language loads the app's page again, while the phone still holds what the page before had opened and
    // refuses to open it twice. Asked before this page opens anything, the plugin closes all of it.
    this.leftovers ??= this.sqlite.checkConnectionsConsistency().catch(() => undefined);
    await this.leftovers;
    await this.sqlite.addUpgradeStatement(
      schema.name,
      schema.versions.map((v) => ({ toVersion: v.toVersion, statements: [...v.statements] })),
    );
    const version = schemaVersion(schema);
    const existing = (await this.sqlite.isConnection(schema.name, false)).result;
    const db = existing
      ? await this.sqlite.retrieveConnection(schema.name, false)
      : await this.sqlite.createConnection(schema.name, false, 'no-encryption', version, false);
    await db.open();
    return db;
  }
}
