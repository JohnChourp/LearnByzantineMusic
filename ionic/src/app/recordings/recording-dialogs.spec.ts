import { TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import { AppRecordingsIndex } from './app-recordings-index';
import { ANSWER_QUIET_MS, FRAMEWORK_DIALOG, FRAMEWORK_TEXT_DIALOG, RecordingDialogs } from './recording-dialogs';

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

  describe('with a question open (1amndjnxrr0)', () => {
    /** Alerts that stay until [answer] is called; while [failing], none can be shown. */
    function hold() {
      const open: { element: { isConnected: boolean }; answer: (role: string) => void }[] = [];
      const failing = { on: false };
      TestBed.configureTestingModule({
        providers: [
          { provide: AppRecordingsIndex, useValue: {} },
          { provide: ToastController, useValue: {} },
          { provide: TranslocoService, useValue: { translate: (key: string) => key } },
          {
            provide: AlertController,
            useValue: {
              create: async () => {
                let answer: (role: string) => void = () => undefined;
                const answered = new Promise((resolve) => {
                  answer = (role) => resolve({ role, data: { values: { name: 'Νέος' } } });
                });
                const element = {
                  isConnected: true,
                  present: async () => {
                    if (failing.on) throw new Error('not shown');
                  },
                  onDidDismiss: () => answered,
                };
                open.push({ element, answer });
                return element;
              },
            },
          },
        ],
      });
      return { dialogs: TestBed.inject(RecordingDialogs), open, failing };
    }

    it('opens no other for a second press, at once or later: that one counts as cancelled', async () => {
      const { dialogs, open } = hold();
      const first = dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      const atOnce = dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open.length).toBeGreaterThan(0));
      const later = dialogs.askText('Νέος φάκελος', null, '', 'Όνομα φακέλου', 'Δημιουργία');
      await new Promise((resolve) => setTimeout(resolve));
      expect(open).toHaveLength(1);
      await expect(atOnce).resolves.toBe(false);
      await expect(later).resolves.toBeNull();
      open[0].answer('confirm');
      await expect(first).resolves.toBe(true);
    });

    it('asks again after the answer, and after a question that could not be shown', async () => {
      const { dialogs, open, failing } = hold();
      failing.on = true;
      await expect(dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή')).rejects.toThrow('not shown');
      failing.on = false;
      for (const count of [2, 3]) {
        const asked = dialogs.askText('Νέος φάκελος', null, '', 'Όνομα φακέλου', 'Δημιουργία');
        await vi.waitFor(() => expect(open).toHaveLength(count));
        open[count - 1].answer('confirm');
        await expect(asked).resolves.toBe('Νέος');
      }
    });

    it('is not held up by a question that left the screen without a word', async () => {
      const { dialogs, open } = hold();
      void dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open).toHaveLength(1));
      open[0].element.isConnected = false;
      const second = dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open).toHaveLength(2));
      // The late answer of the first lets no third in beside the second.
      open[0].answer('cancel');
      await new Promise((resolve) => setTimeout(resolve));
      void dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await new Promise((resolve) => setTimeout(resolve));
      expect(open).toHaveLength(2);
      open[1].answer('confirm');
      await expect(second).resolves.toBe(true);
    });
  });

  describe('with a hurried tap on the answer (1amndjny2zw)', () => {
    /** Alerts that come up when [show] is called, with the clock in [clock]. */
    function setUpAlerts() {
      const clock = { now: 1000 };
      vi.spyOn(performance, 'now').mockImplementation(() => clock.now);
      const open: { press: (role: string) => unknown; show: () => Promise<void>; answer: (role: string) => void }[] =
        [];
      TestBed.configureTestingModule({
        providers: [
          { provide: AppRecordingsIndex, useValue: {} },
          { provide: ToastController, useValue: {} },
          { provide: TranslocoService, useValue: { translate: (key: string) => key } },
          {
            provide: AlertController,
            useValue: {
              create: async ({ buttons }: { buttons: { role: string; handler?: () => unknown }[] }) => {
                let show: () => void = () => undefined;
                let answer: (role: string) => void = () => undefined;
                const shown = new Promise<void>((resolve) => (show = resolve));
                const answered = new Promise((resolve) => (answer = (role) => resolve({ role })));
                open.push({
                  press: (role) => buttons.find((button) => button.role === role)?.handler?.(),
                  show: async () => {
                    show();
                    await new Promise((resolve) => setTimeout(resolve));
                  },
                  answer,
                });
                return { isConnected: true, present: () => shown, onDidDismiss: () => answered };
              },
            },
          },
        ],
      });
      return { dialogs: TestBed.inject(RecordingDialogs), open, clock };
    }

    afterEach(() => vi.restoreAllMocks());

    for (const [name, ask] of [
      ['a question', (dialogs: RecordingDialogs) => dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή')],
      [
        'a name',
        (dialogs: RecordingDialogs) => dialogs.askText('Νέος φάκελος', null, '', 'Όνομα φακέλου', 'Δημιουργία'),
      ],
    ] as const)
      it(`leaves ${name} open until it has been on the screen, untouched, for ANSWER_QUIET_MS`, async () => {
        const { dialogs, open, clock } = setUpAlerts();
        void ask(dialogs);
        await vi.waitFor(() => expect(open).toHaveLength(1));
        // Still coming up, however long that takes.
        clock.now += 2 * ANSWER_QUIET_MS;
        expect(open[0].press('confirm')).toBe(false);
        await open[0].show();
        expect(open[0].press('confirm')).toBe(false);
        clock.now += ANSWER_QUIET_MS - 1;
        expect(open[0].press('confirm')).toBe(false);
        // That tap started the time again.
        clock.now += ANSWER_QUIET_MS - 1;
        expect(open[0].press('confirm')).toBe(false);
        clock.now += ANSWER_QUIET_MS;
        expect(open[0].press('confirm')).not.toBe(false);
      });

    it('cancels at once', async () => {
      const { dialogs, open } = setUpAlerts();
      void dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open).toHaveLength(1));
      await open[0].show();
      expect(open[0].press('cancel')).toBeUndefined();
    });

    it('gives each question its own time', async () => {
      const { dialogs, open, clock } = setUpAlerts();
      const first = dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open).toHaveLength(1));
      await open[0].show();
      clock.now += ANSWER_QUIET_MS;
      open[0].answer('cancel');
      await expect(first).resolves.toBe(false);
      void dialogs.ask('Διαγραφή', 'Να διαγραφεί;', 'Διαγραφή');
      await vi.waitFor(() => expect(open).toHaveLength(2));
      // The first one's time has passed, and this one is not on the screen yet.
      expect(open[1].press('confirm')).toBe(false);
      await open[1].show();
      expect(open[1].press('confirm')).toBe(false);
    });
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
