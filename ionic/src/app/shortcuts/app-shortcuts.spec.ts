import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';

import type { AppShortcutsPlugin } from '../audio/native/app-shortcuts';
import type { RecorderPhase } from '../audio/native/recorder';
import { EIGHT_MODES_ROUTE, ISON_AT_BASE } from '../learning/lesson-screens';
import { AppRecordings } from '../recordings/app-recordings';

import { AppShortcuts, ISON_SHORTCUT, NEW_RECORDING_SHORTCUT, shortcutLanguage } from './app-shortcuts';

describe('AppShortcuts', () => {
  function setUp(
    available = true,
    phase: RecorderPhase = 'IDLE',
  ): {
    service: AppShortcuts;
    native: { publish: ReturnType<typeof vi.fn>; addListener: ReturnType<typeof vi.fn> };
    nav: { navigateForward: ReturnType<typeof vi.fn> };
    choose: (id: string) => void;
  } {
    let listener: ((event: { id: string }) => void) | undefined;
    const native = {
      publish: vi.fn(() => Promise.resolve({ published: true })),
      addListener: vi.fn((_event: string, next: (event: { id: string }) => void) => {
        listener = next;
        return Promise.resolve({ remove: () => Promise.resolve() });
      }),
    };
    const nav = { navigateForward: vi.fn(() => Promise.resolve(true)) };
    const transloco = {
      load: vi.fn(() => of({})),
      getActiveLang: () => 'el',
      translate: (key: string, _params: unknown, lang: string) => `«${key}:${lang}»`,
    };
    const recordings = { available: true, plugin: { getState: () => Promise.resolve({ phase }) } };
    TestBed.configureTestingModule({
      providers: [
        { provide: NavController, useValue: nav },
        { provide: TranslocoService, useValue: transloco },
        { provide: AppRecordings, useValue: recordings },
      ],
    });
    const service = TestBed.inject(AppShortcuts);
    service.native = native as unknown as AppShortcutsPlugin;
    service.available = available;
    return { service, native, nav, choose: (id) => listener?.({ id }) };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('publishes «Νέα ηχογράφηση» then «Ίσο», with the native ids, in the device’s language', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['el-GR']);
    const { service, native } = setUp();
    service.connect();
    await vi.waitFor(() => expect(native.publish).toHaveBeenCalled());
    expect(native.publish).toHaveBeenCalledWith({
      items: [
        {
          id: 'new_recording',
          shortLabel: '«shortcut_new_recording_short:el»',
          longLabel: '«shortcut_new_recording_long:el»',
          symbol: 'mic',
        },
        {
          id: 'ison',
          shortLabel: '«shortcut_ison_short:el»',
          longLabel: '«shortcut_ison_long:el»',
          symbol: 'music.note',
        },
      ],
    });
    vi.restoreAllMocks();
  });

  it('publishes them in the language shown when the device language’s strings cannot be read', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { service, native } = setUp();
    const transloco = TestBed.inject(TranslocoService) as unknown as { load: ReturnType<typeof vi.fn> };
    transloco.load.mockReturnValueOnce(throwError(() => new Error('chunk failed')));
    service.connect();
    await vi.waitFor(() => expect(native.publish).toHaveBeenCalled());
    const [{ items }] = native.publish.mock.calls[0] as unknown as [{ items: { shortLabel: string }[] }];
    expect(items.map((it) => it.shortLabel)).toEqual(['«shortcut_new_recording_short:el»', '«shortcut_ison_short:el»']);
    vi.restoreAllMocks();
  });

  it('labels the shortcuts as Android picks the native strings: English wherever the device lists it', () => {
    expect(shortcutLanguage(['en-US'])).toBe('en');
    expect(shortcutLanguage(['el-GR', 'en-GB'])).toBe('en');
    expect(shortcutLanguage(['el-GR'])).toBe('el');
    expect(shortcutLanguage(['de-DE'])).toBe('el');
    expect(shortcutLanguage([])).toBe('el');
  });

  it('on iOS reads the device’s whole list from the plugin, as the page sees only its first language', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['el-GR']);
    const { service, native } = setUp();
    service.platform = 'ios';
    (native as unknown as { languages: () => Promise<{ languages: string[] }> }).languages = () =>
      Promise.resolve({ languages: ['el-GR', 'en-GB'] });
    const items = await service.items();
    expect(items.map((it) => it.shortLabel)).toEqual(['«shortcut_new_recording_short:en»', '«shortcut_ison_short:en»']);
    vi.restoreAllMocks();
  });

  it('on iOS keeps the page’s list when the plugin cannot give one', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['el-GR']);
    const { service, native } = setUp();
    service.platform = 'ios';
    (native as unknown as { languages: () => Promise<never> }).languages = () =>
      Promise.reject(new Error('UNIMPLEMENTED'));
    const items = await service.items();
    expect(items.map((it) => it.shortLabel)).toEqual(['«shortcut_new_recording_short:el»', '«shortcut_ison_short:el»']);
    vi.restoreAllMocks();
  });

  it('«Ίσο» opens «8 Ήχοι» sounding the ison on its base, as a new opening', async () => {
    const { service, nav, choose } = setUp();
    service.connect();
    choose(ISON_SHORTCUT);
    await vi.waitFor(() => expect(nav.navigateForward).toHaveBeenCalled());
    expect(nav.navigateForward).toHaveBeenCalledWith(EIGHT_MODES_ROUTE, {
      queryParams: { ison: ISON_AT_BASE, opened: expect.any(String) },
    });
  });

  it.each<RecorderPhase>(['RECORDING', 'PAUSED'])(
    '«Ίσο» during a recording (%s) opens «8 Ήχοι» silent, so the ison is not recorded',
    async (phase) => {
      const { service, nav } = setUp(true, phase);
      await service.open(ISON_SHORTCUT);
      expect(nav.navigateForward).toHaveBeenCalledWith(EIGHT_MODES_ROUTE, {
        queryParams: { opened: expect.any(String) },
      });
    },
  );

  it('«Νέα ηχογράφηση» opens «Ηχογραφήσεις» and starts nothing', async () => {
    const { service, nav, choose } = setUp();
    service.connect();
    choose(NEW_RECORDING_SHORTCUT);
    await vi.waitFor(() => expect(nav.navigateForward).toHaveBeenCalledWith('/recordings'));
  });

  it('on Android only listens: the shortcuts are declared in res/xml/shortcuts.xml', async () => {
    const { service, native, nav, choose } = setUp();
    service.platform = 'android';
    const items = vi.spyOn(service, 'items');
    service.connect();
    choose(ISON_SHORTCUT);
    await vi.waitFor(() => expect(nav.navigateForward).toHaveBeenCalled());
    expect(items).not.toHaveBeenCalled();
    expect(native.publish).not.toHaveBeenCalled();
  });

  it('an unknown shortcut opens nothing', async () => {
    const { service, nav } = setUp();
    await service.open('old_shortcut');
    expect(nav.navigateForward).not.toHaveBeenCalled();
  });

  it('in a browser there is no app icon: nothing is published', () => {
    const { service, native } = setUp(false);
    service.connect();
    expect(native.publish).not.toHaveBeenCalled();
    expect(native.addListener).not.toHaveBeenCalled();
  });
});
