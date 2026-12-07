import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

/**
 * Whether media plays from the phone's own speaker (ClickUp 1amndjntq9b), the native `SpeakerIsonHint`: «Πού είμαι»
 * hears a speaker's ison as a voice. `AudioManager` outputs on Android, the `AVAudioSession` route on iOS.
 */
export interface AudioRoutePlugin {
  onPhoneSpeaker(): Promise<{ value: boolean }>;
  addListener(event: 'change', listener: (event: { onPhoneSpeaker: boolean }) => void): Promise<PluginListenerHandle>;
}

export const AudioRoute = registerPlugin<AudioRoutePlugin>('AudioRoute');
