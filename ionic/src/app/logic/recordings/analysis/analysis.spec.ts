import type { PhthongName } from '../../music/phthong';

import { INITIAL_ANALYSIS_STATE, type AnalysisState, withExpected, withNotes } from './analysis-state';
import { SungNote } from './phthong-segmenter';
import { ANALYSIS_SAMPLE_RATE, analyzeSamples } from './pitch-track';
import { MelodyComparison } from './sequence-aligner';
import { WAV_CHUNK_FRAMES, WavPitchStream, analyzeWav, monoSamples, wavLayout } from './wav-pcm';

function sung(...phthongs: PhthongName[]): SungNote[] {
  return phthongs.map((phthong, i) => new SungNote(phthong, 0, i * 500, i * 500 + 400, 0, 0));
}

function expectComparedAsItIs(state: AnalysisState): void {
  expect(state.comparison).toEqual(MelodyComparison.of(state.expected, state.notes));
}

/** The native `RecordingAnalysisUiStateTest`: the melody and its comparison change in one update. */
describe('the analysis state', () => {
  it('compares a melody edit with the notes there are', () => {
    const ready = withNotes(INITIAL_ANALYSIS_STATE, 220, sung('PA', 'VOU', 'GA'));
    const typed = withExpected(ready, ['PA', 'VOU', 'GA']);
    expectComparedAsItIs(typed);
    expect(typed.comparison?.alignment.matches).toBe(3);

    const shorter = withExpected(typed, ['PA']);
    expectComparedAsItIs(shorter);
    expect(shorter.comparison?.expected).toEqual(['PA']);

    expect(withExpected(shorter, []).comparison).toBeNull();
  });

  it('compares notes that arrive later with the melody of that moment', () => {
    const decoding = withExpected(INITIAL_ANALYSIS_STATE, ['PA', 'KE']);
    expect(decoding.comparison).toBeNull();

    const ready = withNotes(decoding, 220, sung('PA', 'KE'));
    expectComparedAsItIs(ready);
    expect(ready.status).toBe('READY');

    const replaced = withExpected(ready, ['GA', 'VOU', 'PA']);
    const recomputed = withNotes(replaced, 230, sung('GA', 'VOU'));
    expectComparedAsItIs(recomputed);
    expect(recomputed.comparison?.expected).toEqual(['GA', 'VOU', 'PA']);
  });

  it('has no pitch and no comparison without notes', () => {
    const state = withNotes(withExpected(INITIAL_ANALYSIS_STATE, ['PA']), null, []);
    expect(state.status).toBe('NO_PITCH');
    expect(state.comparison).toBeNull();
  });
});

/** A 16-bit PCM WAV of [frames] (one array per channel), with optional extra chunks before `data`. */
function wav(
  sampleRate: number,
  channels: number[][],
  options: { extra?: boolean; dataSize?: number } = {},
): ArrayBuffer {
  const frames = channels[0].length;
  const dataBytes = frames * channels.length * 2;
  const extra = options.extra ? 8 + 3 + 1 : 0;
  const buffer = new ArrayBuffer(44 + extra + dataBytes);
  const view = new DataView(buffer);
  const tag = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * 2, true);
  view.setUint16(32, channels.length * 2, true);
  view.setUint16(34, 16, true);
  let at = 36;
  if (options.extra) {
    // An odd-sized chunk: the next one starts after a pad byte.
    tag(at, 'LIST');
    view.setUint32(at + 4, 3, true);
    at += 8 + 3 + 1;
  }
  tag(at, 'data');
  view.setUint32(at + 4, options.dataSize ?? dataBytes, true);
  at += 8;
  for (let frame = 0; frame < frames; frame += 1) {
    channels.forEach((channel) => {
      view.setInt16(at, channel[frame], true);
      at += 2;
    });
  }
  return buffer;
}

/** The WAV the native decoders write, read as the native `WavPcmReader` reads it. */
describe('the decoded WAV', () => {
  it('reads a mono WAV past a chunk it does not know', () => {
    const bytes = wav(22_050, [[0, 16_384, -32_768, 32_767]], { extra: true });
    const layout = wavLayout(bytes);
    expect(layout).toEqual({ sampleRate: 22_050, channels: 1, dataOffset: 56, dataBytes: 8 });
    expect([...monoSamples(bytes, layout, 0, 4)]).toEqual([0, 0.5, -1, 32_767 / 32_768]);
  });

  it('mixes channels to their mean, and reads a streaming size to the end', () => {
    const bytes = wav(44_100, [[16_384], [0]], { dataSize: 0xffffffff });
    const layout = wavLayout(bytes);
    expect(layout.dataBytes).toBe(4);
    expect([...monoSamples(bytes, layout, 0, 1)]).toEqual([0.25]);
  });

  it('refuses what the decoders never write', () => {
    expect(() => wavLayout(new ArrayBuffer(12))).toThrow('not_a_riff_file');
    const eightBit = wav(22_050, [[0]]);
    new DataView(eightBit).setUint16(34, 8, true);
    expect(() => wavLayout(eightBit)).toThrow(/unsupported_wav_format/);
  });

  it('tracks the pitch in chunks exactly as the samples in memory', () => {
    const frames = WAV_CHUNK_FRAMES * 2 + 1_000;
    const tone = Array.from({ length: frames }, (_, i) =>
      Math.round(12_000 * Math.sin((2 * Math.PI * 220 * i) / ANALYSIS_SAMPLE_RATE)),
    );
    const bytes = wav(ANALYSIS_SAMPLE_RATE, [tone]);
    const progress: number[] = [];

    const track = analyzeWav(bytes, (fraction) => progress.push(fraction));

    const inMemory = analyzeSamples(
      Float32Array.from(tone, (v) => v / 32_768),
      ANALYSIS_SAMPLE_RATE,
    );
    expect(track.frames).toEqual(inMemory.frames);
    expect(track.frames.some((frame) => Math.abs(frame.frequencyHz - 220) < 2)).toBe(true);
    expect(progress.at(-1)).toBeGreaterThan(0.9);
  });

  it('tracks a WAV that arrives in pieces of any size exactly as one held whole', () => {
    const frames = WAV_CHUNK_FRAMES + 3_001;
    const left = Array.from({ length: frames }, (_, i) =>
      Math.round(10_000 * Math.sin((2 * Math.PI * 196 * i) / ANALYSIS_SAMPLE_RATE)),
    );
    const right = left.map((value) => Math.round(value / 2));
    const bytes = new Uint8Array(wav(ANALYSIS_SAMPLE_RATE, [left, right], { extra: true }));
    const whole = analyzeWav(bytes.buffer);

    // Odd sizes: the header, a pad byte and frames are split across pieces.
    const progress: number[] = [];
    const stream = new WavPitchStream(null, (fraction) => progress.push(fraction));
    for (let at = 0, size = 7; at < bytes.byteLength; at += size, size = (size * 3) % 997 || 5) {
      stream.push(bytes.subarray(at, at + size));
    }

    expect(stream.finish().frames).toEqual(whole.frames);
    expect(progress.at(-1)).toBeGreaterThan(0.9);
  });

  it('reads a streaming size to the end with the frames the decoder wrote, and refuses a WAV it never gets', () => {
    const tone = Array.from({ length: 3_000 }, (_, i) => Math.round(8_000 * Math.sin(i / 9)));
    const bytes = new Uint8Array(wav(ANALYSIS_SAMPLE_RATE, [tone], { dataSize: 0xffffffff }));
    const stream = new WavPitchStream(tone.length);
    stream.push(bytes);
    expect(stream.finish().durationMs).toBe(analyzeWav(bytes.buffer).durationMs);

    const empty = new WavPitchStream();
    empty.push(new Uint8Array(4));
    expect(() => empty.finish()).toThrow('not_a_riff_file');
    expect(() => new WavPitchStream().push(new Uint8Array(16))).toThrow('not_a_riff_file');
  });
});
