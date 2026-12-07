import { registerPlugin } from '@capacitor/core';

/**
 * Whether this device can vibrate (ClickUp 1amndjntq9b), as the native `DeviceBeatVibrator.available`: the metronome
 * hides its vibration switches without a vibrator. Android asks the `Vibrator`; on iOS only an iPhone has one.
 */
export interface DeviceVibratorPlugin {
  hasVibrator(): Promise<{ value: boolean }>;
  /**
   * Android only: one beat as the native `DeviceBeatVibrator` plays it (`BeatVibration.choose`): the platform's
   * heavy click on the θέση and its tick on the άρση, or a 60 / 25 ms buzz where the strength is set or timed.
   */
  pulse(options: { strong: boolean }): Promise<void>;
}

export const DeviceVibrator = registerPlugin<DeviceVibratorPlugin>('DeviceVibrator');
