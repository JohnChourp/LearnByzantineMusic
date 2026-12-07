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
});
