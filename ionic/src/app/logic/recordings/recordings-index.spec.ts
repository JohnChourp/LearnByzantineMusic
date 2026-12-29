import { localMillis } from './recording-names';
import {
  type ManagerListItem,
  audioPathsQuery,
  audioUnderPathQuery,
  type ScannedEntry,
  displayPath,
  folderPageQuery,
  indexRowsOf,
  itemOfRow,
  itemsQuery,
  moveCandidates,
  moveTargetsOf,
  parentPathOf,
  renameStartText,
  renameTarget,
  searchPattern,
} from './recordings-index';

const ROOT = 'content://tree/root';
const ROOT_DOC = 'content://tree/root/document/root';
const IPHONE_ROOT = 'file:///Files/Recordings/';

function scanned(relativePath: string, isDirectory: boolean, lastModified = 1000): ScannedEntry {
  const slash = relativePath.lastIndexOf('/');
  const parent = slash < 0 ? '' : relativePath.slice(0, slash);
  return {
    uri: `${ROOT_DOC}/${relativePath}`,
    parentUri: parent === '' ? ROOT_DOC : `${ROOT_DOC}/${parent}`,
    relativePath,
    name: relativePath.slice(slash + 1),
    isDirectory,
    mimeType: isDirectory ? 'vnd.android.document/directory' : 'audio/flac',
    lastModified,
  };
}

function item(type: ManagerListItem['type'], relativePath: string, parentUri = ROOT_DOC): ManagerListItem {
  return {
    type,
    name: relativePath.slice(relativePath.lastIndexOf('/') + 1),
    uri: `${ROOT_DOC}/${relativePath}`,
    parentUri,
    mimeType: null,
    relativePath,
    createdTs: 0,
    updatedTs: 0,
  };
}

/** The native `RecordingsIndexer` and `RecordingIndexDao`, as rows of `recordings_index` (ClickUp 1amndjntq9a, PR 3). */
describe('the recordings index', () => {
  it('keeps folders and audio files only, with the native columns', () => {
    const rows = indexRowsOf(ROOT, [
      scanned('Hymn', true, 500),
      scanned('Hymn/recording_20250102_030405.FLAC', false, 9000),
      scanned('Hymn/notes.txt', false),
      scanned(' Take One.m4a', false, 7000),
    ]);

    expect(rows.map((row) => row.relativePath)).toEqual([
      'Hymn',
      'Hymn/recording_20250102_030405.FLAC',
      ' Take One.m4a',
    ]);
    expect(rows[0]).toEqual({
      docUri: `${ROOT_DOC}/Hymn`,
      rootUri: ROOT,
      parentUri: ROOT_DOC,
      relativePath: 'Hymn',
      name: 'Hymn',
      nameNormalized: 'hymn',
      isDirectory: 1,
      isAudio: 0,
      mimeType: 'vnd.android.document/directory',
      createdTs: 500,
      updatedTs: 500,
      fileExtension: null,
    });
    // A recording's creation time comes from its name, in the phone's zone.
    expect(rows[1].createdTs).toBe(localMillis({ year: 2025, month: 1, day: 2, hour: 3, minute: 4, second: 5 }));
    expect(rows[1].updatedTs).toBe(9000);
    expect(rows[1].fileExtension).toBe('flac');
    expect(rows[1].isAudio).toBe(1);
    // Any other name falls back to its last change, and the search name follows the app's one search rule.
    expect(rows[2].createdTs).toBe(7000);
    expect(rows[2].nameNormalized).toBe('take one.m4a');
  });

  // ClickUp 1amndjnuzj0: the iPhone's folder hands back a name with its accents apart from their letters (NFD).
  it("keeps the iPhone's names composed, and leaves their addresses alone", () => {
    const [folder, file] = indexRowsOf(IPHONE_ROOT, [
      scanned('Ήχος Α΄'.normalize('NFD'), true),
      scanned('Ήχος Α΄/Κύριε.m4a'.normalize('NFD'), false),
    ]);
    expect([folder.name, folder.relativePath]).toEqual(['Ήχος Α΄', 'Ήχος Α΄'].map((text) => text.normalize('NFC')));
    expect(file.relativePath).toBe('Ήχος Α΄/Κύριε.m4a'.normalize('NFC'));
    expect(file.docUri).toBe(`${ROOT_DOC}/${'Ήχος Α΄/Κύριε.m4a'.normalize('NFD')}`);
  });

  it("keeps Android's paths as listed, so two folders that differ only in how their accents are stored stay apart", () => {
    const [own, copied] = ['Ήχος'.normalize('NFC'), 'Ήχος'.normalize('NFD')];
    const paths = [own, copied, `${copied}/Α`, `${copied}/Κύριε.m4a`.normalize('NFD')];
    const rows = indexRowsOf(
      ROOT,
      paths.map((path) => scanned(path, !path.endsWith('.m4a'))),
    );
    expect(rows.map((row) => row.relativePath)).toEqual(paths);
    expect(new Set(rows.slice(0, 2).map((row) => row.nameNormalized))).toEqual(new Set(['ηχοσ']));
  });

  it('searches every name when blank, else the names that contain the text', () => {
    expect(searchPattern('   ')).toBe('%');
    expect(searchPattern(' AbC ')).toBe('%abc%');
    // LIKE's wildcards and its escape match only themselves.
    expect(searchPattern('_take%')).toBe('%\\_take\\%%');
    expect(searchPattern('a\\b')).toBe('%a\\\\b%');
  });

  it('finds a name with or without its accents, in either case and in either form', () => {
    for (const form of ['NFC', 'NFD'] as const) {
      const [row] = indexRowsOf(ROOT, [scanned('Μεγάλος Ύμνος'.normalize(form), true)]);
      for (const typed of ['Μεγάλος', 'μεγάλος', 'μεγαλοσ', 'ΜΕΓΑΛΟΣ ΥΜΝΟΣ', 'ύμνος'.normalize('NFD')])
        expect(row.nameNormalized, `${typed} in ${form}`).toContain(searchPattern(typed).slice(1, -1));
    }
  });

  it('orders accented names among the rest', () => {
    const names = ['Ωδές', 'Ήχος', 'Αναστασιματάριο', 'Όρθρος', 'Άγιος', 'Κύριε'];
    const rows = indexRowsOf(
      ROOT,
      names.map((name) => scanned(name, true)),
    );
    const byName = [...rows].sort((one, other) => (one.nameNormalized < other.nameNormalized ? -1 : 1));
    expect(byName.map((row) => row.name)).toEqual(['Άγιος', 'Αναστασιματάριο', 'Ήχος', 'Κύριε', 'Όρθρος', 'Ωδές']);
  });

  it('finds every recording of a folder', () => {
    expect(audioPathsQuery(ROOT)).toEqual({
      statement: 'SELECT relativePath FROM recordings_index WHERE rootUri = ? AND isAudio = 1',
      values: [ROOT],
    });
  });

  it('lists every folder and recording of a folder in the order the scan wrote them', () => {
    expect(itemsQuery(ROOT)).toEqual({
      statement:
        'SELECT docUri, relativePath, name, isDirectory, mimeType, updatedTs FROM recordings_index ' +
        'WHERE rootUri = ? ORDER BY rowid',
      values: [ROOT],
    });
  });

  it('finds the recordings below a folder without matching a folder that only starts with its name', () => {
    expect(audioUnderPathQuery(ROOT, 'A/B')).toEqual({
      statement:
        'SELECT docUri, parentUri, relativePath, updatedTs FROM recordings_index ' +
        'WHERE rootUri = ? AND isAudio = 1 AND substr(relativePath, 1, ?) = ?',
      values: [ROOT, 4, 'A/B/'],
    });
  });

  it('reads a page of a folder with the native order and filter', () => {
    const query = folderPageQuery({
      rootUri: ROOT,
      parentUri: ROOT_DOC,
      search: 'take',
      sort: 'CREATED',
      filter: 'AUDIO',
      limit: 60,
      offset: 120,
    });
    expect(query.statement).toContain('ORDER BY isDirectory DESC, createdTs DESC, nameNormalized COLLATE NOCASE ASC');
    expect(query.statement).toContain('LIMIT ? OFFSET ?');
    expect(query.statement).toContain("LIKE ? ESCAPE '\\'");
    expect(query.values).toEqual([ROOT, ROOT_DOC, '%take%', 2, 2, 2, 60, 120]);
    expect(folderPageQuery({ ...pageOf('NAME', 'ALL') }).statement).toContain(
      'ORDER BY isDirectory DESC, nameNormalized COLLATE NOCASE ASC, relativePath COLLATE NOCASE ASC',
    );
    expect(folderPageQuery({ ...pageOf('UPDATED', 'FOLDERS') }).values.slice(3, 6)).toEqual([1, 1, 1]);
  });

  it('turns a row into a list item, with SQLite numbers as booleans', () => {
    const [row] = indexRowsOf(ROOT, [scanned('Hymn', true)]);
    expect(itemOfRow(row).type).toBe('FOLDER');
    expect(itemOfRow({ ...row, isDirectory: 0 }).type).toBe('AUDIO_FILE');
  });

  it('offers the root first, then every folder, and never where the item cannot go', () => {
    const targets = moveTargetsOf(ROOT_DOC, [
      { docUri: `${ROOT_DOC}/A`, relativePath: 'A' },
      { docUri: `${ROOT_DOC}/A/B`, relativePath: 'A/B' },
      { docUri: `${ROOT_DOC}/C`, relativePath: 'C' },
    ]);
    expect(targets.map((target) => target.displayPath)).toEqual(['/', '/A', '/A/B', '/C']);

    // A folder: not where it is, not into itself, not into a folder inside it.
    const folderA = item('FOLDER', 'A');
    expect(moveCandidates(targets, folderA, '').map((target) => target.displayPath)).toEqual(['/C']);
    // A recording in A: anywhere but A, and the search narrows it.
    const take = item('AUDIO_FILE', 'A/take.flac', `${ROOT_DOC}/A`);
    expect(moveCandidates(targets, take, '').map((target) => target.displayPath)).toEqual(['/', '/A/B', '/C']);
    expect(moveCandidates(targets, take, ' a/ ').map((target) => target.displayPath)).toEqual(['/A/B']);
  });

  it('offers accented folders in their place, and finds them with or without the accents', () => {
    const targets = moveTargetsOf(
      ROOT_DOC,
      ['Ήχος', 'Αναστασιματάριο', 'Αναστασιματάριο/Άλλα', 'Πάσχα'].map((path) => ({
        docUri: `${ROOT_DOC}/${path}`,
        relativePath: path,
      })),
    );
    const take = item('AUDIO_FILE', 'take.flac');
    const found = (search: string) => moveCandidates(targets, take, search).map((target) => target.displayPath);
    expect(found('')).toEqual(['/Αναστασιματάριο', '/Αναστασιματάριο/Άλλα', '/Ήχος', '/Πάσχα']);
    for (const typed of ['Πάσχα', 'πασχα', 'ΠΑΣΧΑ', 'πάσχα'.normalize('NFD')]) expect(found(typed)).toEqual(['/Πάσχα']);
  });

  it('shows paths and goes up as the native manager does', () => {
    expect(displayPath('')).toBe('/');
    expect(displayPath('A/B')).toBe('/A/B');
    expect(parentPathOf('A/B')).toBe('A');
    expect(parentPathOf('A')).toBe('');
  });

  it('renames a recording without touching its extension, and a folder by its whole name', () => {
    const take = item('AUDIO_FILE', 'recording_20250102_030405.flac');
    expect(renameStartText(take)).toBe('recording_20250102_030405');
    expect(renameTarget(take, ' Ήχος α/β ')).toBe('Ήχος α_β.flac');
    expect(renameTarget(take, '   ')).toBeNull();
    const folder = item('FOLDER', 'My.Folder');
    expect(renameStartText(folder)).toBe('My.Folder');
    expect(renameTarget(folder, 'Other.Name')).toBe('Other.Name');
    // As the index will have it: composed on the iPhone, as it was typed or pasted on Android.
    const pasted = 'Πάσχα'.normalize('NFD');
    expect(renameTarget({ ...folder, uri: `${IPHONE_ROOT}My.Folder/` }, pasted)).toBe('Πάσχα'.normalize('NFC'));
    expect(renameTarget(folder, pasted)).toBe(pasted);
  });
});

function pageOf(sort: 'NAME' | 'CREATED' | 'UPDATED', filter: 'ALL' | 'FOLDERS' | 'AUDIO') {
  return { rootUri: ROOT, parentUri: ROOT_DOC, search: '', sort, filter, limit: 10, offset: 0 };
}
