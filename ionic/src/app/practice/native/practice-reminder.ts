import { registerPlugin } from '@capacitor/core';

/**
 * The app's own side of the daily practice reminder (ClickUp 1amndjntq9c, PR 9), beside `@capacitor/local-notifications`:
 * `PracticeReminderPlugin.kt` and `PracticeReminderPlugin.swift`. Only on a phone.
 */
export interface PracticeReminderPlugin {
  /** The native channel, silent, named in the app's language; nothing on iOS. */
  ensureChannel(options: { name: string; description: string }): Promise<void>;
  openNotificationSettings(): Promise<void>;
  timeFormat(): Promise<{ is24Hour: boolean }>;
}

export const PracticeReminderNative = registerPlugin<PracticeReminderPlugin>('PracticeReminder');
