import { TestBed } from '@angular/core/testing';

import type { HymnMode } from '../logic/anastasimatarion/catalog';
import { AppRecordings } from '../recordings/app-recordings';
import { AppRecordingsIndex } from '../recordings/app-recordings-index';

import { HymnRecordings } from './hymn-recordings';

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
  let index: { reindex: ReturnType<typeof vi.fn>; audioPathsUnder: ReturnType<typeof vi.fn> };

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
      folderUri: vi.fn(() => Promise.resolve('content://tree/root')),
      plugin: { folderStatus: vi.fn(() => Promise.resolve({ usable: true })) },
    };
    index = {
      reindex: vi.fn(() => Promise.resolve(null)),
      audioPathsUnder: vi.fn(() =>
        Promise.resolve([
          'Αναστασιματάριο/Ήχος Α΄/02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/a.flac',
          'Αναστασιματάριο/Ήχος Α΄/02/b.m4a',
        ]),
      ),
    };
  });

  it('scans the folder, then counts the recordings under the mode’s folder', async () => {
    const result = await service().countsForMode(MODE);
    expect(result.hasFolder).toBe(true);
    expect([...result.counts]).toEqual([['02', 2]]);
    expect(index.reindex).toHaveBeenCalledWith('content://tree/root');
    expect(index.audioPathsUnder).toHaveBeenCalledWith('content://tree/root', 'Αναστασιματάριο/Ήχος Α΄');
  });

  it('has no folder in the browser, with none picked, or with one the app can no longer use', async () => {
    recordings.available = false;
    expect(await service().countsForMode(MODE)).toEqual({ hasFolder: false, counts: new Map() });
    TestBed.resetTestingModule();

    recordings.available = true;
    recordings.folderUri.mockResolvedValue(null);
    expect((await service().countsForMode(MODE)).hasFolder).toBe(false);
    TestBed.resetTestingModule();

    recordings.folderUri.mockResolvedValue('content://tree/root');
    recordings.plugin.folderStatus.mockResolvedValue({ usable: false });
    expect((await service().countsForMode(MODE)).hasFolder).toBe(false);
    expect(index.reindex).not.toHaveBeenCalled();
  });

  it('keeps the folder but shows no counts when the folder cannot be read now', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    index.reindex.mockRejectedValue(new Error('scan failed'));
    expect(await service().countsForMode(MODE)).toEqual({ hasFolder: true, counts: new Map() });
    expect(error).toHaveBeenCalled();
  });
});
