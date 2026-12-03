import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

import type { ToneTimbreName } from '../tone-voice';

/**
 * The native ison (gate point 5 of ClickUp 1amndjntq96): a foreground service with `AudioTrack` on
 * Android and `AVAudioEngine` with background audio on iOS, so the drone keeps playing with the screen
 * off, which a WebView cannot promise. Both platforms render the same `ToneVoice` samples as the web.
 *
 * It also reports audio interruptions (calls, unplugged or disconnected headphones, focus loss), the
 * native signals gate point 6 compares with what the WebView itself sees.
 */
export interface IsonPlayerPlugin {
  start(options: { frequency: number; timbre: ToneTimbreName; volume: number }): Promise<void>;
  retune(options: { frequency: number }): Promise<void>;
  stop(): Promise<void>;
  /** iOS: AVAudioSession category playback, so the silent switch does not mute the app's audio. */
  usePlaybackSession(): Promise<{ category: string }>;
  addListener(
    event: 'interruption',
    listener: (event: { kind: string; detail: string; at: number }) => void,
  ): Promise<PluginListenerHandle>;
}

export const IsonPlayer = registerPlugin<IsonPlayerPlugin>('IsonPlayer');
