import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import type { AppShortcutsPlugin } from '../audio/native/app-shortcuts';
import { EIGHT_MODES_ROUTE, ISON_AT_BASE } from '../learning/lesson-screens';

import { AppShortcuts, ISON_SHORTCUT, NEW_RECORDING_SHORTCUT } from './app-shortcuts';

describe('AppShortcuts', () => {
  function setUp(available = true): {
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
    const transloco = { translate: (key: string) => `«${key}»` };
    TestBed.configureTestingModule({
      providers: [
        { provide: NavController, useValue: nav },
        { provide: TranslocoService, useValue: transloco },
      ],
    });
    const service = TestBed.inject(AppShortcuts);
    service.native = native as unknown as AppShortcutsPlugin;
    service.available = available;
    return { service, native, nav, choose: (id) => listener?.({ id }) };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('publishes «Νέα ηχογράφηση» then «Ίσο», with the native ids, in the language shown', () => {
    const { service, native } = setUp();
    service.connect();
    expect(native.publish).toHaveBeenCalledWith({
      items: [
        {
          id: 'new_recording',
          shortLabel: '«shortcut_new_recording_short»',
          longLabel: '«shortcut_new_recording_long»',
          symbol: 'mic',
        },
        { id: 'ison', shortLabel: '«shortcut_ison_short»', longLabel: '«shortcut_ison_long»', symbol: 'music.note' },
      ],
    });
  });

  it('«Ίσο» opens «8 Ήχοι» sounding the ison on its base, as a new opening', () => {
    const { service, nav, choose } = setUp();
    service.connect();
    choose(ISON_SHORTCUT);
    expect(nav.navigateForward).toHaveBeenCalledWith(EIGHT_MODES_ROUTE, {
      queryParams: { ison: ISON_AT_BASE, opened: expect.any(String) },
    });
  });

  it('«Νέα ηχογράφηση» opens «Ηχογραφήσεις» and starts nothing', () => {
    const { service, nav, choose } = setUp();
    service.connect();
    choose(NEW_RECORDING_SHORTCUT);
    expect(nav.navigateForward).toHaveBeenCalledWith('/recordings');
  });

  it('an unknown shortcut opens nothing', () => {
    const { service, nav } = setUp();
    service.open('old_shortcut');
    expect(nav.navigateForward).not.toHaveBeenCalled();
  });

  it('in a browser there is no app icon: nothing is published', () => {
    const { service, native } = setUp(false);
    service.connect();
    expect(native.publish).not.toHaveBeenCalled();
    expect(native.addListener).not.toHaveBeenCalled();
  });
});
