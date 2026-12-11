import {
  type LecternLibrary,
  MAX_LIBRARY_ENTRIES,
  addToLibrary,
  decodeLibrary,
  encodeLibrary,
  openedInLibrary,
  withLastPage,
} from './lectern-library';

const uri = (n: number) => `content://com.android.externalstorage.documents/document/primary%3AMusic%2F${n}.pdf`;

/** The native `LecternLibraryTest`. */
describe('the lectern’s library (native LecternLibrary)', () => {
  let taken: string[];
  let refused: string[];
  const keep = async (asked: string): Promise<boolean> => {
    taken.push(asked);
    return !refused.includes(asked);
  };
  const add = (library: LecternLibrary, n: number, title = `${n}`, now = n) =>
    addToLibrary(library, { uri: uri(n), title }, now, keep);
  const holding = async (...numbers: number[]): Promise<LecternLibrary> => {
    let library: LecternLibrary = [];
    for (const n of numbers) ({ library } = await add(library, n));
    return library;
  };

  beforeEach(() => {
    taken = [];
    refused = [];
  });

  it('takes one grant for a PDF added, and puts it first', async () => {
    const one = await add([], 1, 'Α', 100);
    const two = await add(one.library, 2, 'Β', 200);
    expect([one.outcome, two.outcome]).toEqual(['added', 'added']);
    expect(two.library).toEqual([
      { uri: uri(2), title: 'Β', lastPageIndex: 0, openedAtEpochMs: 200 },
      { uri: uri(1), title: 'Α', lastPageIndex: 0, openedAtEpochMs: 100 },
    ]);
    expect(taken).toEqual([uri(1), uri(2)]);
  });

  it('brings a PDF that is already there to the top, with its grant taken again and on its page', async () => {
    const library = withLastPage(await holding(1, 2), uri(1), 7);
    const again = await add(library, 1, 'another name', 300);
    expect(again.outcome).toBe('already_there');
    expect(again.library.map((entry) => entry.uri)).toEqual([uri(1), uri(2)]);
    expect(again.library[0]).toEqual({ uri: uri(1), title: '1', lastPageIndex: 7, openedAtEpochMs: 300 });
    expect(taken).toEqual([uri(1), uri(2), uri(1)]);
    refused = [uri(1)];
    expect(await add(library, 1, '1', 300)).toEqual(again);
  });

  it('stays as it was when the provider gives no lasting grant', async () => {
    refused = [uri(9)];
    const library = await holding(1);
    expect(await add(library, 9)).toEqual({ library, outcome: 'not_kept' });
  });

  it('takes no grant when it is full, far below the 128 of the platform', async () => {
    const library = await holding(...Array.from({ length: MAX_LIBRARY_ENTRIES }, (_, n) => n));
    expect(await add(library, 1000)).toEqual({ library, outcome: 'full' });
    expect(taken).not.toContain(uri(1000));
    expect(MAX_LIBRARY_ENTRIES + 2).toBeLessThan(128);
  });

  it('keeps the page each PDF was left on', async () => {
    const library = await holding(1, 2);
    const moved = withLastPage(withLastPage(library, uri(1), 41), uri(2), -3);
    expect(moved.map((entry) => entry.lastPageIndex)).toEqual([0, 41]);
    expect(withLastPage(moved, uri(99), 5)).toEqual(moved);
    expect(openedInLibrary(moved, uri(99), 5)).toBe(moved);
  });

  it('reads back exactly what it stored, in the native form', async () => {
    const library = withLastPage(await holding(1, 2), uri(1), 87);
    expect(decodeLibrary(encodeLibrary(library))).toEqual(library);
    expect(encodeLibrary(library.slice(1))).toBe(
      `{"schemaVersion":1,"entries":[{"uri":"${uri(1)}","title":"1","lastPageIndex":87,"openedAt":1}]}`,
    );
    // As the native `org.json` wrote it, with its escaped slashes.
    const native = `{"schemaVersion":1,"entries":[{"uri":"content:\\/\\/a\\/1","title":"Δοξαστάριο","lastPageIndex":3,"openedAt":1758800000000}]}`;
    expect(decodeLibrary(native)).toEqual([
      { uri: 'content://a/1', title: 'Δοξαστάριο', lastPageIndex: 3, openedAtEpochMs: 1_758_800_000_000 },
    ]);
  });

  it('loses only a damaged entry, and everything of a damaged library', () => {
    const good = { uri: uri(1), title: 'Α', lastPageIndex: 3, openedAt: 7 };
    const entries = [good, { title: 'no uri' }, { uri: uri(2) }, { ...good, uri: ' ' }, 'not an entry', null, good];
    const read = { uri: uri(1), title: 'Α', lastPageIndex: 3, openedAtEpochMs: 7 };
    expect(decodeLibrary(JSON.stringify({ schemaVersion: 1, entries }))).toEqual([read]);
    const odd = [{ ...good, lastPageIndex: -1, openedAt: 'x' }];
    expect(decodeLibrary(JSON.stringify({ schemaVersion: 1, entries: odd }))).toEqual([
      { ...read, lastPageIndex: 0, openedAtEpochMs: 0 },
    ]);
    for (const stored of [null, '', 'not json', 'null', '{}', '{"schemaVersion":2,"entries":[]}']) {
      expect(decodeLibrary(stored), `${stored}`).toEqual([]);
    }
  });
});
