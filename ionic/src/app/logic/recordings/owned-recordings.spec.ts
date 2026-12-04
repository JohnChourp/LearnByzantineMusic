import {
  MAX_OWNED_ENTRIES,
  type OwnedRecordingEntry,
  decodeOwnedRecordings,
  encodeOwnedRecordings,
  recentEntries,
  registerEntry,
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
