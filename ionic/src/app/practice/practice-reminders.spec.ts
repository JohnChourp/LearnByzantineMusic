import { TestBed } from '@angular/core/testing';
import type { PluginListenerHandle } from '@capacitor/core';
import type { ActionPerformed, PermissionStatus, ScheduleOptions } from '@capacitor/local-notifications';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { NOTIFICATIONS_ASKED_KEY } from '../audio/background-ison';
import { provideAppTransloco } from '../i18n/transloco';
import type { KeyValueStore } from '../settings/app-language';

import { PRACTICE_LOG_KEY, PracticeLogStore } from './practice-log-store';
import {
  FIRST_REMINDER_ID,
  PracticeReminders,
  REMINDER_CHANNEL,
  REMINDER_ENABLED_KEY,
  REMINDER_MINUTE_KEY,
  reminderId,
} from './practice-reminders';

/** Wednesday 9 December 2026, 10:00 on the test's clock. */
const NOW = new Date(2026, 11, 9, 10, 0);

function store(values: Record<string, string>, calls: string[], name: string): KeyValueStore {
  return {
    get: ({ key }) => Promise.resolve({ value: key in values ? values[key] : null }),
    set: ({ key, value }) => {
      calls.push(`${name}.set ${key}=${value}`);
      values[key] = value;
      return Promise.resolve();
    },
  };
}

describe('PracticeReminders (native PracticeReminders, PracticeReminderWorker)', () => {
  let reminders: PracticeReminders;
  let settings: Record<string, string>;
  let device: Record<string, string>;
  let display: PermissionStatus['display'];
  let calls: string[];
  let scheduled: ScheduleOptions[];
  let tapped: ((action: ActionPerformed) => void) | undefined;
  let navigateForward: ReturnType<typeof vi.fn>;
  let navigation: string[];
  let navigateRoot: ReturnType<typeof vi.fn>;

  async function setUp(practice: string | null = null, lang = 'el'): Promise<void> {
    settings = {};
    device = {};
    display = 'granted';
    calls = [];
    scheduled = [];
    tapped = undefined;
    navigation = [];
    navigateForward = vi.fn((url: string) => {
      navigation.push(`forward ${url}`);
      return Promise.resolve(true);
    });
    navigateRoot = vi.fn((url: string, options: unknown) => {
      navigation.push(`root ${url} ${JSON.stringify(options)}`);
      return Promise.resolve(true);
    });
    TestBed.configureTestingModule({
      providers: [provideAppTransloco(), { provide: NavController, useValue: { navigateForward, navigateRoot } }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    TestBed.inject(PracticeLogStore).useStore({
      get: ({ key }) => Promise.resolve({ value: key === PRACTICE_LOG_KEY ? practice : null }),
      set: () => Promise.resolve(),
    });
    reminders = TestBed.inject(PracticeReminders);
    reminders.useStores(store(settings, calls, 'settings'), store(device, calls, 'device'));
    reminders.available = true;
    reminders.platform = 'android';
    reminders.notifications = {
      schedule: vi.fn((options: ScheduleOptions) => {
        calls.push('schedule');
        scheduled.push(options);
        return Promise.resolve({ notifications: options.notifications.map(({ id }) => ({ id })) });
      }),
      cancel: vi.fn(() => {
        calls.push('cancel');
        return Promise.resolve();
      }),
      checkPermissions: vi.fn(() => Promise.resolve({ display })),
      requestPermissions: vi.fn(() => {
        calls.push('request');
        return Promise.resolve({ display });
      }),
      addListener: vi.fn((_event: string, listener: (action: ActionPerformed) => void) => {
        tapped = listener;
        return Promise.resolve({ remove: () => Promise.resolve() });
      }),
    } as unknown as PracticeReminders['notifications'];
    reminders.native = {
      ensureChannel: vi.fn(() => {
        calls.push('channel');
        return Promise.resolve();
      }),
      openNotificationSettings: vi.fn(() => Promise.resolve()),
      timeFormat: vi.fn(() => Promise.resolve({ is24Hour: true })),
      pickTime: vi.fn(() => Promise.resolve({ picked: true, hour: 6, minute: 30 })),
    };
  }

  function log(days: string[]): string {
    return JSON.stringify({ schemaVersion: 1, days: days.map((date) => ({ date, sessions: 1, minutes: 5 })) });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sets nothing while the reminder is off, and takes away the ones still to come', async () => {
    await setUp();

    await reminders.plan();

    expect(reminders.notifications.cancel).toHaveBeenCalledWith({
      notifications: Array.from({ length: 31 }, (_, i) => ({ id: FIRST_REMINDER_ID + i })),
    });
    expect(calls).toEqual(['cancel']);
  });

  it('sets 30 reminders at 19:00 by default, on the silent channel, each saying what the native one would', async () => {
    await setUp(log(['2026-12-07', '2026-12-08']));
    settings[REMINDER_ENABLED_KEY] = 'true';

    await reminders.plan();

    expect(calls).toEqual(['cancel', 'channel', 'schedule']);
    expect(reminders.native.ensureChannel).toHaveBeenCalledWith({
      name: 'Υπενθύμιση εξάσκησης',
      description: 'Μία φορά την ημέρα, στην ώρα που διάλεξες, αν δεν έχεις εξασκηθεί ακόμη.',
    });
    const notifications = scheduled[0].notifications;
    expect(notifications).toHaveLength(30);
    expect(notifications[0]).toEqual({
      // One id per date, in a ring of 31: 2026-12-09 is day 20796 since 1970, and 20796 % 31 = 26.
      id: FIRST_REMINDER_ID + 26,
      title: 'Πεντάλεπτο της ημέρας',
      body: 'Συνέχεια ημερών: 2 — πέντε λεπτά για να συνεχίσει.',
      channelId: REMINDER_CHANNEL,
      smallIcon: 'ic_notification_practice',
      autoCancel: true,
      isExactNotification: false,
      schedule: { at: new Date(2026, 11, 9, 19, 0), allowWhileIdle: true },
    });
    expect(notifications[1].body).toBe('Δεν έχεις εξασκηθεί ακόμη σήμερα — πέντε λεπτά αρκούν.');
    expect(notifications[1].schedule?.at).toEqual(new Date(2026, 11, 10, 19, 0));
    expect(notifications.map(({ id }) => id)).toEqual(
      Array.from({ length: 30 }, (_, i) => FIRST_REMINDER_ID + ((26 + i) % 31)),
    );
  });

  it('leaves out a practised today and uses the stored time', async () => {
    await setUp(log(['2026-12-09']));
    settings[REMINDER_ENABLED_KEY] = 'true';
    settings[REMINDER_MINUTE_KEY] = '1305';

    await reminders.plan();

    const notifications = scheduled[0].notifications;
    expect(notifications).toHaveLength(29);
    expect(notifications[0].id).toBe(FIRST_REMINDER_ID + 27);
    expect(notifications[0].schedule?.at).toEqual(new Date(2026, 11, 10, 21, 45));
    expect(notifications[0].body).toBe('Συνέχεια ημερών: 1 — πέντε λεπτά για να συνεχίσει.');
  });

  it('sets nothing while notifications are refused', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    display = 'denied';

    await reminders.plan();

    expect(calls).toEqual(['cancel']);
  });

  it('writes the texts in the language shown', async () => {
    await setUp(null, 'en');
    settings[REMINDER_ENABLED_KEY] = 'true';

    await reminders.plan();

    expect(scheduled[0].notifications[0].title).toBe('Five minutes a day');
  });

  it('asks for notifications when switched on, once per install on Android, marking it before the prompt', async () => {
    await setUp();
    display = 'prompt';

    await reminders.setEnabled(true);

    expect(calls).toEqual([
      `settings.set ${REMINDER_ENABLED_KEY}=true`,
      `device.set ${NOTIFICATIONS_ASKED_KEY}=true`,
      'request',
      'cancel',
    ]);

    calls.length = 0;
    await reminders.setEnabled(true);
    expect(calls).not.toContain('request');
  });

  it('does not ask once the background ison asked, nor when notifications are allowed or refused for good', async () => {
    await setUp();
    device[NOTIFICATIONS_ASKED_KEY] = 'true';
    display = 'prompt-with-rationale';
    await reminders.setEnabled(true);
    expect(calls).not.toContain('request');

    delete device[NOTIFICATIONS_ASKED_KEY];
    for (const answer of ['granted', 'denied'] as const) {
      display = answer;
      await reminders.setEnabled(true);
      expect(calls).not.toContain('request');
    }
    expect(device[NOTIFICATIONS_ASKED_KEY]).toBeUndefined();
  });

  it('asks when Android would explain first, too', async () => {
    await setUp();
    display = 'prompt-with-rationale';

    await reminders.setEnabled(true);

    expect(calls).toContain('request');
    expect(device[NOTIFICATIONS_ASKED_KEY]).toBe('true');
  });

  it('a prompt that fails still sets the reminders, as far as they can be', async () => {
    await setUp();
    display = 'prompt';
    vi.mocked(reminders.notifications.requestPermissions).mockRejectedValueOnce(new Error('no activity'));

    await reminders.setEnabled(true);

    expect(calls).toEqual([
      `settings.set ${REMINDER_ENABLED_KEY}=true`,
      `device.set ${NOTIFICATIONS_ASKED_KEY}=true`,
      'cancel',
    ]);
  });

  it('asks on iOS whatever the ison marked: iOS shows its prompt only once by itself', async () => {
    await setUp();
    reminders.platform = 'ios';
    device[NOTIFICATIONS_ASKED_KEY] = 'true';
    display = 'prompt';

    await reminders.setEnabled(true);

    expect(calls).toEqual([`settings.set ${REMINDER_ENABLED_KEY}=true`, 'request', 'cancel']);
  });

  it('switched off, takes the reminders away and asks nothing', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    display = 'prompt';

    await reminders.setEnabled(false);

    expect(settings[REMINDER_ENABLED_KEY]).toBe('false');
    expect(calls).toEqual([`settings.set ${REMINDER_ENABLED_KEY}=false`, 'cancel']);
  });

  it('a new time is stored as minutes after midnight and sets the reminders again; a time out of range is not', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';

    await reminders.setTime({ hour: 6, minute: 30 });
    expect(settings[REMINDER_MINUTE_KEY]).toBe('390');
    expect(scheduled[0].notifications[0].schedule?.at).toEqual(new Date(2026, 11, 10, 6, 30));
    expect(await reminders.time()).toEqual({ hour: 6, minute: 30 });

    calls.length = 0;
    await reminders.setTime({ hour: 24, minute: 0 });
    expect(calls).toEqual([]);
    expect(settings[REMINDER_MINUTE_KEY]).toBe('390');
  });

  it('sets the reminders one call after another, so a switch turned off midway wins', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    let channelMade!: () => void;
    vi.mocked(reminders.native.ensureChannel).mockImplementationOnce(() => {
      calls.push('channel');
      return new Promise<void>((resolve) => (channelMade = resolve));
    });

    const first = reminders.plan();
    await vi.waitFor(() => expect(calls).toContain('channel'));
    const second = reminders.setEnabled(false);
    await Promise.resolve();
    channelMade();
    await Promise.all([first, second]);

    expect(calls).toEqual(['cancel', 'channel', `settings.set ${REMINDER_ENABLED_KEY}=false`, 'schedule', 'cancel']);
  });

  it('a failure is logged, and the next call still sets them', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(reminders.native.ensureChannel).mockRejectedValueOnce(new Error('no channel'));

    await reminders.plan();
    expect(error).toHaveBeenCalledWith('The practice reminders could not be set.', expect.any(Error));
    expect(scheduled).toHaveLength(0);

    await reminders.plan();
    expect(scheduled).toHaveLength(1);
  });

  it('a schedule that fails is logged too', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(reminders.notifications.schedule).mockRejectedValueOnce(new Error('disabled'));

    await expect(reminders.plan()).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith('The practice reminders could not be set.', expect.any(Error));
  });

  it('waits for a language not read yet before writing in it', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    TestBed.inject(TranslocoService).setActiveLang('en');

    await reminders.plan();

    expect(scheduled[0].notifications[0].title).toBe('Five minutes a day');
  });

  it('keeps a reminder already shown: the next plan never takes its id, which Android would take away', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    await reminders.plan();
    const today = scheduled[0].notifications[0].id;

    // Back in the app after today's reminder showed.
    vi.setSystemTime(new Date(2026, 11, 9, 19, 5));
    await reminders.plan();

    const ids = scheduled[1].notifications.map(({ id }) => id);
    expect(ids).toHaveLength(30);
    expect(ids).not.toContain(today);
    expect(new Set(ids).size).toBe(30);
    expect(ids[0]).toBe(today + 1);
    // 1000–1030, clear of the app's other notifications: the recorder's 1 and the ison's 2 and 7.
    expect(ids.every((id) => id >= 1000 && id <= 1030)).toBe(true);
  });

  it('gives each local date its id, the day changing at local midnight', () => {
    const zone = process.env['TZ'];
    process.env['TZ'] = 'Europe/Athens';
    try {
      expect(reminderId(new Date(2027, 0, 7, 23, 59))).toBe(FIRST_REMINDER_ID + 24);
      expect(reminderId(new Date(2027, 0, 8, 0, 0))).toBe(FIRST_REMINDER_ID + 25);
    } finally {
      if (zone === undefined) delete process.env['TZ'];
      else process.env['TZ'] = zone;
    }
  });

  it('opens the practice from each of the 31 ids and no other, once the home is in place', async () => {
    await setUp();
    reminders.app = { addListener: vi.fn(() => Promise.resolve()) } as unknown as PracticeReminders['app'];
    reminders.connect();
    let homeShown!: () => void;
    navigateRoot.mockImplementationOnce(
      (url: string) =>
        new Promise<boolean>((resolve) => {
          navigation.push(`root ${url}`);
          homeShown = () => resolve(true);
        }),
    );

    tapped!({ actionId: 'tap', notification: { id: FIRST_REMINDER_ID + 30, title: '', body: '' } });
    await vi.waitFor(() => expect(navigation).toEqual(['root /']));
    await Promise.resolve();
    expect(navigateForward).not.toHaveBeenCalled();
    homeShown();
    await vi.waitFor(() => expect(navigateForward).toHaveBeenCalledWith('/daily-practice'));

    navigation.length = 0;
    tapped!({ actionId: 'tap', notification: { id: FIRST_REMINDER_ID + 31, title: '', body: '' } });
    tapped!({ actionId: 'tap', notification: { id: FIRST_REMINDER_ID - 1, title: '', body: '' } });
    await Promise.resolve();
    expect(navigation).toEqual([]);
  });

  it('opens «Πεντάλεπτο της ημέρας» from a reminder, and sets the reminders at start, on return and on a new language', async () => {
    await setUp();
    settings[REMINDER_ENABLED_KEY] = 'true';
    let resume: (() => void) | undefined;
    const addListener = vi.fn((_event: string, listener: () => void) => {
      resume = listener;
      return Promise.resolve({ remove: () => Promise.resolve() } as PluginListenerHandle);
    });
    reminders.app = { addListener } as unknown as PracticeReminders['app'];

    reminders.connect();
    reminders.connect();
    await reminders.plan();
    expect(reminders.notifications.addListener).toHaveBeenCalledOnce();
    expect(addListener).toHaveBeenCalledWith('resume', expect.any(Function));
    expect(scheduled).toHaveLength(2);

    // As the native TaskStackBuilder: the home first, then the practice on it, so «Πίσω» leads home.
    tapped!({ actionId: 'tap', notification: { id: FIRST_REMINDER_ID + 3, title: '', body: '' } });
    await vi.waitFor(() => expect(navigation).toHaveLength(2));
    expect(navigation).toEqual(['root / {"animated":false}', 'forward /daily-practice']);
    tapped!({ actionId: 'tap', notification: { id: 7, title: '', body: '' } });
    await Promise.resolve();
    expect(navigation).toHaveLength(2);

    resume!();
    await reminders.plan();
    expect(scheduled).toHaveLength(4);

    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('en'));
    transloco.setActiveLang('en');
    await reminders.plan();
    expect(scheduled.at(-2)!.notifications[0].title).toBe('Five minutes a day');
  });

  it('in a browser sets nothing and has nothing to refuse', async () => {
    await setUp();
    reminders.available = false;
    settings[REMINDER_ENABLED_KEY] = 'true';

    reminders.connect();
    await reminders.plan();
    await reminders.setEnabled(true);

    expect(calls).toEqual([`settings.set ${REMINDER_ENABLED_KEY}=true`]);
    expect(await reminders.canShow()).toBe(true);
    expect(await reminders.is24Hour()).toBeUndefined();
  });

  it('reads whether a reminder can show, and the phone’s clock format, failing safe', async () => {
    await setUp();
    expect(await reminders.canShow()).toBe(true);
    display = 'denied';
    expect(await reminders.canShow()).toBe(false);
    vi.mocked(reminders.notifications.checkPermissions).mockRejectedValueOnce(new Error('gone'));
    expect(await reminders.canShow()).toBe(false);

    expect(await reminders.is24Hour()).toBe(true);
    vi.mocked(reminders.native.timeFormat).mockRejectedValueOnce(new Error('gone'));
    expect(await reminders.is24Hour()).toBeUndefined();

    reminders.openNotificationSettings();
    expect(reminders.native.openNotificationSettings).toHaveBeenCalledOnce();
  });

  it('opens the native clock dialog on the reminder’s time and answers what was picked, or null (B-HIST-08)', async () => {
    expect(await reminders.pickTime({ hour: 19, minute: 0 })).toEqual({ hour: 6, minute: 30 });
    expect(reminders.native.pickTime).toHaveBeenCalledWith({ hour: 19, minute: 0 });

    vi.mocked(reminders.native.pickTime).mockResolvedValueOnce({ picked: false });
    expect(await reminders.pickTime({ hour: 19, minute: 0 })).toBeNull();

    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(reminders.native.pickTime).mockRejectedValueOnce(new Error('no activity'));
    expect(await reminders.pickTime({ hour: 19, minute: 0 })).toBeNull();
    expect(error).toHaveBeenCalledWith('The time picker could not open.', expect.any(Error));
  });
});
