import {
  MAX_OWNED_ENTRIES,
  type OwnedRecordingEntry,
  decodeOwnedRecordings,
  encodeOwnedRecordings,
  recentEntries,
  registerEntry,
  relinkUnderFolder,
  removeEntry,
  removeUnderFolder,
  updateIfTracked,
} from './owned-recordings';

function entry(name: string, createdTs: number, rootUri = 'content://tree/root'): OwnedRecordingEntry {
  return {
    rootUri,
    uri: `${rootUri}/document/${name}`,
    name,
    mimeType: 'audio/flac',
    parentUri: `${rootUri}/document`,
    relativePath: name,
    parentRelativePath: '/',
    createdTs,
    updatedTs: createdTs + 5,
  };
}

/** The native `OwnedRecordingsStore` (ClickUp 1amndjntq9a): the same stored JSON, the same order, the same limits. */
describe('the list of my recordings', () => {
  it('reads what the native app stored, and skips what it would skip', () => {
    const native = JSON.stringify([
      { ...entry('a.flac', 10), createdTs: '12', updatedTs: 13.9 },
      { ...entry('b.flac', 20), mimeType: '' },
      { ...entry('c.flac', 30), mimeType: null },
      { ...entry('d.flac', 40), uri: ' ' },
      { name: 'e.flac' },
      'not an object',
    ]);
    const read = decodeOwnedRecordings(native);
    expect(read.map((item) => [item.name, item.createdTs, item.updatedTs, item.mimeType])).toEqual([
      ['a.flac', 12, 13, 'audio/flac'],
      ['b.flac', 20, 25, null],
      // An explicit JSON null reads as the text "null" with Android's org.json, as in the sidecar.
      ['c.flac', 30, 35, 'null'],
    ]);
    expect(decodeOwnedRecordings(null)).toEqual([]);
    expect(decodeOwnedRecordings('{oops')).toEqual([]);
    expect(decodeOwnedRecordings('{}')).toEqual([]);
  });

  // ClickUp 1amndjnuzj0: a list stored before, or a save on the iPhone, may hold the accents apart (NFD).
  it("reads the iPhone's names composed and their addresses as stored, and Android's names as they are", () => {
    const path = 'Ήχος Α΄/Κύριε.m4a';
    const storedIn = (rootUri: string): OwnedRecordingEntry => ({
      ...entry('Κύριε.m4a'.normalize('NFD'), 10, rootUri),
      relativePath: path.normalize('NFD'),
      parentRelativePath: '/Ήχος Α΄'.normalize('NFD'),
    });
    const android = storedIn('content://tree/root');
    expect(decodeOwnedRecordings(encodeOwnedRecordings([android]))).toEqual([android]);
    const stored = storedIn('file:///Files/Recordings/');
    const [read] = decodeOwnedRecordings(encodeOwnedRecordings([stored]));
    expect([read.name, read.relativePath, read.parentRelativePath]).toEqual(
      ['Κύριε.m4a', path, '/Ήχος Α΄'].map((text) => text.normalize('NFC')),
    );
    expect([read.uri, read.parentUri]).toEqual([stored.uri, stored.parentUri]);
  });

  it('writes the native keys and leaves out a missing type, as org.json does', () => {
    const written = JSON.parse(encodeOwnedRecordings([{ ...entry('a.flac', 1), mimeType: null }])) as object[];
    expect(Object.keys(written[0])).toEqual([
      'rootUri',
      'uri',
      'name',
      'parentUri',
      'relativePath',
      'parentRelativePath',
      'createdTs',
      'updatedTs',
    ]);
    const list = [entry('a.flac', 1), entry('b.flac', 2)];
    expect(decodeOwnedRecordings(encodeOwnedRecordings(list))).toEqual(list);
  });

  it('registers a save once, newest first, keeping at most 300', () => {
    let list: OwnedRecordingEntry[] = [];
    list = registerEntry(list, entry('old.flac', 100));
    list = registerEntry(list, entry('new.flac', 200));
    list = registerEntry(list, { ...entry('old.flac', 100), updatedTs: 999 });
    expect(list.map((item) => [item.name, item.updatedTs])).toEqual([
      ['new.flac', 205],
      ['old.flac', 999],
    ]);

    for (let index = 0; index < MAX_OWNED_ENTRIES + 5; index++)
      list = registerEntry(list, entry(`${index}.flac`, index));
    expect(list.length).toBe(MAX_OWNED_ENTRIES);
    expect(list[0].name).toBe(`${MAX_OWNED_ENTRIES + 4}.flac`);
  });

  it('keeps equal times in their order, as a stable sort', () => {
    const list = registerEntry([entry('first.flac', 5), entry('second.flac', 5)], entry('third.flac', 5));
    expect(list.map((item) => item.name)).toEqual(['third.flac', 'first.flac', 'second.flac']);
  });

  it('shows the newest 10 of the folder now picked', () => {
    const list = [
      ...Array.from({ length: 12 }, (_, index) => entry(`r${index}.flac`, index)),
      entry('elsewhere.flac', 99, 'content://tree/other'),
    ];
    const recent = recentEntries(list, 'content://tree/root');
    expect(recent.length).toBe(10);
    expect(recent[0].name).toBe('r11.flac');
    expect(recent.some((item) => item.name === 'elsewhere.flac')).toBe(false);
    expect(recentEntries(list, 'content://tree/other', 0).map((item) => item.name)).toEqual(['elsewhere.flac']);
    expect(recentEntries(list, 'content://tree/none')).toEqual([]);
  });
});

/** The manager's changes to the list (PR 3): `remove` and `updateIfTracked` of the native store. */
describe('the list after a change in the folder', () => {
  it('drops a deleted recording and keeps the rest in order', () => {
    const list = [entry('b.flac', 20), entry('a.flac', 10)];
    expect(removeEntry(list, list[0].uri)).toEqual([list[1]]);
    expect(removeEntry(list, 'content://elsewhere')).toEqual(list);
  });

  it('moves a tracked recording to its new place, keeping when it was recorded', () => {
    const list = [entry('b.flac', 20), entry('a.flac', 10)];
    const updated = updateIfTracked(list, list[1].uri, {
      uri: 'content://tree/root/document/Hymn%2Fz.flac',
      name: 'z.flac',
      mimeType: null,
      parentUri: 'content://tree/root/document/Hymn',
      relativePath: 'Hymn/Sub/z.flac',
      updatedTs: 99,
    });
    expect(updated.map((e) => e.name)).toEqual(['b.flac', 'z.flac']);
    expect(updated[1]).toEqual({
      ...list[1],
      uri: 'content://tree/root/document/Hymn%2Fz.flac',
      name: 'z.flac',
      mimeType: null,
      parentUri: 'content://tree/root/document/Hymn',
      relativePath: 'Hymn/Sub/z.flac',
      parentRelativePath: '/Hymn/Sub',
      updatedTs: 99,
    });
  });

  it('leaves the list alone for a recording it does not track, and replaces one already at the new uri', () => {
    const list = [entry('b.flac', 20), entry('a.flac', 10)];
    const place = {
      uri: list[0].uri,
      name: 'b.flac',
      mimeType: null,
      parentUri: 'p',
      relativePath: 'b.flac',
      updatedTs: 1,
    };
    expect(updateIfTracked(list, 'content://untracked', place)).toEqual(list);
    const merged = updateIfTracked(list, list[1].uri, place);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toEqual({ ...list[1], ...place, parentRelativePath: '/' });
  });

  it('follows a renamed or moved folder with the recordings inside it, at any depth', () => {
    const root = 'content://tree/root';
    const inFolder = (path: string): OwnedRecordingEntry => ({
      ...entry(path.slice(path.lastIndexOf('/') + 1), 10),
      uri: `${root}/document/${path}`,
      relativePath: path,
    });
    const list = [inFolder('A/x.flac'), inFolder('A/B/y.flac'), inFolder('AB/z.flac'), inFolder('top.flac')];
    const index: Record<string, { uri: string; parentUri: string; updatedTs: number }> = {
      'C/x.flac': { uri: 'new-x', parentUri: 'new-C', updatedTs: 70 },
      'C/B/y.flac': { uri: 'new-y', parentUri: 'new-CB', updatedTs: 80 },
    };

    const relinked = relinkUnderFolder(list, root, 'A', 'C', (path) => index[path]);
    // Order aside: each moved entry goes first among equal recording times, as `updateIfTracked` puts it.
    const placesOf = (items: OwnedRecordingEntry[]) =>
      items.map((item) => [item.uri, item.relativePath, item.parentRelativePath]).sort();
    expect(placesOf(relinked)).toEqual(
      [
        ['new-x', 'C/x.flac', '/C'],
        ['new-y', 'C/B/y.flac', '/C/B'],
        [`${root}/document/AB/z.flac`, 'AB/z.flac', '/'],
        [`${root}/document/top.flac`, 'top.flac', '/'],
      ].sort(),
    );
    // A recording the index does not have at its new path stays as it was.
    expect(relinkUnderFolder(list, root, 'A', 'C', () => undefined)).toEqual(list);
    // A deleted folder takes its recordings, and only its own, with it.
    expect(removeUnderFolder(list, root, 'A').map((item) => item.relativePath)).toEqual(['AB/z.flac', 'top.flac']);
    expect(removeUnderFolder(list, 'content://tree/other', 'A')).toHaveLength(4);
  });
});
