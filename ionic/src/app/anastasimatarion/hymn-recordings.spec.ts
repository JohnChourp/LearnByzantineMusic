import { type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import type { HymnMode } from '../logic/anastasimatarion/catalog';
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

/** The native `HymnRecordingsRepository.rootFolder` and `countsForMode`, over the recordings index. */
describe('HymnRecordings (native HymnRecordingsRepository)', () => {
  let recordings: {
    available: boolean;
    folderUri: ReturnType<typeof vi.fn>;
    plugin: { folderStatus: ReturnType<typeof vi.fn> };
  };
  let index: {
    version: WritableSignal<number>;
    reindex: ReturnType<typeof vi.fn>;
    audioPaths: ReturnType<typeof vi.fn>;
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
      folderUri: vi.fn(() => Promise.resolve(FOLDER)),
      plugin: { folderStatus: vi.fn(() => Promise.resolve({ usable: true })) },
    };
    index = {
      version: signal(0),
      reindex: vi.fn(() => Promise.resolve(null)),
      audioPaths: vi.fn(() =>
        Promise.resolve([
          'elsewhere/c.flac',
          'Αναστασιματάριο/Ήχος Α΄/02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/a.flac',
          'Αναστασιματάριο/Ήχος Α΄/02/b.m4a',
        ]),
      ),
    };
  });

  it('counts the recordings of the mode as the last scan saw the folder, without a new scan', async () => {
    const counts = await service().countsForMode(FOLDER, MODE);
    expect([...counts]).toEqual([['02', 2]]);
    expect(index.audioPaths).toHaveBeenCalledWith(FOLDER);
    expect(index.reindex).not.toHaveBeenCalled();
  });

  it('counts nothing when the index cannot be read', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    index.audioPaths.mockRejectedValue(new Error('no database'));
    expect((await service().countsForMode(FOLDER, MODE)).size).toBe(0);
    expect(error).toHaveBeenCalled();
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

  it('has no folder when the folder cannot be checked', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hymns = service();
    recordings.folderUri.mockRejectedValueOnce(new Error('no store'));
    expect(await hymns.folder()).toBeNull();
    recordings.plugin.folderStatus.mockRejectedValueOnce(new Error('no plugin'));
    expect(await hymns.folder()).toBeNull();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it('scans the folder, and says when it cannot be read now', async () => {
    const hymns = service();
    index.reindex.mockResolvedValueOnce({ readable: true });
    expect(await hymns.scan(FOLDER)).toBe(true);
    expect(index.reindex).toHaveBeenCalledWith(FOLDER);

    index.reindex.mockResolvedValueOnce({ readable: false });
    expect(await hymns.scan(FOLDER)).toBe(false);

    // Skipped by the throttle: the last scan stands.
    index.reindex.mockResolvedValueOnce(null);
    expect(await hymns.scan(FOLDER)).toBe(true);
  });

  it('keeps the folder when the scan fails for another reason', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    index.reindex.mockRejectedValue(new Error('write failed'));
    expect(await service().scan(FOLDER)).toBe(true);
    expect(error).toHaveBeenCalled();
  });

  it('tells when a scan has written the index', () => {
    const hymns = service();
    expect(hymns.version()).toBe(0);
    index.version.set(1);
    expect(hymns.version()).toBe(1);
  });
});
