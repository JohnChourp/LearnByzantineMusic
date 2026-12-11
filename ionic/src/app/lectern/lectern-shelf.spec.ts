import { TestBed } from '@angular/core/testing';

import type { LecternPdfPlugin } from './lectern-pdf-plugin';
import { LECTERN_LIBRARY_KEY, LecternShelf } from './lectern-shelf';

describe('LecternShelf (native LecternPrefs)', () => {
  let stored: string | null;
  let shelf: LecternShelf;
  const store = {
    get: vi.fn<() => Promise<{ value: string | null }>>(),
    set: vi.fn<(options: { key: string; value: string }) => Promise<void>>(),
  };
  const keep = vi.fn<LecternPdfPlugin['keep']>();
  const release = vi.fn<LecternPdfPlugin['release']>();
  const uris = () => shelf.library()?.map((entry) => entry.uri);

  beforeEach(() => {
    stored = '{"schemaVersion":1,"entries":[{"uri":"a","title":"Α","lastPageIndex":3,"openedAt":1}]}';
    store.get.mockImplementation(async () => ({ value: stored }));
    store.set.mockImplementation(async ({ key, value }) => {
      expect(key).toBe(LECTERN_LIBRARY_KEY);
      stored = value;
    });
    keep.mockResolvedValue({ kept: true });
    release.mockResolvedValue(undefined);
    shelf = TestBed.inject(LecternShelf);
    shelf.useParts({ store, pdfs: { keep, release } as unknown as LecternPdfPlugin, now: () => 50 });
  });

  afterEach(() => vi.resetAllMocks());

  it('reads the stored library, and writes nothing for that', async () => {
    expect(shelf.library()).toBeNull();
    await shelf.load();
    expect(uris()).toEqual(['a']);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('runs changes asked for together one after the other, losing none', async () => {
    await Promise.all([shelf.add({ uri: 'b', title: 'Β' }), shelf.leftAt('a', 9), shelf.opened('a')]);
    expect(JSON.parse(stored!)).toEqual({
      schemaVersion: 1,
      entries: [
        { uri: 'a', title: 'Α', lastPageIndex: 9, openedAt: 50 },
        { uri: 'b', title: 'Β', lastPageIndex: 0, openedAt: 50 },
      ],
    });
  });

  it('gives back the access of a PDF it removes, and only of one it holds', async () => {
    await shelf.remove('unknown');
    expect(release).not.toHaveBeenCalled();
    await shelf.remove('a');
    expect(release).toHaveBeenCalledExactlyOnceWith({ uri: 'a' });
    expect(uris()).toEqual([]);
  });

  it('shows and keeps a PDF whose removal could not be stored', async () => {
    await shelf.load();
    store.set.mockRejectedValueOnce(new Error('full'));
    await expect(shelf.remove('a')).rejects.toThrow('full');
    expect(uris()).toEqual(['a']);
    expect(release).not.toHaveBeenCalled();
  });

  it('does not write over a library it could not read, and reads it the next time', async () => {
    store.get.mockRejectedValueOnce(new Error('preferences'));
    await expect(shelf.add({ uri: 'b', title: 'Β' })).rejects.toThrow('preferences');
    expect([keep.mock.calls.length, store.set.mock.calls.length]).toEqual([0, 0]);
    expect(await shelf.add({ uri: 'b', title: 'Β' })).toBe('added');
    expect(uris()).toEqual(['b', 'a']);
  });
});
