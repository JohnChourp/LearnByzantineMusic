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
    folder: ReturnType<typeof vi.fn<() => Promise<Folder>>>;
    readable: ReturnType<typeof vi.fn<(folder: string) => boolean>>;
    scan: ReturnType<typeof vi.fn<(folder: string) => Promise<void>>>;
  };
  let watch: HymnFolderWatch;

  beforeEach(() => {
    recordings = {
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
});
