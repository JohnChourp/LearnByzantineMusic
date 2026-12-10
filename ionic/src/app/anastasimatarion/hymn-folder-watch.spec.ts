import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HymnFolderWatch } from './hymn-folder-watch';
import { HymnRecordings } from './hymn-recordings';

const FOLDER = 'content://tree/root';
const OTHER = 'content://tree/other';

type Folder = string | null | undefined;

/** A promise the test answers when it wants. */
function later<T>(): { promise: Promise<T>; answer: (value: T) => void } {
  let answer: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (answer = resolve));
  return { promise, answer };
}

const settle = () => new Promise<void>((done) => setTimeout(done));

/** The native pages' `onResume`: the folder, then what it holds. */
describe('HymnFolderWatch', () => {
  let recordings: {
    saves: WritableSignal<number>;
    folder: ReturnType<typeof vi.fn<() => Promise<Folder>>>;
    readable: ReturnType<typeof vi.fn<(folder: string) => boolean>>;
    scan: ReturnType<typeof vi.fn<(folder: string) => Promise<void>>>;
  };
  let watch: HymnFolderWatch;

  beforeEach(() => {
    recordings = {
      saves: signal(0),
      folder: vi.fn(() => Promise.resolve(FOLDER)),
      readable: vi.fn(() => true),
      scan: vi.fn(() => Promise.resolve()),
    };
    TestBed.configureTestingModule({
      providers: [HymnFolderWatch, { provide: HymnRecordings, useValue: recordings }],
    });
    watch = TestBed.inject(HymnFolderWatch);
  });

  it('shows the folder at once, and is settled once it has been scanned', async () => {
    const scan = later<void>();
    recordings.scan.mockReturnValue(scan.promise);
    expect(watch.folder()).toBeUndefined();

    const look = watch.look();
    await settle();
    expect(watch.folder()).toBe(FOLDER);
    expect(watch.settled()).toBe(false);

    scan.answer();
    await look;
    expect(watch.settled()).toBe(true);
    expect(recordings.scan.mock.calls).toEqual([[FOLDER]]);
  });

  it('is settled with no folder, and scans none', async () => {
    recordings.folder.mockResolvedValue(null);
    await watch.look();
    expect(watch.folder()).toBeNull();
    expect(watch.settled()).toBe(true);
    expect(recordings.scan).not.toHaveBeenCalled();
  });

  it('is not settled for another folder until that one has been scanned', async () => {
    recordings.folder.mockResolvedValueOnce(null);
    await watch.look();
    expect(watch.settled()).toBe(true);

    // A folder chosen on «Ηχογραφήσεις».
    const scan = later<void>();
    recordings.scan.mockReturnValueOnce(scan.promise);
    const look = watch.look();
    await settle();
    expect(watch.folder()).toBe(FOLDER);
    expect(watch.settled()).toBe(false);
    scan.answer();
    await look;
    expect(watch.settled()).toBe(true);

    // Scanned once, it stays so: what the index has of it may be shown while it is scanned again.
    recordings.scan.mockReturnValueOnce(later<void>().promise);
    void watch.look();
    await settle();
    expect(watch.settled()).toBe(true);
  });

  it('has no folder when the scan could not read it', async () => {
    recordings.scan.mockImplementation(() => {
      recordings.readable.mockReturnValue(false);
      return Promise.resolve();
    });
    await watch.look();
    expect(watch.folder()).toBeNull();
    expect(watch.settled()).toBe(true);
  });

  it('keeps what it knew when the folder cannot be checked', async () => {
    recordings.folder.mockResolvedValueOnce(undefined);
    await watch.look();
    expect(watch.folder()).toBeUndefined();
    expect(watch.settled()).toBe(false);

    await watch.look();
    recordings.folder.mockResolvedValueOnce(undefined);
    await watch.look();
    expect(watch.folder()).toBe(FOLDER);
    expect(recordings.scan).toHaveBeenCalledTimes(1);
  });

  it('drops an older look that answers after a newer one', async () => {
    const late = later<Folder>();
    recordings.folder.mockReturnValueOnce(late.promise);
    const older = watch.look();
    await watch.look();
    late.answer(null);
    await older;
    expect(watch.folder()).toBe(FOLDER);
  });

  it('drops the end of an older scan once a newer look has found another folder', async () => {
    const scan = later<void>();
    recordings.scan.mockReturnValueOnce(scan.promise);
    const older = watch.look();
    await settle();
    recordings.folder.mockResolvedValue(OTHER);
    await watch.look();
    scan.answer();
    await older;
    expect(watch.folder()).toBe(OTHER);
  });

  it('takes the answer of an older look when the newer one could not find out', async () => {
    const late = later<Folder>();
    recordings.folder.mockReturnValueOnce(late.promise).mockResolvedValueOnce(undefined);
    const older = watch.look();
    await watch.look();
    late.answer(FOLDER);
    await older;
    expect(watch.folder()).toBe(FOLDER);
    expect(recordings.scan.mock.calls).toEqual([[FOLDER]]);
    expect(watch.settled()).toBe(true);
  });

  it('ends the older scan as ever when a newer look could not find out meanwhile', async () => {
    const scan = later<void>();
    recordings.scan.mockReturnValueOnce(scan.promise);
    const older = watch.look();
    await settle();
    recordings.folder.mockResolvedValueOnce(undefined);
    await watch.look();

    recordings.readable.mockReturnValue(false);
    scan.answer();
    await older;
    expect(watch.folder()).toBeNull();
    expect(watch.settled()).toBe(true);
  });

  describe('with its page', () => {
    /** A recording reaches the folder, and the list of own recordings. */
    async function save(): Promise<void> {
      recordings.saves.update((saves) => saves + 1);
      TestBed.tick();
      await settle();
    }

    async function enter(): Promise<void> {
      watch.willEnter();
      await settle();
      watch.didEnter();
      TestBed.tick();
      await settle();
    }

    it('looks once as the page is shown, and again when a recording is saved while it is', async () => {
      await enter();
      expect(recordings.scan).toHaveBeenCalledTimes(1);
      await save();
      expect(recordings.scan).toHaveBeenCalledTimes(2);
      TestBed.tick();
      await settle();
      expect(recordings.scan).toHaveBeenCalledTimes(2);
    });

    it('looks again for a recording saved while the page was on its way in', async () => {
      watch.willEnter();
      await settle();
      await save();
      expect(recordings.scan).toHaveBeenCalledTimes(1);
      watch.didEnter();
      TestBed.tick();
      await settle();
      expect(recordings.scan).toHaveBeenCalledTimes(2);
    });

    it('waits under another page, and looks once when it returns', async () => {
      await enter();
      expect([watch.shown(), watch.covered()]).toEqual([true, false]);
      watch.didLeave();
      expect([watch.shown(), watch.covered()]).toEqual([false, true]);
      await save();
      expect(recordings.scan).toHaveBeenCalledTimes(1);
      await enter();
      expect([watch.shown(), watch.covered()]).toEqual([true, false]);
      expect(recordings.scan).toHaveBeenCalledTimes(2);
    });
  });
});
