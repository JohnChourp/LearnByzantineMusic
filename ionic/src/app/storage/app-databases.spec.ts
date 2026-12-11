import { SQLiteConnection } from '@capacitor-community/sqlite';

import notesRoom from '../../../../app/schemas/com.johnchourp.learnbyzantinemusic.notes.NotesDatabase/1.json';
import recordingsRoom from '../../../../app/schemas/com.johnchourp.learnbyzantinemusic.recordings.index.RecordingsDatabase/1.json';

import {
  AppDatabases,
  NOTES_SCHEMA,
  RECORDINGS_INDEX_SCHEMA,
  insertOrIgnoreStatement,
  schemaVersion,
} from './app-databases';

/** The SQLite schemas against the native Room ones, `app/schemas` (ClickUp 1amndjntq99). */
describe('the app databases', () => {
  const cases = [
    ['notes', NOTES_SCHEMA, notesRoom],
    ['recordings_index', RECORDINGS_INDEX_SCHEMA, recordingsRoom],
  ] as const;

  for (const [name, schema, room] of cases) {
    it(`creates ${name} exactly as Room did, at the same version`, () => {
      const entity = room.database.entities[0];
      const sql = (text: string) => text.replaceAll('${TABLE_NAME}', entity.tableName);
      expect(schema.table).toBe(entity.tableName);
      expect(schemaVersion(schema)).toBe(room.database.version);
      expect(schema.columns).toEqual(entity.fields.map((field) => field.columnName));
      expect(entity.primaryKey.columnNames).toEqual([schema.primaryKey]);
      expect(schema.versions[0].statements).toEqual([
        sql(entity.createSql),
        ...entity.indices.map((index) => sql(index.createSql)),
      ]);
    });
  }

  it('inserts a whole row, leaving one already there by its primary key', () => {
    expect(insertOrIgnoreStatement(NOTES_SCHEMA)).toBe(
      'INSERT OR IGNORE INTO `notes` (`id`, `title`, `body`, `createdAtEpochMs`, `updatedAtEpochMs`) ' +
        'VALUES (?, ?, ?, ?, ?)',
    );
  });

  it('opens each database again after the page is loaded anew, when the phone still holds it open', async () => {
    // The phone's side, which outlives a page: what is open, and its refusal to open it twice.
    const held = new Set<string>();
    const asked: string[] = [];
    const answer = async (method: string, { database = '' }: { database?: string }): Promise<object> => {
      asked.push(method);
      if (method === 'checkConnectionsConsistency') held.clear();
      if (method === 'createConnection') {
        if (held.has(database)) throw new Error(`CreateConnection: Connection ${database} already exists`);
        held.add(database);
      }
      return { result: false };
    };
    const plugin = new Proxy(
      {},
      {
        get:
          (_, method: string) =>
          (options = {}) =>
            answer(method, options),
      },
    );
    for (let page = 0; page < 2; page++) {
      const databases = new AppDatabases();
      Object.assign(databases, { sqlite: new SQLiteConnection(plugin) });
      await Promise.all([databases.connection(NOTES_SCHEMA), databases.connection(RECORDINGS_INDEX_SCHEMA)]);
      await databases.connection(NOTES_SCHEMA);
      expect([...held]).toEqual(['notes', 'recordings_index']);
    }
    // Once per page: a later one would close what this page has open.
    expect(asked.filter((method) => method === 'checkConnectionsConsistency')).toHaveLength(2);
  });
});
