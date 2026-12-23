import { misfitOnPlagalSecond } from '../modes/misfit-scale.testing';
import { MODES } from '../music/mode';
import { PHTHONG_NAMES, type PhthongName } from '../music/phthong';
import { ExerciseBook } from '../trainer/exercise-book';
import { trainerMelody } from '../trainer/trainer-melody';
import { trainerNote } from '../trainer/trainer-note';

import { decodeAnalysisChroa, encodeAnalysisChroa } from './analysis/analysis-settings';
import { exercisePhthongs, exercisePicker } from './analysis/exercise-templates';
import { positionsForMode } from './analysis/mode-scale-positions';
import { SungNote, calibrate, nearestDegree, segment } from './analysis/phthong-segmenter';
import { PitchTrackStream, analyzeSamples, isVoiced, type PitchFrame, type PitchTrack } from './analysis/pitch-track';
import { MelodyComparison, scaleSteps } from './analysis/sequence-aligner';
import { decodePhthong, decodePhthongList, encodePhthong, encodePhthongList } from './analysis/stored-phthongs';
import { LoopRegion } from './loop-region';
import { checkMove } from './move-guards';
import { PlaybackTuning } from './playback-tuning';
import { decodeSidecar } from './recording-files';
import { RECORDING_FORMATS, formatForRecording } from './recording-format';
import { baseNameFor, creationTimeOfName, localPartsOf } from './recording-names';

/** The native recordings tests, ported (ClickUp 1amndjntq9a). */
describe('recording formats', () => {
  it('records MP3 and opus as M4A and an unknown choice as FLAC (decision 3 of subtask 00)', () => {
    expect(formatForRecording('MP3').name).toBe('M4A');
    expect(formatForRecording('OPUS').name).toBe('M4A');
    expect(formatForRecording('nonsense').name).toBe('FLAC');
    expect(formatForRecording(null).name).toBe('FLAC');
  });

  it('every format has its name and description in the strings', () => {
    for (const format of RECORDING_FORMATS) {
      expect(format.labelKey).toBe(`recordings_format_${format.extension}`);
      expect(format.descriptionKey).toBe(`recordings_format_${format.extension}_description`);
    }
  });
});

describe('recording names in the phone’s zone', () => {
  it('reads back the time a recording was named at', () => {
    const millis = new Date(2024, 0, 15, 9, 30, 0).getTime();
    expect(baseNameFor(millis)).toBe('recording_20240115_093000');
    expect(creationTimeOfName(`${baseNameFor(millis)}.flac`)).toBe(millis);
    expect(localPartsOf(millis).hour).toBe(9);
    expect(creationTimeOfName('notes.flac')).toBeNull();
  });
});

describe('the manager’s move checks', () => {
  const folder = { type: 'FOLDER' as const, parentUri: 'root', relativePath: 'A' };

  it('refuses a move to where the entry already is', () => {
    expect(checkMove(folder, { uri: 'root', relativePath: '' })).toBe('SAME_PARENT');
  });

  it('refuses a folder into itself or below it, but not into a sibling that shares its prefix', () => {
    expect(checkMove(folder, { uri: 'a', relativePath: 'A' })).toBe('BLOCKED_SELF_OR_DESCENDANT');
    expect(checkMove(folder, { uri: 'ab', relativePath: 'A/B' })).toBe('BLOCKED_SELF_OR_DESCENDANT');
    expect(checkMove(folder, { uri: 'ab2', relativePath: 'AB' })).toBe('ALLOWED');
    expect(checkMove({ ...folder, type: 'AUDIO_FILE' }, { uri: 'a', relativePath: 'A' })).toBe('ALLOWED');
  });
});

/** `PitchTrackAnalyzerTest`. */
describe('the pitch track', () => {
  const sampleRate = 22_050;
  const tone = (hz: number, seconds: number): number[] =>
    Array.from({ length: Math.trunc(seconds * sampleRate) }, (_, i) =>
      Math.fround(0.5 * Math.sin((2 * Math.PI * hz * i) / sampleRate)),
    );
  const silence = (seconds: number): number[] => new Array<number>(Math.trunc(seconds * sampleRate)).fill(0);
  const between = (track: PitchTrack, from: number, to: number): PitchFrame[] =>
    track.frames.filter((f) => f.timeMs >= from && f.timeMs <= to);

  it('tracks two tones and the silence between', () => {
    const track = analyzeSamples(
      Float32Array.from([...tone(220, 0.5), ...silence(0.3), ...tone(330, 0.5)]),
      sampleRate,
    );
    const first = between(track, 50, 400);
    expect(first.length).toBeGreaterThan(0);
    first.forEach((f) => expect(Math.abs(f.frequencyHz - 220)).toBeLessThanOrEqual(2.2));
    const gap = between(track, 560, 740);
    expect(gap.length).toBeGreaterThan(0);
    gap.forEach((f) => expect(isVoiced(f)).toBe(false));
    const second = between(track, 900, 1200);
    expect(second.length).toBeGreaterThan(0);
    second.forEach((f) => expect(Math.abs(f.frequencyHz - 330)).toBeLessThanOrEqual(3.3));
  });

  it('gives the same frames streamed in chunks of any size as in memory', () => {
    const samples = Float32Array.from([...tone(261.63, 0.4), ...silence(0.1), ...tone(392, 0.4)]);
    const inMemory = analyzeSamples(samples, sampleRate);
    for (const chunk of [1, 100, 512, 1000, 4096, samples.length]) {
      let progress = 0;
      const stream = new PitchTrackStream(sampleRate, samples.length, (p) => (progress = p));
      for (let at = 0; at < samples.length; at += chunk) stream.push(samples.subarray(at, at + chunk));
      const streamed = stream.finish();
      expect(streamed.frames).toEqual(inMemory.frames);
      expect(streamed.durationMs).toBeLessThanOrEqual(inMemory.durationMs);
      expect(progress).toBeGreaterThan(0.9);
    }
  });
});

/** `PhthongSegmenterTest`. */
describe('the φθόγγοι sung', () => {
  const diatonic = positionsForMode(MODES[0]);
  const singerNi = 196.0;
  const hopMs = 23.2;
  type Part = [PhthongName | null, number, number?, number?];
  const track = (...parts: Part[]): PitchTrack => {
    const frames: PitchFrame[] = [];
    for (const [phthong, count, octave = 0, offset = 0] of parts) {
      for (let i = 0; i < count; i++) {
        const moria = phthong === null ? 0 : octave * 72 + diatonic[PHTHONG_NAMES.indexOf(phthong)] + offset;
        frames.push({
          timeMs: Math.trunc(frames.length * hopMs),
          frequencyHz: phthong === null ? -1 : Math.fround(singerNi * 2 ** (moria / 72)),
        });
      }
    }
    return { frames, hopMs, durationMs: Math.trunc(frames.length * hopMs) };
  };
  const note = (phthong: PhthongName, frames = 12, octave = 0, offset = 0): Part => [phthong, frames, octave, offset];
  const rest = (frames: number): Part => [null, frames];

  it('calibrates on the starting φθόγγος', () => {
    expect(Math.abs(calibrate(track(note('PA'), note('VOU')), diatonic, 'PA')! - singerNi)).toBeLessThan(0.5);
  });

  it('recognises a melody in order', () => {
    const melody = track(note('PA'), note('VOU'), note('GA'), rest(4), note('VOU'), note('PA'), note('NI'));
    const notes = segment(melody, calibrate(melody, diatonic, 'PA')!, diatonic);
    expect(notes.map((n) => n.phthong)).toEqual(['PA', 'VOU', 'GA', 'VOU', 'PA', 'NI']);
    notes.forEach((n) => expect(n.octave).toBe(0));
  });

  it('counts a repeated note twice only when silence separates it', () => {
    expect(segment(track(note('PA'), rest(5), note('PA')), singerNi, diatonic).length).toBe(2);
    expect(segment(track(note('PA'), rest(1), note('PA')), singerNi, diatonic).length).toBe(1);
  });

  it('ignores short blips inside a note', () => {
    expect(
      segment(track(note('DI', 10), note('KE', 2), note('DI', 10)), singerNi, diatonic).map((n) => n.phthong),
    ).toEqual(['DI']);
  });

  it('keeps octaves and deviation', () => {
    const notes = segment(track(note('ZO', 12, -1), note('NI'), note('PA', 12, 1, 3.0)), singerNi, diatonic);
    expect(notes.map((n) => n.octave)).toEqual([-1, 0, 1]);
    expect(Math.abs(notes[2].deviationMoria - 3.0)).toBeLessThan(0.5);
    expect(notes[1].degree).toBeGreaterThan(notes[0].degree);
    expect(notes[2].degree).toBeGreaterThan(notes[1].degree);
  });

  it('resolves the octave seam upwards', () => {
    const [degree, deviation] = nearestDegree(71.0, diatonic);
    expect(degree).toBe(7);
    expect(deviation).toBeCloseTo(-1.0, 9);
  });

  /** With a χρόα (ClickUp 1amndjnu39m): the analysis places the notes on the scale as the 8 Ήχοι page plays it. */
  describe('with a χρόα', () => {
    const at = (phthong: PhthongName, positions: readonly number[]) => positions[PHTHONG_NAMES.indexOf(phthong)];
    const sungOn = (positions: readonly number[], ...phthongs: PhthongName[]): PitchTrack => {
      const frames: PitchFrame[] = [];
      for (const phthong of phthongs) {
        for (let i = 0; i < 12; i++) {
          frames.push({
            timeMs: Math.trunc(frames.length * hopMs),
            frequencyHz: Math.fround(singerNi * 2 ** (at(phthong, positions) / 72)),
          });
        }
        for (let i = 0; i < 4; i++) frames.push({ timeMs: Math.trunc(frames.length * hopMs), frequencyHz: -1 });
      }
      return { frames, hopMs, durationMs: Math.trunc(frames.length * hopMs) };
    };
    const mode = (key: string) => MODES.find((it) => it.key === key)!;

    it('moves only the φθόγγοι the χρόα moves: Κλιτόν in Α΄ raises Βου by 4 and Γα by 8', () => {
      const kliton = positionsForMode(MODES[0], 'KLITON');
      expect(kliton.map((moria, i) => moria - diatonic[i])).toEqual([0, 0, 4, 8, 0, 0, 0]);
    });

    it('finds in tune a melody chanted with Κλιτόν, which the plain scale calls wrong', () => {
      const kliton = positionsForMode(MODES[0], 'KLITON');
      const melody = sungOn(kliton, 'PA', 'VOU', 'GA', 'DI');

      const withChroa = segment(melody, calibrate(melody, kliton, 'PA')!, kliton);
      expect(withChroa.map((n) => n.phthong)).toEqual(['PA', 'VOU', 'GA', 'DI']);
      withChroa.forEach((n) => expect(n.isInTune).toBe(true));

      // On the plain scale the Γα of Κλιτόν, 8 μόρια up, lies nearer Δι: the analysis would hear Δι, not Γα.
      const plain = segment(melody, calibrate(melody, diatonic, 'PA')!, diatonic);
      expect(plain.map((n) => n.phthong)).toHaveLength(4);
      expect(plain[2].phthong).toBe('DI');
    });

    it('keeps the centre and what lies above it when the χρόα moves Νη (Ζυγός in Πλ. Β΄)', () => {
      const plain = positionsForMode(mode('plagal_second'));
      const zygos = positionsForMode(mode('plagal_second'), 'ZYGOS');
      expect(zygos[0]).toBe(0);
      expect(at('DI', zygos) - at('GA', zygos)).toBe(4);
      expect(at('KE', zygos) - at('DI', zygos)).toBe(at('KE', plain) - at('DI', plain));
      expect(at('ZO', zygos) - at('DI', zygos)).toBe(at('ZO', plain) - at('DI', plain));
    });

    it('is stored with the mode it was chosen for, and read back only for that mode', () => {
      expect(encodeAnalysisChroa('first', 'KLITON')).toBe('first:KLITON');
      expect(encodeAnalysisChroa('first', null)).toBe('');
      expect(decodeAnalysisChroa('first:KLITON', 'first')).toBe('KLITON');
      expect(decodeAnalysisChroa('plagal_first:SPATHI', 'plagal_first')).toBe('SPATHI');
      expect(decodeAnalysisChroa('first:KLITON', 'fourth')).toBeNull();
      for (const broken of [null, '', 'KLITON', 'first:', 'first:NONE', ':KLITON']) {
        expect(decodeAnalysisChroa(broken, 'first'), String(broken)).toBeNull();
      }
    });

    it('leaves the scale as it is for a χρόα that does not fit, and for none', () => {
      onTestFinished(misfitOnPlagalSecond());
      expect(positionsForMode(mode('plagal_second'), 'SPATHI')).toEqual(positionsForMode(mode('plagal_second')));
      expect(positionsForMode(MODES[0], null)).toEqual(diatonic);
    });
  });
});

/** `MelodyComparisonTest`. */
describe('the melody comparison', () => {
  const sung = (...phthongs: PhthongName[]): SungNote[] =>
    phthongs.map((p, i) => new SungNote(p, 0, i * 500, i * 500 + 400, 0, 0));

  it('has nothing to compare without a melody or notes', () => {
    expect(MelodyComparison.of([], sung('PA'))).toBeNull();
    expect(MelodyComparison.of(['PA'], [])).toBeNull();
  });

  it('points every step into its own lists', () => {
    const cases: [PhthongName[], SungNote[]][] = [
      [['PA', 'VOU', 'GA'], sung('PA', 'VOU', 'GA')],
      [['PA', 'VOU', 'GA', 'DI'], sung('PA')],
      [['PA'], sung('PA', 'KE', 'GA', 'DI')],
      [['PA', 'VOU'], sung('KE', 'DI', 'GA')],
    ];
    for (const [expected, notes] of cases) {
      const comparison = MelodyComparison.of(expected, notes)!;
      expect(comparison.alignment.expectedCount).toBe(expected.length);
      for (const step of comparison.alignment.steps) {
        if ('expected' in step) expect(step.expected).toBeLessThan(comparison.expected.length);
        if ('sung' in step) expect(step.sung).toBeLessThan(comparison.notes.length);
      }
    }
  });

  it('takes the nearer way round the scale', () => {
    expect(scaleSteps('PA', 'GA')).toBe(2);
    expect(scaleSteps('GA', 'PA')).toBe(-2);
    expect(scaleSteps('PA', 'ZO')).toBe(-2);
    expect(scaleSteps('ZO', 'NI')).toBe(1);
    expect(scaleSteps('PA', 'DI')).toBe(3);
    expect(scaleSteps('PA', 'KE')).toBe(-3);
  });

  it('says how far off a substitution is', () => {
    const comparison = MelodyComparison.of(['PA', 'VOU', 'GA'], sung('PA', 'DI', 'GA', 'ZO'))!;
    const wrong = comparison.alignment.steps.filter((s) => s.kind === 'Substitution');
    expect(wrong.length).toBe(1);
    expect(comparison.stepsOff(wrong[0] as Extract<(typeof wrong)[number], { kind: 'Substitution' }>)).toBe(2);
  });
});

/** `StoredPhthongsTest`. */
describe('stored φθόγγοι', () => {
  it('round-trips and keeps the frozen form', () => {
    expect(encodePhthongList([...PHTHONG_NAMES])).toBe('NI,PA,VOU,GA,DI,KE,ZO');
    expect(encodePhthongList([])).toBe('');
    expect(decodePhthongList('')).toEqual([]);
    expect(decodePhthongList(null)).toEqual([]);
    expect(decodePhthongList('ni, PA,VOU')).toEqual(['VOU']);
    PHTHONG_NAMES.forEach((p) => expect(decodePhthong(encodePhthong(p))).toBe(p));
  });
});

/** `ExerciseTemplatesTest`. */
describe('exercises as expected melodies', () => {
  it('takes only the φθόγγοι, in order', () => {
    const melody = trainerMelody([
      trainerNote('PA', 1, 2),
      trainerNote('VOU'),
      trainerNote('PA', -1),
      trainerNote('DI', 0, 0.5),
    ]);
    expect(exercisePhthongs(melody)).toEqual(['PA', 'VOU', 'PA', 'DI']);
  });

  it('lists the exercises newest first and skips an empty one', () => {
    let book = ExerciseBook.EMPTY;
    const saves: [string, PhthongName[]][] = [
      ['Πρώτη', ['PA', 'VOU']],
      ['Άδεια', []],
      ['Τρίτη', ['GA']],
    ];
    saves.forEach(([name, phthongs], i) => {
      const change = book.saveAs(name, trainerMelody(phthongs.map((p) => trainerNote(p))), i);
      if (change.kind !== 'Done') throw new Error(change.kind);
      book = change.book;
    });
    const picker = exercisePicker(book);
    expect(picker.newerFormat).toBe(false);
    expect(picker.choices).toEqual([
      { name: 'Τρίτη', phthongs: ['GA'] },
      { name: 'Πρώτη', phthongs: ['PA', 'VOU'] },
    ]);
  });

  it('offers nothing from a list a newer app wrote', () => {
    const picker = exercisePicker(ExerciseBook.decode('{"schemaVersion":2,"exercises":[]}'));
    expect(picker.newerFormat).toBe(true);
    expect(picker.choices).toEqual([]);
  });
});

/** Review of PR #203 (ClickUp 1amndjntq9a). */
describe('values the native app takes as whole numbers', () => {
  it('rounds a shift to whole μόρια', () => {
    expect(new PlaybackTuning().withShift(2.4999).shiftMoria).toBe(2);
    expect(new PlaybackTuning().withShift(2.5).shiftMoria).toBe(3);
    expect(new PlaybackTuning().withShift(-2.6).shiftMoria).toBe(-3);
    expect(new PlaybackTuning().withShift(Number.NaN).shiftMoria).toBe(0);
    expect(new PlaybackTuning().withShift(99.7).shiftMoria).toBe(36);
  });

  it('takes loop marks in whole milliseconds, and NaN as 0', () => {
    const loop = LoopRegion.of(1000.9, 1600.9, 5000.5)!;
    expect([loop.startMs, loop.endMs]).toEqual([1000, 1600]);
    const fromNaN = LoopRegion.of(Number.NaN, 1000, 5000)!;
    expect([fromNaN.startMs, fromNaN.endMs]).toEqual([0, 1000]);
    expect(LoopRegion.of(0, Number.NaN, 5000)).toBeNull();
  });
});

describe('a hand-edited sidecar', () => {
  it('reads a JSON null as the text "null", as Android’s org.json does', () => {
    const meta = decodeSidecar('{"folder":[null,"A"],"label":null,"matchPrefix":null,"baseName":"recording_1"}')!;
    expect(meta.target.label).toBe('null');
    expect(meta.target.folderMatchPrefix).toBe('null');
    expect(meta.target.folderSegments).toEqual(['null', 'A']);
    expect(decodeSidecar('{"folder":["A"]}')!.target.label).toBeNull();
  });
});
