import { TestBed } from '@angular/core/testing';

import { AppPrefStores } from '../prefs/pref-stores';

import { BackgroundIson, NOTIFICATIONS_ASKED_KEY } from './background-ison';
import type { BackgroundIsonPlugin, BackgroundIsonRequest } from './native/background-ison';

describe('BackgroundIson', () => {
  function setUp(): {
    service: BackgroundIson;
    native: Record<keyof BackgroundIsonPlugin, ReturnType<typeof vi.fn>>;
    device: Record<string, string>;
    emit: (event: string, value: unknown) => void;
  } {
    const listeners: Record<string, (value: unknown) => void> = {};
    const native = {
      play: vi.fn(() => Promise.resolve({ started: true })),
      stop: vi.fn(() => Promise.resolve()),
      forget: vi.fn(() => Promise.resolve()),
      tone: vi.fn((): Promise<{ heardInMs: number | null }> => Promise.resolve({ heardInMs: 90 })),
      endTone: vi.fn(() => Promise.resolve()),
      current: vi.fn(() => Promise.resolve({ playing: null })),
      askNotifications: vi.fn(() => Promise.resolve({ granted: true })),
      addListener: vi.fn((event: string, listener: (value: unknown) => void) => {
        listeners[event] = listener;
        return Promise.resolve({ remove: () => Promise.resolve() });
      }),
    };
    const device: Record<string, string> = {};
    const store = {
      get: ({ key }: { key: string }) => Promise.resolve({ value: device[key] ?? null }),
      set: ({ key, value }: { key: string; value: string }) => {
        device[key] = value;
        return Promise.resolve();
      },
      remove: ({ key }: { key: string }) => {
        delete device[key];
        return Promise.resolve();
      },
    };
    TestBed.configureTestingModule({ providers: [{ provide: AppPrefStores, useValue: { device: store } }] });
    const service = TestBed.inject(BackgroundIson);
    service.native = native as unknown as BackgroundIsonPlugin;
    service.available = true;
    return { service, native, device, emit: (event, value) => listeners[event]?.(value) };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('asks the service for a tone over its ison, and says null when it sounds none', async () => {
    const { service, native } = setUp();
    expect(await service.tone(247)).toBe(90);
    expect(native.tone).toHaveBeenCalledWith({ frequency: 247 });
    native.tone.mockResolvedValueOnce({ heardInMs: null });
    expect(await service.tone(247)).toBeNull();
    native.tone.mockResolvedValueOnce({ heardInMs: 5_000 });
    expect(await service.tone(247)).toBe(0);
    native.tone.mockRejectedValueOnce(new Error('no service'));
    expect(await service.tone(247)).toBeNull();
    service.endTone();
    expect(native.endTone).toHaveBeenCalledTimes(1);
  });

  it('follows what the service sounds, its refusals and its ways into the app', () => {
    const { service, emit } = setUp();
    service.connect();
    const playing = { modeKey: 'first', index: 1 } as unknown as BackgroundIsonRequest;
    emit('change', { playing });
    expect(service.playing()).toBe(playing);
    const refused = vi.fn();
    service.refusals.subscribe(refused);
    emit('refused', {});
    expect(refused).toHaveBeenCalled();
    const opened = vi.fn();
    service.opens.subscribe(opened);
    emit('open', { modeKey: 'first', index: 2, play: true });
    expect(opened).toHaveBeenCalledWith({ modeKey: 'first', index: 2, play: true });
  });

  it('reports a service that could not start, so the page plays the ison itself', async () => {
    const { service, native } = setUp();
    native.play.mockRejectedValueOnce(new Error('refused'));
    expect(await service.play({} as BackgroundIsonRequest)).toBe(false);
    native.play.mockResolvedValueOnce({ started: false });
    expect(await service.play({} as BackgroundIsonRequest)).toBe(false);
    expect(await service.play({} as BackgroundIsonRequest)).toBe(true);
  });

  it('asks for notifications once per install', async () => {
    const { service, native, device } = setUp();
    await service.askNotificationsOnce();
    await service.askNotificationsOnce();
    expect(native.askNotifications).toHaveBeenCalledTimes(1);
    expect(device[NOTIFICATIONS_ASKED_KEY]).toBe('true');
  });

  it('has nothing in a browser', async () => {
    const { service, native } = setUp();
    service.available = false;
    service.connect();
    expect(await service.current()).toBeNull();
    expect(native.addListener).not.toHaveBeenCalled();
  });
});
