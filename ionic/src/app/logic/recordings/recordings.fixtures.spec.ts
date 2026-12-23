import analysisFixture from '../fixtures/recordings-analysis.json';
import filesFixture from '../fixtures/recordings-files.json';
import formatsFixture from '../fixtures/recordings-formats.json';
import playerFixture from '../fixtures/recordings-player.json';
import { DIATONIC, ENHARMONIC, ENHARMONIC_VARYS, HARD_CHROMATIC, SOFT_CHROMATIC } from '../modes/scales';
import { MODES, modeOf } from '../music/mode';
import type { PhthongName } from '../music/phthong';
import { fixtureMismatches } from '../testing/fixture-match';

import { hymnContextKey, recordingContextKey, resolveAnalysisMode } from './analysis/analysis-settings';
import { defaultStartPhthong, positionsForDefinition, positionsForMode } from './analysis/mode-scale-positions';
import {
  MAX_GAP_FRAMES,
  MIN_NOTE_FRAMES,
  SungNote,
  calibrate,
  nearestDegree,
  phthongAt,
  segment,
} from './analysis/phthong-segmenter';
import { PITCH_HOP, PITCH_WINDOW, type PitchTrack, analyzeSamples } from './analysis/pitch-track';
import { MelodyComparison, align, scaleSteps, type AlignmentStep } from './analysis/sequence-aligner';
import { decodePhthong, decodePhthongList } from './analysis/stored-phthongs';
import { LOOP_MIN_LENGTH_MS, LoopRegion } from './loop-region';
import { MAX_SPEED, MIN_SPEED, PlaybackTuning } from './playback-tuning';
import {
  type RecordingMeta,
  decodeSidecar,
  encodeSidecar,
  matchesPrefix,
  namedAt,
  pickFolder,
  sidecarNameOf,
} from './recording-files';
import {
  RECORDING_FORMATS,
  formatForRecording,
  mimeTypeOfFileName,
  recordableFormats,
  supportsFileName,
} from './recording-format';
import {
  formatRecordingBaseName,
  parseFileName,
  recordingNameTime,
  sanitizeName,
  utcMillis,
  utcPartsOf,
} from './recording-names';

/** The recordings' pure logic against the native code (`RecordingsFixtures.kt`, ClickUp 1amndjntq9a). */
function expectMatch(actual: unknown, expected: unknown, absolute = 0): void {
  expect(fixtureMismatches(actual, expected, { absolute })).toEqual([]);
}

describe('recording formats against the Kotlin fixtures', () => {
  const data = formatsFixture.data;

  it('recognises the same formats and records only FLAC, WAV, AAC and M4A', () => {
    expect(RECORDING_FORMATS.map((f) => [f.name, f.extension, f.mimeType, f.recordable])).toEqual(data.entries);
    expect(recordableFormats().map((f) => f.name)).toEqual(data.recordable);
  });

  it('records a stored choice as the native app does where it has no opus', () => {
    expect(data.forRecording.map(([stored]) => [stored, formatForRecording(stored).name])).toEqual(data.forRecording);
  });

  it('knows a file by its extension', () => {
    expect(
      data.files.map(([name]) => [name, supportsFileName(name as string), mimeTypeOfFileName(name as string)]),
    ).toEqual(data.files);
  });
});

describe('recording names and sidecars against the Kotlin fixtures', () => {
  const data = filesFixture.data;
  const plain = (meta: RecordingMeta): unknown => ({
    ...meta.target,
    folderSegments: [...meta.target.folderSegments],
    baseName: meta.baseName,
  });
  const fromPlain = (meta: unknown): RecordingMeta => {
    const m = meta as {
      folderSegments: string[];
      folderMatchPrefix: string | null;
      label: string | null;
      baseName: string | null;
    };
    return {
      target: { folderSegments: m.folderSegments, folderMatchPrefix: m.folderMatchPrefix, label: m.label },
      baseName: m.baseName,
    };
  };

  it('reads the time a name carries as java.time does', () => {
    expect(
      data.timestamps.map(([name]) => {
        const parts = recordingNameTime(name as string);
        return [name, parts === null ? null : utcMillis(parts)];
      }),
    ).toEqual(data.timestamps);
  });

  it('names a recording by its time', () => {
    expect(data.baseNames.map(([millis]) => [millis, formatRecordingBaseName(utcPartsOf(millis as number))])).toEqual(
      data.baseNames,
    );
  });

  it('splits, cleans and pairs names the same way', () => {
    expect(
      data.parse.map(([name]) => [
        name,
        parseFileName(name as string).baseName,
        parseFileName(name as string).extension,
      ]),
    ).toEqual(data.parse);
    expect(data.sanitize.map(([raw]) => [raw, sanitizeName(raw)])).toEqual(data.sanitize);
    expect(data.sidecarNames.map(([wav]) => [wav, sidecarNameOf(wav)])).toEqual(data.sidecarNames);
  });

  it('finds a hymn folder by its name or prefix', () => {
    expect(
      data.matchesPrefix.map(([folder, prefix]) => [
        folder,
        prefix,
        matchesPrefix(folder as string | null, prefix as string),
      ]),
    ).toEqual(data.matchesPrefix);
    const folders = data.pickFolder.folders;
    expect(
      data.pickFolder.cases.map(([segment, prefix]) => [
        segment,
        prefix,
        pickFolder(folders, segment as string, prefix, (f) => f),
      ]),
    ).toEqual(data.pickFolder.cases);
  });

  it('writes a sidecar the native app reads, and reads what it wrote', () => {
    for (const [meta, text] of data.written) {
      // org.json on the JVM orders keys by hash, on Android by insertion: the content is what must agree.
      expect(JSON.parse(encodeSidecar(fromPlain(meta)))).toEqual(JSON.parse(text as string));
      expect(plain(decodeSidecar(text as string)!)).toEqual(meta);
    }
    expect(
      data.read.map(([text]) => [text, decodeSidecar(text as string) && plain(decodeSidecar(text as string)!)]),
    ).toEqual(data.read);
  });

  it('keeps a name once given', () => {
    expect(plain(namedAt(fromPlain(data.namedAt[1][0]), 1_705_311_000_000))).toEqual(data.namedAt[1][0]);
    expect(namedAt(fromPlain(data.namedAt[0][0]), 0).baseName).toMatch(/^recording_\d{8}_\d{6}$/);
  });
});

describe('the player against the Kotlin fixtures', () => {
  const data = playerFixture.data;

  it('makes the same loops and wraps the same way', () => {
    expect(LOOP_MIN_LENGTH_MS).toBe(data.minLengthMs);
    expect(
      data.loops.map(([a, b, duration]) => {
        const loop = LoopRegion.of(a as number, b as number, duration as number);
        return [a, b, duration, loop && [loop.startMs, loop.endMs]];
      }),
    ).toEqual(data.loops);
    expect(data.wrap.map(([position]) => [position, new LoopRegion(1000, 2000).wrap(position as number)])).toEqual(
      data.wrap,
    );
  });

  it('clamps speed and shift and gives the same pitch factor', () => {
    expect([MIN_SPEED, MAX_SPEED]).toEqual(data.speedBounds);
    expect(data.speeds.map(([speed]) => [speed, new PlaybackTuning().withSpeed(speed).speed])).toEqual(data.speeds);
    expectMatch(
      data.shifts.map(([moria]) => {
        const tuning = new PlaybackTuning().withShift(moria as number);
        return [moria, tuning.shiftMoria, tuning.pitchRatio, tuning.isDefault];
      }),
      data.shifts,
    );
  });
});

describe('the analysis against the Kotlin fixtures', () => {
  const data = analysisFixture.data;
  const definitions = { DIATONIC, SOFT_CHROMATIC, HARD_CHROMATIC, ENHARMONIC, ENHARMONIC_VARYS };
  const track = (t: { frames: number[][]; hopMs: number; durationMs: number }): PitchTrack => ({
    frames: t.frames.map(([timeMs, frequencyHz]) => ({ timeMs, frequencyHz })),
    hopMs: t.hopMs,
    durationMs: t.durationMs,
  });
  const sung = (note: SungNote): unknown[] => [
    note.phthong,
    note.octave,
    note.startMs,
    note.endMs,
    note.deviationMoria,
    note.moria,
    note.isInTune,
  ];
  const signal = (parts: number[][]): Float32Array => {
    const out: number[] = [];
    for (const [period, length] of parts) {
      for (let i = 0; i < length; i++) out.push(period === 0 ? 0 : ((i % period) - Math.trunc(period / 2)) / 64);
    }
    return Float32Array.from(out);
  };

  it('frames and notes are counted alike', () => {
    expect({
      window: PITCH_WINDOW,
      hop: PITCH_HOP,
      minNoteFrames: MIN_NOTE_FRAMES,
      maxGapFrames: MAX_GAP_FRAMES,
    }).toEqual(data.constants);
  });

  it('places the φθόγγοι of every scale alike and opens on the same mode', () => {
    expect(MODES.map((mode) => [mode.key, positionsForMode(mode), defaultStartPhthong(mode)])).toEqual(
      data.positions.modes,
    );
    expect(
      data.positions.definitions.map(([name]) => [
        name,
        positionsForDefinition(definitions[name as keyof typeof definitions]),
      ]),
    ).toEqual(data.positions.definitions);
    expect(
      data.resolveMode.map(([stored, requested]) => [stored, requested, resolveAnalysisMode(stored, requested).key]),
    ).toEqual(data.resolveMode);
    expect([
      hymnContextKey('first', '01'),
      recordingContextKey('content://x/tree/a%2Fb/document/a%2Fb%2Fc.wav'),
    ]).toEqual(data.contextKeys);
  });

  it('resolves every pitch to the same degree', () => {
    for (const [name, expected] of data.nearestDegree) {
      const positions = positionsForDefinition(definitions[name as keyof typeof definitions]);
      const actual = Array.from({ length: 481 }, (_, i) => nearestDegree((i - 160) / 2, positions));
      expectMatch(actual, expected);
    }
    expect(
      data.phthongAt.map(([degree]) => [degree, phthongAt(degree as number).name, phthongAt(degree as number).octave]),
    ).toEqual(data.phthongAt);
  });

  it('aligns melodies and counts steps alike', () => {
    const names = ['NI', 'PA', 'VOU', 'GA', 'DI', 'KE', 'ZO'] as PhthongName[];
    expect(names.flatMap((from) => names.map((to) => scaleSteps(from, to)))).toEqual(data.scaleSteps);
    const step = (s: AlignmentStep): unknown[] =>
      s.kind === 'Missing'
        ? [s.kind, s.expected, null]
        : s.kind === 'Extra'
          ? [s.kind, null, s.sung]
          : [s.kind, s.expected, s.sung];
    expect(
      data.alignments.map(([expected, sungNames]) => {
        const e = expected as PhthongName[];
        const s = sungNames as PhthongName[];
        const result = align(e, s);
        const comparison = MelodyComparison.of(
          e,
          s.map((p) => new SungNote(p, 0, 0, 0, 0, 0)),
        );
        return [
          e,
          s,
          result.steps.map(step),
          result.matches,
          result.extras,
          result.accuracy,
          comparison &&
            comparison.alignment.steps.flatMap((x) => (x.kind === 'Substitution' ? [comparison.stepsOff(x)] : [])),
        ];
      }),
    ).toEqual(data.alignments);
  });

  it('reads stored φθόγγοι alike', () => {
    expect(
      data.stored.map(([stored]) => [
        stored,
        decodePhthongList(stored as string | null),
        decodePhthong(stored as string | null),
      ]),
    ).toEqual(data.stored);
  });

  it('tracks the pitch of a signal and reads the same notes from it', () => {
    for (const fixture of data.tracks) {
      const actual = analyzeSamples(signal(fixture.parts), 22_050);
      expectMatch(
        {
          frames: actual.frames.map((f) => [f.timeMs, f.frequencyHz]),
          hopMs: actual.hopMs,
          durationMs: actual.durationMs,
        },
        fixture.track,
      );
      for (const [key, niHz, notes] of fixture.analyses) {
        const mode = modeOf(key as string);
        const positions = positionsForMode(mode);
        const ni = calibrate(actual, positions, defaultStartPhthong(mode));
        expectMatch(ni, niHz);
        expectMatch(ni === null ? null : segment(actual, ni, positions).map(sung), notes, 1e-9);
      }
    }
  });

  it('segments frame-level melodies of every mode alike', () => {
    for (const fixture of data.segments) {
      const mode = modeOf(fixture.mode);
      const positions = positionsForMode(mode);
      const input = track(fixture.track);
      const ni = calibrate(input, positions, defaultStartPhthong(mode));
      expectMatch(ni, fixture.niHz);
      expectMatch(segment(input, 196.0, positions).map(sung), fixture.atSingerNi, 1e-9);
      expectMatch(ni === null ? null : segment(input, ni, positions).map(sung), fixture.calibrated, 1e-9);
    }
  });
});
