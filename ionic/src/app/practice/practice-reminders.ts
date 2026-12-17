import { Injectable, NgZone, inject } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationsPlugin } from '@capacitor/local-notifications';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, skip } from 'rxjs';

import { NOTIFICATIONS_ASKED_KEY } from '../audio/background-ison';
import {
  MINUTES_PER_DAY,
  REMINDER_DAYS,
  type ReminderTime,
  reminderPlan,
  reminderTimeOf,
} from '../logic/practice/practice-reminder-policy';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';
import { closeOverlays } from '../theme/open-overlays';

import { type PracticeReminderPlugin, PracticeReminderNative } from './native/practice-reminder';
import { PracticeLogStore } from './practice-log-store';

/** The native `AppPrefs.PracticeReminderEnabled` and `PracticeReminderMinuteOfDay`, which the move keeps. */
export const REMINDER_ENABLED_KEY = 'practice_reminder_enabled';
export const REMINDER_MINUTE_KEY = 'practice_reminder_minute_of_day';

/**
 * The reminders' ids, 1000–1030: one per date, in a ring one longer than the days set ahead ([reminderId]). Never reuse
 * them.
 */
export const FIRST_REMINDER_ID = 1000;
const REMINDER_IDS = Array.from({ length: REMINDER_DAYS + 1 }, (_, i) => FIRST_REMINDER_ID + i);

/** The native channel, and its icon (`ic_notification_practice`). */
export const REMINDER_CHANNEL = 'practice_reminder';
const REMINDER_ICON = 'ic_notification_practice';

export const DAILY_PRACTICE_ROUTE = '/daily-practice';
const HOME_ROUTE = '/';

type Notifications = Pick<
  LocalNotificationsPlugin,
  'schedule' | 'cancel' | 'checkPermissions' | 'requestPermissions' | 'addListener'
>;

/**
 * The daily practice reminder (ClickUp 1amndjntq9c, PR 9), the native `PracticeReminders` and its worker: opt-in, at
 * the chosen time, and only on a day with no completed session.
 *
 * The native app decides at the reminder's time. Here [plan] sets the next [REMINDER_DAYS] reminders ahead, and sets
 * them again whenever what they say can change: at the app's start and every return to it, after a completed
 * session, on a new language, and when the switch or the time changes. Each comes near its time, as the native one:
 * the app has no exact alarms. A reminder that cannot show (notifications refused) is not set at all; the next
 * return to the app sets it, once they are allowed. A tap opens «Πεντάλεπτο της ημέρας».
 */
@Injectable({ providedIn: 'root' })
export class PracticeReminders {
  private readonly zone = inject(NgZone);
  private readonly nav = inject(NavController);
  private readonly transloco = inject(TranslocoService);
  private readonly practiceLog = inject(PracticeLogStore);
  private settings: KeyValueStore = inject(AppPrefStores).settings;
  private device: KeyValueStore = inject(AppPrefStores).device;
  /** The plugins; replaced in tests. */
  notifications: Notifications = LocalNotifications;
  native: PracticeReminderPlugin = PracticeReminderNative;
  app: Pick<typeof App, 'addListener'> = App;
  available = Capacitor.isNativePlatform();
  platform = Capacitor.getPlatform();
  private planning: Promise<void> = Promise.resolve();
  private connected = false;

  /** For tests: [settings] and [device] instead of the device's preferences. */
  useStores(settings: KeyValueStore, device: KeyValueStore): void {
    this.settings = settings;
    this.device = device;
  }

  /** Opens the practice from a reminder, and keeps the reminders set; once for the app's life. */
  connect(): void {
    if (!this.available || this.connected) return;
    this.connected = true;
    void this.notifications
      .addListener('localNotificationActionPerformed', ({ notification }) => {
        if (!REMINDER_IDS.includes(notification.id)) return;
        this.zone.run(() => void this.openPractice());
      })
      .catch(() => undefined);
    void this.app.addListener('resume', () => void this.plan()).catch(() => undefined);
    this.transloco.langChanges$.pipe(skip(1)).subscribe(() => void this.plan());
    void this.plan();
  }

  async enabled(): Promise<boolean> {
    return (await this.settings.get({ key: REMINDER_ENABLED_KEY })).value === 'true';
  }

  async time(): Promise<ReminderTime> {
    const { value } = await this.settings.get({ key: REMINDER_MINUTE_KEY });
    return reminderTimeOf(value === null ? null : Number(value));
  }

  /** As the native switch: on, it asks for notifications first (see [askOnce]). */
  async setEnabled(on: boolean): Promise<void> {
    await this.settings.set({ key: REMINDER_ENABLED_KEY, value: String(on) });
    if (on) await this.askOnce().catch(() => undefined);
    await this.plan();
  }

  async setTime(time: ReminderTime): Promise<void> {
    const minute = time.hour * 60 + time.minute;
    if (!Number.isInteger(minute) || minute < 0 || minute >= MINUTES_PER_DAY) return;
    await this.settings.set({ key: REMINDER_MINUTE_KEY, value: String(minute) });
    await this.plan();
  }

  /** Whether a reminder would show now: notifications allowed. In a browser there is nothing to refuse. */
  async canShow(): Promise<boolean> {
    if (!this.available) return true;
    try {
      return (await this.notifications.checkPermissions()).display === 'granted';
    } catch {
      return false;
    }
  }

  /** Android's own clock dialog on [current], as the native one; null when it closes without a time or cannot open. */
  async pickTime(current: ReminderTime): Promise<ReminderTime | null> {
    try {
      const answer = await this.native.pickTime({ hour: current.hour, minute: current.minute });
      return answer.picked && answer.hour !== undefined && answer.minute !== undefined
        ? { hour: answer.hour, minute: answer.minute }
        : null;
    } catch (error) {
      console.error('The time picker could not open.', error);
      return null;
    }
  }

  openNotificationSettings(): void {
    void this.native.openNotificationSettings().catch(() => undefined);
  }

  /** Whether the phone shows times in 24 hours; undefined in a browser, where the language decides. */
  async is24Hour(): Promise<boolean | undefined> {
    if (!this.available) return undefined;
    try {
      return (await this.native.timeFormat()).is24Hour;
    } catch {
      return undefined;
    }
  }

  /** Sets the reminders again: one call after another, so the last state always wins. */
  plan(): Promise<void> {
    this.planning = this.planning
      .then(() => this.replan())
      .catch((error: unknown) => console.error('The practice reminders could not be set.', error));
    return this.planning;
  }

  private async replan(): Promise<void> {
    if (!this.available) return;
    // Only the ones still to come: the newest reminder shown stays until it is opened or swiped away ([reminderId]).
    await this.notifications.cancel({ notifications: REMINDER_IDS.map((id) => ({ id })) });
    if (!(await this.enabled()) || !(await this.canShow())) return;
    const lang = this.transloco.getActiveLang();
    await firstValueFrom(this.transloco.load(lang));
    const t = (key: string, args: unknown[] = []): string => this.transloco.translate(key, { args }, lang);
    await this.native.ensureChannel({
      name: t('practice_reminder_channel_name'),
      description: t('practice_reminder_channel_description'),
    });
    const plan = reminderPlan(await this.practiceLog.log(), new Date(), await this.time());
    if (plan.length === 0) return;
    await this.notifications.schedule({
      notifications: plan.map((reminder) => ({
        id: reminderId(reminder.at),
        title: t('practice_daily_title'),
        body:
          reminder.streak > 0
            ? t('practice_reminder_notification_text_streak', [reminder.streak])
            : t('practice_reminder_notification_text'),
        channelId: REMINDER_CHANNEL,
        smallIcon: REMINDER_ICON,
        autoCancel: true,
        isExactNotification: false,
        schedule: { at: reminder.at, allowWhileIdle: true },
      })),
    });
  }

  /**
   * As the native `TaskStackBuilder` of the home and the practice: whatever was open goes, and «Πίσω» from the
   * practice leads to the home, even when the tap started the app.
   */
  private async openPractice(): Promise<void> {
    closeOverlays(document);
    await this.nav.navigateRoot(HOME_ROUTE, { animated: false });
    await this.nav.navigateForward(DAILY_PRACTICE_ROUTE);
  }

  /**
   * As the native: asked when the reminder is switched on, and on Android at most once per install, with the flag
   * the background ison shares. iOS shows its prompt only once by itself, and the ison never asks there.
   */
  private async askOnce(): Promise<void> {
    if (!this.available) return;
    const { display } = await this.notifications.checkPermissions();
    if (display !== 'prompt' && display !== 'prompt-with-rationale') return;
    if (this.platform === 'android') {
      if ((await this.device.get({ key: NOTIFICATIONS_ASKED_KEY })).value === 'true') return;
      // Marked before the prompt, so it is never asked twice.
      await this.device.set({ key: NOTIFICATIONS_ASKED_KEY, value: 'true' });
    }
    await this.notifications.requestPermissions();
  }
}

/**
 * The id of the reminder on [at]'s local date. Setting an id again takes its shown notification away on Android, so
 * the newest reminder shown keeps its id out of the next plan: that plan covers at most [REMINDER_DAYS] later dates,
 * and the ring has one id more. An older one still shown gives its id back, as the native shows only the newest.
 */
export function reminderId(at: Date): number {
  const day = Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / 86_400_000;
  return FIRST_REMINDER_ID + (day % REMINDER_IDS.length);
}
