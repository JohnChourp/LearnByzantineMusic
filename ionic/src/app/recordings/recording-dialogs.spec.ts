import { TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import { AppRecordingsIndex } from './app-recordings-index';
import { FRAMEWORK_DIALOG, FRAMEWORK_TEXT_DIALOG, RecordingDialogs } from './recording-dialogs';

/** The recordings' dialogs are the native framework `AlertDialog`s: the class gives them its look (`overlays.scss`). */
describe('RecordingDialogs', () => {
  function setUp(role: string, values: { name?: string } = {}) {
    const created: { cssClass?: string | string[] }[] = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: AppRecordingsIndex, useValue: {} },
        { provide: ToastController, useValue: {} },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        {
          provide: AlertController,
          useValue: {
            create: async (options: { cssClass?: string | string[] }) => {
              created.push(options);
              return {
                present: async () => undefined,
                onDidDismiss: async () => ({ role, data: { values } }),
              };
            },
          },
        },
      ],
    });
    return { dialogs: TestBed.inject(RecordingDialogs), created };
  }

  it('names the classes `overlays.scss` styles and the e2e tests present', () => {
    expect(FRAMEWORK_DIALOG).toBe('lbm-framework-dialog');
    expect(FRAMEWORK_TEXT_DIALOG).toBe('lbm-framework-dialog--text');
  });

  it('asks in the framework dialog', async () => {
    const { dialogs, created } = setUp('confirm');
    await expect(dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή')).resolves.toBe(true);
    expect(created.map((options) => options.cssClass)).toEqual([FRAMEWORK_DIALOG]);
  });

  it('asks for a name in the framework dialog with a text box', async () => {
    const { dialogs, created } = setUp('confirm', { name: 'Νέος' });
    await expect(dialogs.askText('Νέος φάκελος', null, '', 'Όνομα φακέλου', 'Δημιουργία')).resolves.toBe('Νέος');
    expect(created.map((options) => options.cssClass)).toEqual([[FRAMEWORK_DIALOG, FRAMEWORK_TEXT_DIALOG]]);
  });

  it("says a recording removed outside the app in the words of the page that asked, the manager's by default", async () => {
    const toasts: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AppRecordingsIndex,
          useValue: { delete: async () => 'REMOVED', rename: async () => 'REMOVED' },
        },
        {
          provide: ToastController,
          useValue: {
            create: async ({ message }: { message: string }) => ({ present: async () => toasts.push(message) }),
          },
        },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        {
          provide: AlertController,
          useValue: {
            create: async () => ({
              present: async () => undefined,
              onDidDismiss: async () => ({ role: 'confirm', data: { values: { name: 'new' } } }),
            }),
          },
        },
      ],
    });
    const dialogs = TestBed.inject(RecordingDialogs);
    const item = {
      type: 'AUDIO_FILE' as const,
      name: 'a.flac',
      uri: 'content://doc/a.flac',
      parentUri: 'content://doc',
      mimeType: 'audio/flac',
      relativePath: 'a.flac',
      createdTs: 0,
      updatedTs: 0,
    };
    expect(await dialogs.delete('content://tree/root', item)).toBe('REMOVED');
    expect(await dialogs.delete('content://tree/root', item, () => true, 'recordings_error_removed')).toBe('REMOVED');
    expect(await dialogs.rename('content://tree/root', item, () => true, 'recordings_error_removed')).toBe('REMOVED');
    expect(toasts).toEqual([
      'recordings_manage_error_entry_removed',
      'recordings_error_removed',
      'recordings_error_removed',
    ]);
  });
});
