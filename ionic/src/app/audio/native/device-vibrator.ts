import { registerPlugin } from '@capacitor/core';

/**
 * Whether this device can vibrate (ClickUp 1amndjntq9b), as the native `DeviceBeatVibrator.available`: the metronome
 * hides its vibration switches without a vibrator. Android asks the `Vibrator`; on iOS only an iPhone has one.
 */
export interface DeviceVibratorPlugin {
  hasVibrator(): Promise<{ value: boolean }>;
}

export const DeviceVibrator = registerPlugin<DeviceVibratorPlugin>('DeviceVibrator');
