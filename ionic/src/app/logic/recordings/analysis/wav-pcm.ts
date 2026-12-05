import { PitchTrackStream, type PitchTrack } from './pitch-track';

/** Where a 16-bit PCM WAV keeps its samples, as the native `WavPcmReader.kt` reads its header. */
export interface WavLayout {
  readonly sampleRate: number;
  readonly channels: number;
  /** Byte offset of the first sample. */
  readonly dataOffset: number;
  /** Bytes of samples there are, whole frames only. */
  readonly dataBytes: number;
}

/**
 * The layout of the WAV in [bytes], ported from the native `WavPcmReader.kt` (ClickUp 1amndjntq9a, PR 4b). It walks
 * the chunks (`fmt ` then `data`, skipping any other, word-aligned), and accepts 16-bit PCM only (format 1, or
 * WAVE_FORMAT_EXTENSIBLE), 1 to 8 channels. A streaming writer's size of 0 or 0xFFFFFFFF reads to the end.
 * Throws on anything else: the decoder always writes such a WAV, so another is a failed decode.
 */
export function wavLayout(bytes: ArrayBuffer): WavLayout {
  const view = new DataView(bytes);
  const tag = (at: number): string =>
    at + 4 <= bytes.byteLength ? String.fromCharCode(...new Uint8Array(bytes, at, 4)) : '';
  if (tag(0) !== 'RIFF') throw new Error('not_a_riff_file');
  if (tag(8) !== 'WAVE') throw new Error('not_a_wave_file');
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let at = 12;
  while (at + 8 <= bytes.byteLength) {
    const name = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (name === 'fmt ') {
      if (body + 16 > bytes.byteLength) break;
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
    } else if (name === 'data') {
      // 1 = PCM; 0xFFFE = WAVE_FORMAT_EXTENSIBLE, which other writers use for PCM too.
      if ((format !== 1 && format !== 0xfffe) || bits !== 16 || channels < 1 || channels > 8 || sampleRate <= 0) {
        throw new Error(`unsupported_wav_format:${format}/${bits}/${channels}/${sampleRate}`);
      }
      const available = bytes.byteLength - body;
      const declared = size === 0 || size === 0xffffffff ? available : Math.min(size, available);
      const frameBytes = channels * 2;
      return { sampleRate, channels, dataOffset: body, dataBytes: declared - (declared % frameBytes) };
    }
    at = body + size + (size & 1);
  }
  throw new Error('no_data_chunk');
}

/** The samples from [first] for [count] frames, mixed to mono as the native reader does (the channels' mean). */
export function monoSamples(bytes: ArrayBuffer, layout: WavLayout, first: number, count: number): Float32Array {
  const view = new DataView(bytes);
  const frameBytes = layout.channels * 2;
  const out = new Float32Array(count);
  for (let frame = 0; frame < count; frame += 1) {
    const at = layout.dataOffset + (first + frame) * frameBytes;
    let sum = 0;
    for (let channel = 0; channel < layout.channels; channel += 1) sum += view.getInt16(at + channel * 2, true);
    out[frame] = sum / (layout.channels * 32_768);
  }
  return out;
}

/** Frames handed to the pitch analysis at a time: a few windows, as the native read buffer. */
export const WAV_CHUNK_FRAMES = 4_096;

/**
 * The pitch track of the WAV in [bytes], fed to [PitchTrackStream] in chunks as the native analysis streams it, so
 * a long recording never needs a second copy of its samples. [onProgress] gets 0..1, once per percent.
 */
export function analyzeWav(bytes: ArrayBuffer, onProgress?: (fraction: number) => void): PitchTrack {
  const layout = wavLayout(bytes);
  const total = layout.dataBytes / (layout.channels * 2);
  const stream = new PitchTrackStream(layout.sampleRate, total, onProgress);
  for (let first = 0; first < total; first += WAV_CHUNK_FRAMES) {
    stream.push(monoSamples(bytes, layout, first, Math.min(WAV_CHUNK_FRAMES, total - first)));
  }
  return stream.finish();
}
