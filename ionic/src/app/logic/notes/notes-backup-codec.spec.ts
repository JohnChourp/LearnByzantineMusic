import type { NotesBackupError } from './notes-backup-codec';
import { CURRENT_SCHEMA_VERSION, decodeSnapshot, encodeSnapshot, snapshotFileName } from './notes-backup-codec';
import type { Note } from './notes-editor-sync';

function note(id: string, title: string, body: string, createdAtEpochMs: number, updatedAtEpochMs: number): Note {
  return { id, title, body, createdAtEpochMs, updatedAtEpochMs };
}

/** The native `NotesBackupVersionsTest.version1File`: a backup as the app has written it since its first notes. */
const VERSION_1_FILE = `{
  "schemaVersion": 1,
  "exportedAtEpochMs": 1758800000000,
  "notes": [
    {
      "id": "0b7f7f5e-2c55-4a39-9a8e-4f1f4b8d2c61",
      "title": "Εσπερινός ",
      "body": "Κύριε ἐκέκραξα\\nπρὸς σέ",
      "createdAtEpochMs": 1758700000000,
      "updatedAtEpochMs": 1758790000000
    },
    {
      "id": "9d3e2a10-7b4c-4c1e-8f7a-2b6d0e5f9a34",
      "title": "",
      "body": "",
      "createdAtEpochMs": 1758600000000,
      "updatedAtEpochMs": 1758600000000
    }
  ]
}`;

const VERSION_1_NOTES = [
  note('0b7f7f5e-2c55-4a39-9a8e-4f1f4b8d2c61', 'Εσπερινός ', 'Κύριε ἐκέκραξα\nπρὸς σέ', 1758700000000, 1758790000000),
  note('9d3e2a10-7b4c-4c1e-8f7a-2b6d0e5f9a34', '', '', 1758600000000, 1758600000000),
];

function refusal(json: string): string | null {
  try {
    decodeSnapshot(json);
    return null;
  } catch (error) {
    return (error as NotesBackupError).reason;
  }
}

describe('the notes backup file (native NotesBackupCodecTest, NotesBackupVersionsTest, NotesImportPolicyTest)', () => {
  it('reads a file of every version up to the current one, exactly', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(1);
    expect(decodeSnapshot(VERSION_1_FILE)).toEqual(VERSION_1_NOTES);
  });

  it('writes the very file the native app writes', () => {
    expect(encodeSnapshot(VERSION_1_NOTES, 1758800000000)).toBe(VERSION_1_FILE);
    expect(decodeSnapshot(encodeSnapshot([], 5))).toEqual([]);
  });

  it('reads the slashes that Android escapes, and a byte order mark before the file', () => {
    const file = VERSION_1_FILE.replace('Εσπερινός ', '1\\/2 \\u0391');
    expect(decodeSnapshot(`\uFEFF${file}`)[0].title).toBe('1/2 Α');
  });

  it('refuses a file of a newer app with its own error', () => {
    expect(refusal(VERSION_1_FILE.replace('"schemaVersion": 1', '"schemaVersion": 2'))).toBe('newer');
  });

  it('refuses a broken file whole, as invalid', () => {
    const broken = [
      '',
      '{ not json',
      '[]',
      'null',
      '{ "schemaVersion": 1 }',
      VERSION_1_FILE.replace('"schemaVersion": 1,', ''),
      VERSION_1_FILE.replace('"schemaVersion": 1', '"schemaVersion": 0'),
      VERSION_1_FILE.replace('9d3e2a10-7b4c-4c1e-8f7a-2b6d0e5f9a34', '  '),
      VERSION_1_FILE.replace('"updatedAtEpochMs": 1758600000000', '"updatedAtEpochMs": 0'),
      VERSION_1_FILE.replace('"createdAtEpochMs": 1758600000000,', ''),
      '{ "schemaVersion": 1, "notes": [7] }',
      VERSION_1_FILE.replace('"body": ""', '"body": {}'),
    ];
    expect(broken.map(refusal)).toEqual(broken.map(() => 'invalid'));
  });

  it('takes a missing title or text as empty', () => {
    const file = '{"schemaVersion":1,"notes":[{"id":" a ","createdAtEpochMs":1,"updatedAtEpochMs":2}]}';
    expect(decodeSnapshot(file)).toEqual([note('a', '', '', 1, 2)]);
  });

  it('gives the notes newest first, by change, then by creation, then by id', () => {
    const notes = [note('b', '', '', 1, 2), note('a', '', '', 1, 2), note('c', '', '', 2, 2), note('d', '', '', 1, 9)];
    expect(decodeSnapshot(encodeSnapshot(notes, 1)).map(({ id }) => id)).toEqual(['d', 'c', 'a', 'b']);
  });

  it('names a snapshot after its local time, to the millisecond', () => {
    expect(snapshotFileName(new Date(2026, 0, 9, 4, 5, 7, 8).getTime())).toBe(
      'notes_snapshot_20260109_040507_008.json',
    );
  });
});
