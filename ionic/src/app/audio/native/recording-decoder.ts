import { registerPlugin } from '@capacitor/core';

/**
 * «Ανάλυση φθόγγων» (ClickUp 1amndjntq9a, PR 4b): a recording decoded natively to a mono 16-bit WAV at 22050 Hz in
 * the app's cache, as the native `RecordingDecoder.kt`: Android's `MediaCodec`
 * (`android/.../analysis/RecordingDecoderPlugin.kt`) and the iPhone's `AVAudioConverter`
 * (`ios/App/App/RecordingDecoderPlugin.swift`). TypeScript reads the WAV and analyses it.
 */
export interface DecodedRecording {
  /** A `file://` URL in the cache; [RecordingDecoderPlugin.discard] removes it. */
  path: string;
  sampleRate: number;
  samples: number;
}

export interface RecordingDecoderPlugin {
  /**
   * Rejects with `NOT_READABLE` when the recording cannot be read (no access, or gone), `DECODE_FAILED` when it does
   * not decode, and `CANCELLED` after [cancel] with its [id]. [rootUri] is the picked folder, which the iPhone opens.
   */
  decode(options: { id: string; rootUri: string; uri: string; name: string }): Promise<DecodedRecording>;
  /** Stops the decode [id], running or still waiting its turn; nothing when it has ended. */
  cancel(options: { id: string }): Promise<void>;
  /** Removes a WAV of the cache, and nothing outside it. */
  discard(options: { path: string }): Promise<void>;
}

export const RecordingDecoder = registerPlugin<RecordingDecoderPlugin>('RecordingDecoder');
