import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Capacitor } from '@capacitor/core';
import { NavController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { BackgroundIson } from '../../audio/background-ison';
import type { BackgroundIsonRequest } from '../../audio/native/background-ison';
import { PitchMirror } from '../../audio/pitch-mirror';
import { LanguageFlow } from '../../i18n/language-flow';
import { provideAppTransloco } from '../../i18n/transloco';
import { EightModesPrefs, GLOBAL_BASE_SHIFT_KEY, VOICE_RANGE_OFFERED_KEY } from '../../modes/eight-modes-prefs';
import { AppFontScale, FONT_STEP_KEY } from '../../settings/app-font-scale';
import { AppLanguage, type KeyValueStore, LANGUAGE_CODE_KEY } from '../../settings/app-language';
import { AppTheme, THEME_MODE_KEY } from '../../settings/app-theme';

import { PrivacyCardComponent } from './privacy-card.component';
import { SettingsPage } from './settings.page';

/** [read] holds every read until it settles: a slow first read of Preferences. */
function memoryStore(
  initial: Record<string, string>,
  read: Promise<void> = Promise.resolve(),
): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    get: async ({ key }) => {
      await read;
      return { value: key in data ? data[key] : null };
    },
    set: ({ key, value }) => {
      data[key] = value;
      return Promise.resolve();
    },
  };
}

/** The native `SettingsActivity` and `SettingsScreen`, on the page's own state and its template. */
describe('SettingsPage (native SettingsActivity, SettingsScreen)', () => {
  let fixture: ComponentFixture<SettingsPage>;
  let page: SettingsPage;
  let data: Record<string, string>;
  let confirm: ReturnType<typeof vi.fn>;
  let events: string[];
  let background: { playing: ReturnType<typeof signal<BackgroundIsonRequest | null>>; stop: ReturnType<typeof vi.fn> };

  async function open(stored: Record<string, string> = {}, lang = 'el', read?: Promise<void>): Promise<void> {
    events = [];
    confirm = vi.fn(() => Promise.resolve());
    background = {
      playing: signal<BackgroundIsonRequest | null>(null),
      stop: vi.fn(() => events.push('background stop')),
    };
    const mirror = {
      heard: signal<number | null>(null),
      denied: signal(false),
      start: vi.fn(() => {
        events.push('mic start');
        return Promise.resolve(true);
      }),
      stop: vi.fn(() => events.push('mic stop')),
    };
    TestBed.configureTestingModule({
      imports: [SettingsPage],
      providers: [
        provideAppTransloco(),
        { provide: BackgroundIson, useValue: background },
        { provide: PitchMirror, useValue: mirror },
        { provide: LanguageFlow, useValue: { confirm } },
        { provide: NavController, useValue: { back: vi.fn(), navigateRoot: vi.fn() } },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    const store = memoryStore(stored, read);
    data = store.data;
    TestBed.inject(AppFontScale).useStore(store);
    TestBed.inject(AppTheme).useStore(store);
    TestBed.inject(AppLanguage).useStore(store);
    TestBed.inject(EightModesPrefs).useStore(store);
    fixture = TestBed.createComponent(SettingsPage);
    page = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    document.documentElement.removeAttribute('style');
    document.documentElement.className = '';
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const el = (id: string): HTMLElement | null => root().querySelector(`[data-testid="${id}"]`);
  const text = (id: string): string => el(id)!.textContent!.replace(/\s+/g, ' ').trim();
  const click = async (id: string): Promise<void> => {
    el(id)!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('shows the cards in the native order, with «Πηγή της θεωρίας» before the last', async () => {
    await open();
    const titles = [...root().querySelectorAll('.lesson-card__title')].map((h) => h.textContent!.trim());
    expect(titles).toEqual([
      'Μέγεθος γραμμάτων',
      'Θέμα εμφάνισης',
      'Γλώσσα εφαρμογής',
      'Φωνή',
      'Δεδομένα μάθησης',
      'Πηγή της θεωρίας',
      'Πολιτική απορρήτου',
    ]);
  });

  describe('font size', () => {
    it('starts at the saved step, applied', async () => {
      await open({ [FONT_STEP_KEY]: '80' });
      expect(text('settings-font-value')).toBe('80%');
      expect(el('settings-font-applied')).not.toBeNull();
      expect(el('settings-font-apply')).toBeNull();
      expect(root().querySelector('.stops__selected')!.textContent).toBe('80');
    });

    it('previews a step without applying it, and applies it on «Εφαρμογή»', async () => {
      await open();
      const before = page.preview().size;
      page.selectStep(4);
      fixture.detectChanges();
      expect(text('settings-font-value')).toBe('100%');
      expect(page.preview().size).toBeGreaterThan(before);
      expect(data[FONT_STEP_KEY]).toBeUndefined();
      expect(document.documentElement.style.fontSize).toBe('');

      await click('settings-font-apply');
      expect(data[FONT_STEP_KEY]).toBe('100');
      expect(document.documentElement.style.fontSize).not.toBe('');
      expect(el('settings-font-applied')).not.toBeNull();
    });

    it('takes only a step the slider can stop on', async () => {
      await open();
      page.selectStep('2');
      page.selectStep(0.6);
      expect(page.selectedStep()).toBe(40);
    });
  });

  describe('theme', () => {
    it('marks the saved theme, and a tap applies and saves another', async () => {
      await open({ [THEME_MODE_KEY]: 'dark' });
      expect(el('settings-theme-dark')!.getAttribute('aria-checked')).toBe('true');
      expect(el('settings-theme-light')!.getAttribute('aria-checked')).toBe('false');

      await click('settings-theme-high_contrast');
      expect(data[THEME_MODE_KEY]).toBe('high_contrast');
      expect(document.documentElement.classList.contains('lbm-theme-high-contrast')).toBe(true);
      expect(el('settings-theme-high_contrast')!.getAttribute('aria-checked')).toBe('true');
    });

    it('keeps a choice made before the saved values are read', async () => {
      let release!: () => void;
      await open({ [THEME_MODE_KEY]: 'light', [FONT_STEP_KEY]: '80' }, 'el', new Promise((done) => (release = done)));
      await page.selectTheme('dark');
      page.selectStep(0);
      release();
      await fixture.whenStable();
      await new Promise((done) => setTimeout(done));
      expect(page.themeMode()).toBe('dark');
      expect(data[THEME_MODE_KEY]).toBe('dark');
      expect(page.selectedStep()).toBe(20);
      expect(page.appliedStep()).toBe(80);
    });
  });

  describe('language', () => {
    it('names the current language and asks before another', async () => {
      await open({ [LANGUAGE_CODE_KEY]: 'el' });
      expect(text('settings-language-current')).toContain('Ελληνικά');
      expect(el('settings-language-el')!.getAttribute('aria-checked')).toBe('true');

      await click('settings-language-el');
      expect(confirm).not.toHaveBeenCalled();

      await click('settings-language-en');
      expect(confirm).toHaveBeenCalledWith('en', false);
      expect(data[LANGUAGE_CODE_KEY]).toBe('el');
    });

    it('asks once for a double tap', async () => {
      await open({ [LANGUAGE_CODE_KEY]: 'el' });
      let shown!: () => void;
      confirm.mockImplementation(() => new Promise<void>((done) => (shown = done)));
      el('settings-language-en')!.click();
      el('settings-language-en')!.click();
      expect(confirm).toHaveBeenCalledTimes(1);
      shown();
      await fixture.whenStable();
      el('settings-language-en')!.click();
      expect(confirm).toHaveBeenCalledTimes(2);
    });
  });

  describe('voice', () => {
    it('says there is no shift, and «Μηδενισμός» is off', async () => {
      await open();
      expect(text('settings-voice-current')).toBe('Καθολική μεταφορά: καμία');
      expect((el('settings-voice-reset') as HTMLButtonElement).disabled).toBe(true);
    });

    it('shows the saved shift, and «Μηδενισμός» puts it back to 0', async () => {
      await open({ [GLOBAL_BASE_SHIFT_KEY]: '-6' });
      expect(text('settings-voice-current')).toContain('-6');

      await click('settings-voice-reset');
      expect(data[GLOBAL_BASE_SHIFT_KEY]).toBe('0');
      expect((el('settings-voice-reset') as HTMLButtonElement).disabled).toBe(true);
    });

    it('stops a background ison before it listens, and releases the microphone on close', async () => {
      await open();
      await click('settings-voice-find');
      expect(page.voiceOpen()).toBe(true);

      page.listen(true);
      page.listen(true);
      expect(events).toEqual(['background stop', 'mic start']);

      page.applyGlobalShift(50);
      expect(data[GLOBAL_BASE_SHIFT_KEY]).toBe('36');

      page.closeVoice();
      expect(events).toEqual(['background stop', 'mic start', 'mic stop']);
      expect(page.voiceOpen()).toBe(false);
      await fixture.whenStable();
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('true');
    });

    it('tells the test a background ison will stop only while one plays', async () => {
      await open();
      expect(page.isonWillStop()).toBe(false);
      background.playing.set({} as BackgroundIsonRequest);
      expect(page.isonWillStop()).toBe(true);
    });

    it('lets the microphone go when the page goes', async () => {
      await open();
      page.findVoice();
      page.listen(true);
      page.ionViewWillLeave();
      expect(events.at(-1)).toBe('mic stop');
      expect(page.voiceOpen()).toBe(false);
    });

    it('lets the microphone go while the app is out of sight, and takes it again when back (native onStop, onStart)', async () => {
      let state: DocumentVisibilityState = 'visible';
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state);
      const turn = (to: DocumentVisibilityState): void => {
        state = to;
        document.dispatchEvent(new Event('visibilitychange'));
      };
      await open();
      turn('hidden');
      turn('visible');
      expect(events).toEqual([]);

      page.findVoice();
      page.listen(true);
      turn('hidden');
      expect(events).toEqual(['background stop', 'mic start', 'mic stop']);
      turn('visible');
      expect(events.at(-1)).toBe('mic start');

      page.closeVoice();
      fixture.destroy();
      turn('hidden');
      turn('visible');
      expect(events.at(-1)).toBe('mic stop');
    });
  });

  it('links the privacy policy the Play listing declares, for the browser to open', async () => {
    await open();
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="settings-privacy-open"]');
    expect(link?.getAttribute('href')).toBe('https://github.com/JohnChourp/LearnByzantineMusic/blob/master/PRIVACY.md');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.textContent).toContain('Διάβασε την πολιτική');
  });

  it('on Android opens the policy itself, and says so only when there is no browser', async () => {
    await open();
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    const present = vi.fn(() => Promise.resolve());
    const create = vi
      .spyOn(TestBed.inject(ToastController), 'create')
      .mockResolvedValue({ present } as unknown as HTMLIonToastElement);
    const native = vi.fn(() => Promise.resolve({ opened: true }));
    const card = fixture.debugElement.query(By.directive(PrivacyCardComponent));
    (card.componentInstance as PrivacyCardComponent).usePage({ open: native });
    const tap = async (): Promise<boolean> => {
      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      el('settings-privacy-open')!.dispatchEvent(event);
      await fixture.whenStable();
      return event.defaultPrevented;
    };

    expect(await tap()).toBe(true);
    expect(native).toHaveBeenCalledWith({
      url: 'https://github.com/JohnChourp/LearnByzantineMusic/blob/master/PRIVACY.md',
    });
    expect(create).not.toHaveBeenCalled();

    native.mockResolvedValue({ opened: false });
    await tap();
    await vi.waitFor(() => expect(present).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Δεν βρέθηκε browser για να ανοίξει η σελίδα.' }),
    );

    native.mockRejectedValue(new Error('no activity'));
    await tap();
    await vi.waitFor(() => expect(present).toHaveBeenCalledTimes(2));
  });
});
