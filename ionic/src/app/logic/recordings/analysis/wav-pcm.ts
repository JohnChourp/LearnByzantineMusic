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
  if (bytes.byteLength < 12) throw new Error('not_a_riff_file');
  const header = headerLayout(new Uint8Array(bytes));
  if (header === null) throw new Error('no_data_chunk');
  const { sampleRate, channels, dataOffset } = header;
  const declared = Math.min(header.dataSize, bytes.byteLength - dataOffset);
  return { sampleRate, channels, dataOffset, dataBytes: declared - (declared % (channels * 2)) };
}

/** The most header bytes read before `data` (the decoders write 44): beyond it, the file is not one of theirs. */
const MAX_HEADER_BYTES = 1 << 20;

/** The pitch track of a WAV that arrives in pieces of any size, never held whole (review of PR 4b). */
export class WavPitchStream {
  private header: Uint8Array = new Uint8Array(0);
  private stream: PitchTrackStream | null = null;
  private channels = 1;
  private remaining = Infinity;
  private carry: Uint8Array = new Uint8Array(0);

  /** [totalFrames]: how many frames the decoder wrote, for progress when the header gives no size. */
  constructor(
    private readonly totalFrames: number | null = null,
    private readonly onProgress?: (fraction: number) => void,
  ) {}

  push(chunk: Uint8Array): void {
    if (this.stream === null) {
      this.header = concat(this.header, chunk);
      const layout = headerLayout(this.header);
      if (layout === null) {
        if (this.header.byteLength > MAX_HEADER_BYTES) throw new Error('no_data_chunk');
        return;
      }
      this.channels = layout.channels;
      this.remaining = layout.dataSize;
      const frames = Number.isFinite(layout.dataSize) ? layout.dataSize / (layout.channels * 2) : this.totalFrames;
      this.stream = new PitchTrackStream(
        layout.sampleRate,
        frames === null ? null : Math.floor(frames),
        this.onProgress,
      );
      chunk = this.header.subarray(layout.dataOffset);
      this.header = new Uint8Array(0);
    }
    this.samples(chunk);
  }

  finish(): PitchTrack {
    if (this.stream === null) throw new Error(this.header.byteLength < 12 ? 'not_a_riff_file' : 'no_data_chunk');
    return this.stream.finish();
  }

  private samples(chunk: Uint8Array): void {
    const take = Math.min(chunk.byteLength, this.remaining);
    if (take <= 0) return;
    this.remaining -= take;
    const bytes = concat(this.carry, chunk.subarray(0, take));
    const frameBytes = this.channels * 2;
    const frames = Math.floor(bytes.byteLength / frameBytes);
    this.carry = bytes.slice(frames * frameBytes);
    if (frames === 0) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, frames * frameBytes);
    const out = new Float32Array(frames);
    for (let frame = 0; frame < frames; frame += 1) {
      let sum = 0;
      for (let channel = 0; channel < this.channels; channel += 1) {
        sum += view.getInt16((frame * this.channels + channel) * 2, true);
      }
      out[frame] = sum / (this.channels * 32_768);
    }
    this.stream?.push(out);
  }
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  if (a.byteLength === 0) return b;
  const joined = new Uint8Array(a.byteLength + b.byteLength);
  joined.set(a);
  joined.set(b, a.byteLength);
  return joined;
}

/**
 * The header of a WAV whose start is [bytes], as [wavLayout] reads it, or null while `data` has not arrived yet.
 * `dataSize` is Infinity for a streaming writer's size (0 or 0xFFFFFFFF).
 */
function headerLayout(
  bytes: Uint8Array,
): { sampleRate: number; channels: number; dataOffset: number; dataSize: number } | null {
  if (bytes.byteLength < 12) return null;
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const view = new DataView(buffer);
  const tag = (at: number): string => String.fromCharCode(...new Uint8Array(buffer, at, 4));
  if (tag(0) !== 'RIFF') throw new Error('not_a_riff_file');
  if (tag(8) !== 'WAVE') throw new Error('not_a_wave_file');
  let format = 0;
  let channels = 0;
  let sampleRate = 0;
  let bits = 0;
  let at = 12;
  while (at + 8 <= buffer.byteLength) {
    const name = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (name === 'fmt ') {
      if (body + 16 > buffer.byteLength) return null;
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true);
      sampleRate = view.getUint32(body + 4, true);
      bits = view.getUint16(body + 14, true);
    } else if (name === 'data') {
      // 1 = PCM; 0xFFFE = WAVE_FORMAT_EXTENSIBLE, which other writers use for PCM too.
      if ((format !== 1 && format !== 0xfffe) || bits !== 16 || channels < 1 || channels > 8 || sampleRate <= 0) {
        throw new Error(`unsupported_wav_format:${format}/${bits}/${channels}/${sampleRate}`);
      }
      const dataSize = size === 0 || size === 0xffffffff ? Infinity : size;
      return { sampleRate, channels, dataOffset: body, dataSize };
    }
    at = body + size + (size & 1);
  }
  return null;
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
