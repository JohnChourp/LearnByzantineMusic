import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { SETTINGS_GROUP } from '../../prefs/app-prefs';
import { AppPrefStores, type PreferencesApi } from '../../prefs/pref-stores';
import { LearningData } from '../../settings/learning-data';
import type { LearningDataFilesPlugin } from '../../settings/learning-data-files';

import { LEARNING_DATA_DIALOG, LearningDataCardComponent } from './learning-data-card.component';

/** A `Preferences` with its two files, as on Android. */
function fakePreferences(files: Record<string, Record<string, string>>): PreferencesApi {
  let group = SETTINGS_GROUP;
  const file = () => (files[group] ??= {});
  return {
    configure: ({ group: chosen }) => {
      group = chosen;
      return Promise.resolve();
    },
    get: ({ key }) => Promise.resolve({ value: file()[key] ?? null }),
    set: ({ key, value }) => {
      file()[key] = value;
      return Promise.resolve();
    },
    remove: ({ key }) => {
      delete file()[key];
      return Promise.resolve();
    },
    keys: () => Promise.resolve({ keys: Object.keys(file()) }),
  };
}

interface ShownAlert {
  cssClass?: string;
  header: string;
  message: string;
  buttons: { text: string; role: string }[];
}

/**
 * «Δεδομένα μάθησης» on the settings page (ClickUp 1amndjntq9f, PR 3), as the native `SettingsActivity` runs it:
 * the file saved and opened through the pickers, an import checked, confirmed and written, and the reset.
 */
describe('LearningDataCardComponent (native LearningDataCard, SettingsActivity)', () => {
  let fixture: ComponentFixture<LearningDataCardComponent>;
  let files: Record<string, Record<string, string>>;
  let alerts: ShownAlert[];
  let toasts: string[];
  let answer: string;
  let saved: { fileName: string; text: string; folder?: string }[];
  let picker: LearningDataFilesPlugin;
  let restarted: number;

  async function open(stored: Record<string, Record<string, string>> = {}): Promise<void> {
    files = stored;
    alerts = [];
    toasts = [];
    saved = [];
    restarted = 0;
    answer = 'confirm';
    picker = {
      save: (options) => {
        saved.push(options);
        return Promise.resolve({ cancelled: false, written: true });
      },
      open: () => Promise.resolve({ cancelled: true }),
    };
    TestBed.configureTestingModule({
      imports: [LearningDataCardComponent],
      providers: [
        provideAppTransloco(),
        {
          provide: AlertController,
          useValue: {
            create: (options: ShownAlert) => {
              alerts.push(options);
              return Promise.resolve({
                present: () => Promise.resolve(),
                onDidDismiss: () => Promise.resolve({ role: answer }),
              });
            },
          },
        },
        {
          provide: ToastController,
          useValue: {
            create: (options: { message: string }) => {
              toasts.push(options.message);
              return Promise.resolve({ present: () => Promise.resolve() });
            },
          },
        },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    transloco.setActiveLang('el');
    TestBed.inject(AppPrefStores).usePreferences(fakePreferences(files));
    TestBed.inject(LearningData).useFiles(
      {
        save: (options) => picker.save(options),
        open: (options) => picker.open(options),
      },
      () => new Date(2026, 11, 14, 20, 30),
    );
    fixture = TestBed.createComponent(LearningDataCardComponent);
    const card = fixture.componentInstance as unknown as { restartApp: () => void };
    card.restartApp = () => (restarted += 1);
    fixture.detectChanges();
  }

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  /** The phone's preferences failing at [operation] from now on. */
  function failPreferences(operation: 'keys' | 'remove'): void {
    const broken = () => Promise.reject(new Error('storage'));
    TestBed.inject(AppPrefStores).usePreferences({ ...fakePreferences(files), [operation]: broken });
  }

  const button = (id: string): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`)!;
  const card = (): LearningDataCardComponent => fixture.componentInstance;

  it('shows the native card: its title, «Εξαγωγή» beside «Εισαγωγή», and the reset', async () => {
    await open();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.lesson-card__title')!.textContent!.trim()).toBe('Δεδομένα μάθησης');
    expect(button('settings-learning-data-export').textContent!.trim()).toBe('Εξαγωγή');
    expect(button('settings-learning-data-import').textContent!.trim()).toBe('Εισαγωγή');
    expect(button('settings-learning-data-reset').textContent!.trim()).toBe('Μηδενισμός προόδου');
  });

  describe('export', () => {
    it('saves the file under the native name, opening in the notes folder, and says so', async () => {
      await open({
        [SETTINGS_GROUP]: { app_font_step: '80', app_language_onboarding_completed: 'true' },
        lbm_device: { notes_folder_tree_uri: 'content://notes', recordings_output_format: 'WAV' },
      });
      await card().exportData();
      expect(saved).toHaveLength(1);
      expect(saved[0].fileName).toBe('LearnByzantineMusic-learning-data-2026-12-14.json');
      expect(saved[0].folder).toBe('content://notes');
      const file = JSON.parse(saved[0].text) as { exportedAt: number; stores: Record<string, unknown> };
      expect(file.exportedAt).toBe(new Date(2026, 11, 14, 20, 30).getTime());
      expect(file.stores).toEqual({
        learn_byzantine_music_settings: { app_font_step: { type: 'INT', value: 80 } },
        learn_byzantine_music_recordings: { recordings_output_format: { type: 'STRING', value: 'WAV' } },
      });
      expect(toasts).toEqual(['Τα δεδομένα μάθησης αποθηκεύτηκαν στο αρχείο.']);
    });

    it('says nothing when the picker is closed, and that it failed when the file was not written', async () => {
      await open();
      picker.save = () => Promise.resolve({ cancelled: true });
      await card().exportData();
      expect(toasts).toEqual([]);
      picker.save = () => Promise.resolve({ cancelled: false, written: false });
      await card().exportData();
      picker.save = () => Promise.reject(new Error('NO_PICKER'));
      await card().exportData();
      expect(toasts).toEqual([
        'Η εξαγωγή απέτυχε: το αρχείο δεν γράφτηκε.',
        'Η εξαγωγή απέτυχε: το αρχείο δεν γράφτηκε.',
      ]);
    });

    it('says that it failed when the preferences cannot be read, and opens no picker', async () => {
      await open();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      failPreferences('keys');
      await card().exportData();
      expect(saved).toEqual([]);
      expect(toasts).toEqual(['Η εξαγωγή απέτυχε: το αρχείο δεν γράφτηκε.']);
    });
  });

  describe('import', () => {
    const file = (stores: Record<string, unknown>) =>
      JSON.stringify({ schemaVersion: 1, exportedAt: Date.UTC(2026, 8, 26, 12), appVersion: '1.17.0', stores });
    const opens = (text: string) => {
      picker.open = () => Promise.resolve({ cancelled: false, text });
    };

    it('lists what changes, and once confirmed writes only that and starts the app again', async () => {
      await open({ [SETTINGS_GROUP]: { app_font_step: '40', app_theme_mode: 'dark' } });
      opens(
        file({
          learn_byzantine_music_settings: {
            app_font_step: { type: 'INT', value: 80 },
            learning_completed_step_ids: { type: 'STRING_SET', value: ['phthongs_names', 'ascents'] },
          },
          learn_byzantine_music_recordings: { recordings_output_format: { type: 'STRING', value: 'WAV' } },
        }),
      );
      await card().importData();
      expect(alerts).toHaveLength(1);
      expect(alerts[0].cssClass).toBe(LEARNING_DATA_DIALOG);
      expect(alerts[0].header).toBe('Εισαγωγή δεδομένων μάθησης;');
      expect(alerts[0].message).toBe(
        'Από το αρχείο (έκδοση 1.17.0, 26 Σεπ 2026) θα αλλάξουν μόνο:\n\n' +
          '• Μέγεθος γραμμάτων\n• Πρόοδος «Από το μηδέν»: 2 από 9\n• Μορφή ηχογράφησης\n\n' +
          'Όλα τα άλλα μένουν όπως είναι. Μετά η εφαρμογή ξεκινά ξανά, για να ισχύσουν γλώσσα και θέμα.',
      );
      expect(alerts[0].buttons.map((b) => b.text)).toEqual(['Άκυρο', 'Εισαγωγή']);
      expect(files[SETTINGS_GROUP]).toEqual({
        app_font_step: '80',
        app_theme_mode: 'dark',
        learning_completed_step_ids: '["ascents","phthongs_names"]',
      });
      expect(files['lbm_device']).toEqual({ recordings_output_format: 'WAV' });
      expect(restarted).toBe(1);
    });

    it('writes nothing when «Άκυρο» is pressed', async () => {
      await open({ [SETTINGS_GROUP]: { app_font_step: '40' } });
      opens(file({ learn_byzantine_music_settings: { app_font_step: { type: 'INT', value: 80 } } }));
      answer = 'cancel';
      await card().importData();
      expect(files[SETTINGS_GROUP]).toEqual({ app_font_step: '40' });
      expect(restarted).toBe(0);
    });

    it('says why a file is refused, and writes nothing', async () => {
      await open({ [SETTINGS_GROUP]: { app_font_step: '40' } });
      const cases: [string, string][] = [
        ['{ not json', 'Αυτό δεν είναι αρχείο «Δεδομένα μάθησης», ή έχει χαλάσει. Δεν άλλαξε τίποτα.'],
        [
          JSON.stringify({ schemaVersion: 2 }),
          'Το αρχείο φτιάχτηκε από νεότερη έκδοση της εφαρμογής. Ενημέρωσε την εφαρμογή και ξαναδοκίμασε· δεν άλλαξε τίποτα.',
        ],
        [
          file({ learn_byzantine_music_settings: { app_font_step: { type: 'INT', value: 55 } } }),
          'Το αρχείο έχει τιμή που δεν δέχεται η εφαρμογή (app_font_step). Δεν άλλαξε τίποτα.',
        ],
        [
          file({ learn_byzantine_music_notes: { notes_folder_tree_uri: { type: 'STRING', value: 'x' } } }),
          'Το αρχείο έχει ρύθμιση που αυτή η έκδοση δεν εισάγει (notes_folder_tree_uri). Ενημέρωσε την εφαρμογή· δεν άλλαξε τίποτα.',
        ],
        [file({}), 'Το αρχείο δεν έχει τίποτα για εισαγωγή.'],
      ];
      for (const [text, message] of cases) {
        opens(text);
        await card().importData();
        expect(alerts.at(-1)!.message, text).toBe(message);
        expect(alerts.at(-1)!.buttons.map((b) => b.text)).toEqual(['Εντάξει']);
      }
      expect(alerts.at(-1)!.header).toBe('Η εισαγωγή δεν έγινε');
      picker.open = () => Promise.reject(Object.assign(new Error('unreadable'), { code: 'READ_FAILED' }));
      await card().importData();
      expect(alerts.at(-1)!.message).toBe('Δεν ήταν δυνατό να διαβαστεί το αρχείο. Δεν άλλαξε τίποτα.');
      expect(files[SETTINGS_GROUP]).toEqual({ app_font_step: '40' });
      expect(restarted).toBe(0);
    });

    it('says nothing when no picker could open: no file was chosen, so none was unreadable', async () => {
      await open();
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      for (const code of ['NO_PICKER', 'PICKER_OPEN', undefined]) {
        picker.open = () => Promise.reject(Object.assign(new Error('no picker'), { code }));
        await card().importData();
      }
      expect(alerts).toEqual([]);
    });

    it('does nothing when the picker is closed, and opens one picker for a double tap', async () => {
      await open();
      let opened = 0;
      let close!: () => void;
      picker.open = () => {
        opened += 1;
        return new Promise((resolve) => (close = () => resolve({ cancelled: true })));
      };
      const first = card().importData();
      await card().importData();
      await card().exportData();
      await vi.waitFor(() => expect(opened).toBe(1));
      close();
      await first;
      expect(opened).toBe(1);
      expect(saved).toEqual([]);
      expect(alerts).toEqual([]);
    });
  });

  describe('reset', () => {
    it('asks first, then starts the «Από το μηδέν» path over and says so', async () => {
      await open({ [SETTINGS_GROUP]: { learning_completed_step_ids: '["ascents"]', app_font_step: '80' } });
      answer = 'cancel';
      await card().resetProgress();
      expect(alerts[0].header).toBe('Μηδενισμός προόδου;');
      expect(alerts[0].buttons.map((b) => b.text)).toEqual(['Άκυρο', 'Μηδενισμός']);
      expect(files[SETTINGS_GROUP]['learning_completed_step_ids']).toBe('["ascents"]');

      answer = 'confirm';
      await card().resetProgress();
      expect(files[SETTINGS_GROUP]).toEqual({ app_font_step: '80' });
      expect(toasts).toEqual(['Η πρόοδος μηδενίστηκε.']);
    });

    it('does not say the progress was reset when it was not', async () => {
      await open({ [SETTINGS_GROUP]: { learning_completed_step_ids: '["ascents"]' } });
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      failPreferences('remove');
      await card().resetProgress();
      expect(files[SETTINGS_GROUP]['learning_completed_step_ids']).toBe('["ascents"]');
      expect(toasts).toEqual([]);
    });
  });
});
