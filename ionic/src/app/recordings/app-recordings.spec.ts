import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { FinishedSave, RecorderPlugin } from '../audio/native/recorder';
import { OWNED_RECORDINGS_KEY, decodeOwnedRecordings } from '../logic/recordings/owned-recordings';
import type { KeyValueStore } from '../settings/app-language';

import { AppRecordings, FOLDER_TREE_URI_KEY, OUTPUT_FORMAT_KEY } from './app-recordings';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { values: Record<string, string> } {
  const values = { ...initial };
  return {
    values,
    get: async ({ key }) => ({ value: values[key] ?? null }),
    set: async ({ key, value }) => {
      values[key] = value;
    },
  };
}

function save(id: string, name: string, createdTs: number): FinishedSave {
  return {
    id,
    rootUri: 'content://tree/root',
    uri: `content://tree/root/document/${name}`,
    name,
    mimeType: 'audio/flac',
    parentUri: 'content://tree/root/document',
    relativePath: name,
    parentRelativePath: '/',
    createdTs,
    updatedTs: createdTs,
  };
}

/** The native queue, as `FinishedSaves` keeps it: entries stay until acknowledged. */
function fakeRecorder(queue: FinishedSave[]) {
  const listeners = new Map<string, () => void>();
  const acked: string[][] = [];
  const recorder = {
    takeFinishedSaves: async () => ({ entries: [...queue] }),
    ackFinishedSaves: async ({ ids }: { ids: string[] }) => {
      acked.push(ids);
      for (const id of ids)
        queue.splice(
          queue.findIndex((entry) => entry.id === id),
          1,
        );
    },
    addListener: async (event: string, listener: () => void) => {
      listeners.set(event, listener);
      return { remove: async () => undefined };
    },
  } as unknown as RecorderPlugin;
  return { recorder, listeners, acked };
}

function service(store: KeyValueStore, recorder: RecorderPlugin, android = true): AppRecordings {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const recordings = TestBed.inject(AppRecordings);
  recordings.useParts({ store, recorder, android });
  return recordings;
}

/** ClickUp 1amndjntq9a: TypeScript owns the list in `lbm_device`; the native side only queues what it saved. */
describe('the recordings keys', () => {
  it('adds queued saves to the list before acknowledging them, at launch and on each save', async () => {
    const queue = [save('1', 'a.flac', 10)];
    const store = memoryStore();
    const { recorder, listeners, acked } = fakeRecorder(queue);
    const recordings = service(store, recorder);

    await recordings.start();
    expect(decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]).map((entry) => entry.name)).toEqual(['a.flac']);
    expect(acked).toEqual([['1']]);
    expect(recordings.listVersion()).toBe(1);

    queue.push(save('2', 'b.flac', 20), save('3', 'a.flac', 10));
    listeners.get('finishedSave')!();
    await recordings.drainFinishedSaves();
    expect(decodeOwnedRecordings(store.values[OWNED_RECORDINGS_KEY]).map((entry) => entry.name)).toEqual([
      'b.flac',
      'a.flac',
    ]);
    expect(queue).toEqual([]);

    await recordings.start(); // once only
    expect(acked.length).toBe(2);
  });

  it('keeps a save queued when the list cannot be written', async () => {
    const queue = [save('1', 'a.flac', 10)];
    const store = memoryStore();
    store.set = async () => {
      throw new Error('disk full (fake)');
    };
    const { recorder, acked } = fakeRecorder(queue);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await service(store, recorder).drainFinishedSaves();
    expect(acked).toEqual([]);
    expect(queue.length).toBe(1);
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
  });

  it('does nothing where it cannot record', async () => {
    const { recorder, listeners } = fakeRecorder([save('1', 'a.flac', 10)]);
    const store = memoryStore();
    const recordings = service(store, recorder, false);
    await recordings.start();
    expect(recordings.available).toBe(false);
    expect(listeners.size).toBe(0);
    expect(store.values).toEqual({});
  });

  it('keeps the folder and the format under the native keys, recorded as decision 3 says', async () => {
    const store = memoryStore({ [OUTPUT_FORMAT_KEY]: 'MP3' });
    const recordings = service(store, fakeRecorder([]).recorder);
    expect(await recordings.folderUri()).toBeNull();
    expect((await recordings.format()).name).toBe('M4A');
    expect(await recordings.recent()).toEqual([]);

    await recordings.setFolderUri('content://tree/root');
    await recordings.setFormat('WAV');
    expect(store.values[FOLDER_TREE_URI_KEY]).toBe('content://tree/root');
    expect(store.values[OUTPUT_FORMAT_KEY]).toBe('WAV');
    expect((await recordings.format()).name).toBe('WAV');

    store.values[OUTPUT_FORMAT_KEY] = '';
    expect((await recordings.format()).name).toBe('FLAC');
    store.values[FOLDER_TREE_URI_KEY] = '  ';
    expect(await recordings.folderUri()).toBeNull();
  });

  it('shows the last recordings of the folder now picked', async () => {
    const store = memoryStore({ [FOLDER_TREE_URI_KEY]: 'content://tree/root' });
    const { recorder } = fakeRecorder([save('1', 'a.flac', 10), save('2', 'b.flac', 20)]);
    const recordings = service(store, recorder);
    await recordings.drainFinishedSaves();
    expect((await recordings.recent()).map((entry) => entry.name)).toEqual(['b.flac', 'a.flac']);
    store.values[FOLDER_TREE_URI_KEY] = 'content://tree/other';
    expect(await recordings.recent()).toEqual([]);
  });
});
