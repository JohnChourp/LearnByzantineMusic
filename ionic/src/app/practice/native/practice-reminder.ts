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
  /** Android only: the native clock dialog, in the app's language; `picked` false when closed without a time. */
  pickTime(options: { hour: number; minute: number }): Promise<{ picked: boolean; hour?: number; minute?: number }>;
}

export const PracticeReminderNative = registerPlugin<PracticeReminderPlugin>('PracticeReminder');
