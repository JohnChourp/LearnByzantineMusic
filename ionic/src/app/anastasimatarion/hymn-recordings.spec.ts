import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { type HymnMode, modeHymns } from '../logic/anastasimatarion/catalog';
import { AppRecordings } from '../recordings/app-recordings';
import { AppRecordingsIndex } from '../recordings/app-recordings-index';

import { HymnRecordings } from './hymn-recordings';

const FOLDER = 'content://tree/root';

const MODE: HymnMode = {
  key: 'first',
  services: [
    {
      key: 'vespers',
      groups: [
        { key: 'stichera_anastasima', hymns: [{ code: '02', incipit: 'Τὰς ἑσπερινὰς ἡμῶν εὐχάς', note: null }] },
      ],
    },
  ],
};

const FOLDER_ITEM = {
  uri: 'uri:02',
  name: '02 x',
  relativePath: 'Αναστασιματάριο/Ήχος Α΄/02 x',
  isDirectory: true,
  mimeType: null,
  updatedTs: 0,
};
const RECORDING_ITEM = {
  uri: 'uri:a',
  name: 'a.flac',
  relativePath: 'Αναστασιματάριο/Ήχος Α΄/02 x/a.flac',
  isDirectory: false,
  mimeType: 'audio/flac',
  updatedTs: 9,
};

/** The native `HymnRecordingsRepository`, over the recordings index. */
describe('HymnRecordings (native HymnRecordingsRepository)', () => {
  let recordings: {
    available: boolean;
    listVersion: WritableSignal<number>;
    folderUri: ReturnType<typeof vi.fn>;
    plugin: { folderStatus: ReturnType<typeof vi.fn> };
  };
  let index: {
    version: WritableSignal<number>;
    reindex: ReturnType<typeof vi.fn>;
    audioPaths: ReturnType<typeof vi.fn>;
    items: ReturnType<typeof vi.fn>;
  };

  function service(): HymnRecordings {
    TestBed.configureTestingModule({
      providers: [
        { provide: AppRecordings, useValue: recordings },
        { provide: AppRecordingsIndex, useValue: index },
      ],
    });
    return TestBed.inject(HymnRecordings);
  }

  beforeEach(() => {
    recordings = {
      available: true,
      listVersion: signal(0),
      folderUri: vi.fn(() => Promise.resolve(FOLDER)),
      plugin: { folderStatus: vi.fn(() => Promise.resolve({ usable: true })) },
    };
    index = {
      version: signal(0),
      reindex: vi.fn(() => Promise.resolve({ readable: true })),
      audioPaths: vi.fn(() =>
        Promise.resolve([
          'elsewhere/c.flac',
          'Αναστασιματάριο/Ήχος Α΄/02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/a.flac',
          'Αναστασιματάριο/Ήχος Α΄/02/b.m4a',
        ]),
      ),
      items: vi.fn(() => Promise.resolve([FOLDER_ITEM, RECORDING_ITEM])),
    };
  });

  afterEach(() => vi.restoreAllMocks());

  it('counts the recordings of the mode as the last scan saw the folder, without a new scan', async () => {
    const counts = await service().countsForMode(FOLDER, MODE);
    expect([...counts!]).toEqual([['02', 2]]);
    expect(index.audioPaths).toHaveBeenCalledWith(FOLDER);
    expect(index.reindex).not.toHaveBeenCalled();
  });

  it('tells counts that could not be read from none', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    index.audioPaths.mockRejectedValue(new Error('no database'));
    expect(await service().countsForMode(FOLDER, MODE)).toBeUndefined();
    expect(error).toHaveBeenCalled();
  });

  it('has a hymn’s recordings and saving folder as the last scan saw the folder, without a new scan', async () => {
    const [hymn] = modeHymns(MODE);
    const hymns = service();
    expect(await hymns.recordingsFor(FOLDER, 'first', hymn)).toEqual({
      recordings: [RECORDING_ITEM],
      savingFolder: '02 x',
    });
    expect(await hymns.recordingsFor(FOLDER, 'second', hymn)).toEqual({ recordings: [], savingFolder: null });
    expect(index.items).toHaveBeenCalledWith(FOLDER);
    expect(index.reindex).not.toHaveBeenCalled();

    // Nothing at all of the folder: the index may never have seen it.
    index.version.set(1);
    index.items.mockResolvedValueOnce([]);
    expect(await hymns.recordingsFor(FOLDER, 'first', hymn)).toBeNull();
  });

  it('reads the index once for a hymn too, and tells a read that failed from a folder it has nothing of', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const [hymn] = modeHymns(MODE);
    const hymns = service();
    index.items.mockRejectedValueOnce(new Error('no database'));
    expect(await hymns.recordingsFor(FOLDER, 'first', hymn)).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(1);

    expect((await hymns.recordingsFor(FOLDER, 'first', hymn))?.recordings).toEqual([RECORDING_ITEM]);
    await hymns.recordingsFor(FOLDER, 'first', hymn);
    expect(index.items).toHaveBeenCalledTimes(2);
    index.version.set(1);
    await hymns.recordingsFor(FOLDER, 'first', hymn);
    expect(index.items).toHaveBeenCalledTimes(3);
  });

  it('knows that a recording was saved', () => {
    const hymns = service();
    recordings.listVersion.set(4);
    expect(hymns.saves()).toBe(4);
  });

  it('reads the index once for all the modes, and again after a scan has written it or a read has failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hymns = service();
    await hymns.countsForMode(FOLDER, MODE);
    expect([...(await hymns.countsForMode(FOLDER, MODE))!]).toEqual([['02', 2]]);
    expect(index.audioPaths).toHaveBeenCalledTimes(1);

    index.version.set(1);
    index.audioPaths.mockRejectedValueOnce(new Error('no database'));
    expect(await hymns.countsForMode(FOLDER, MODE)).toBeUndefined();
    expect([...(await hymns.countsForMode(FOLDER, MODE))!]).toEqual([['02', 2]]);
    expect(index.audioPaths).toHaveBeenCalledTimes(3);

    await hymns.countsForMode('content://tree/other', MODE);
    expect(index.audioPaths).toHaveBeenLastCalledWith('content://tree/other');
    expect(index.audioPaths).toHaveBeenCalledTimes(4);
  });

  it('has the picked folder, and none in the browser, with none picked, or with one the app can no longer use', async () => {
    const hymns = service();
    expect(await hymns.folder()).toBe(FOLDER);

    recordings.plugin.folderStatus.mockResolvedValue({ usable: false });
    expect(await hymns.folder()).toBeNull();
    recordings.folderUri.mockResolvedValue(null);
    expect(await hymns.folder()).toBeNull();

    recordings.available = false;
    recordings.folderUri.mockClear();
    expect(await hymns.folder()).toBeNull();
    expect(recordings.folderUri).not.toHaveBeenCalled();
  });

  it('does not know the folder when it cannot be checked', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hymns = service();
    recordings.folderUri.mockRejectedValueOnce(new Error('no store'));
    expect(await hymns.folder()).toBeUndefined();
    recordings.plugin.folderStatus.mockRejectedValueOnce(new Error('no plugin'));
    expect(await hymns.folder()).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('scans the folder every time, however soon, and says when it could not be read', async () => {
    const hymns = service();
    expect(hymns.readable(FOLDER)).toBe(true);
    await hymns.scan(FOLDER);
    expect(index.reindex.mock.calls).toEqual([[FOLDER, true]]);
    expect(hymns.readable(FOLDER)).toBe(true);

    index.reindex.mockResolvedValueOnce({ readable: false });
    await hymns.scan(FOLDER);
    expect(hymns.readable(FOLDER)).toBe(false);
    expect(hymns.readable('content://tree/other')).toBe(true);

    await hymns.scan(FOLDER);
    expect(hymns.readable(FOLDER)).toBe(true);
    expect(index.reindex).toHaveBeenCalledTimes(3);
  });

  it('keeps the answer of the scan before one that fails for another reason', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hymns = service();
    index.reindex.mockRejectedValueOnce(new Error('write failed'));
    await hymns.scan(FOLDER);
    expect(error).toHaveBeenCalledTimes(1);
    expect(hymns.readable(FOLDER)).toBe(true);

    index.reindex.mockResolvedValueOnce({ readable: false });
    await hymns.scan(FOLDER);
    index.reindex.mockRejectedValueOnce(new Error('write failed'));
    await hymns.scan(FOLDER);
    expect(error).toHaveBeenCalledTimes(2);
    expect(hymns.readable(FOLDER)).toBe(false);
  });

  it('tells when a scan has written the index', () => {
    const hymns = service();
    expect(hymns.version()).toBe(0);
    index.version.set(1);
    expect(hymns.version()).toBe(1);
  });
});
