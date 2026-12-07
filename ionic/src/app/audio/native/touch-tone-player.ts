import { registerPlugin } from '@capacitor/core';

import type { ToneTimbreName } from '../tone-voice';

/**
 * The 8 Ήχοι touch tones (ClickUp 1amndjntq9b, decision of gate 02: in the WebView a touch took ≈ 370 ms to sound): a
 * low-latency stream, `AudioTrack` on Android and `AVAudioEngine` on iOS, that stays open while the page uses it. A
 * start swaps the voice with a fresh attack and the one before fades out under it; [close] ends the stream.
 */
export interface TouchTonePlayerPlugin {
  start(options: { frequency: number; timbre: ToneTimbreName }): Promise<void>;
  stop(): Promise<void>;
  close(): Promise<void>;
}

export const TouchTonePlayer = registerPlugin<TouchTonePlayerPlugin>('TouchTonePlayer');
