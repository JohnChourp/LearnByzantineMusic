import {
  JavaNumber,
  type TypedJson,
  type TypedObject,
  isTypedObject,
  parseTypedObject,
  writeAndroidJson,
} from '../json/typed-json';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../music/base-shift';
import { modeFromKey } from '../music/mode';
import { PHTHONG_NAMES } from '../music/phthong';
import { type TimeSign, timeSignFromId } from '../music/time-sign';

import {
  DEFAULT_BPM,
  MAX_LENGTH_BEATS,
  MAX_NOTES,
  MIN_LENGTH_BEATS,
  MelodySequence,
  clampBpm,
} from './melody-sequence';
import { type TrainerNote, cleanSyllable, trainerNote } from './trainer-note';
import { MAX_NOTE_OCTAVE, MIN_NOTE_OCTAVE, TrainerScale } from './trainer-scale';

/** A melody as the Trainer puts it back on screen: notes, tempo and scale (native `TrainerMelody`). */
export interface TrainerMelody {
  readonly notes: readonly TrainerNote[];
  readonly bpm: number;
  readonly scale: TrainerScale;
}

export function trainerMelody(
  notes: readonly TrainerNote[] = [],
  bpm = DEFAULT_BPM,
  scale: TrainerScale = TrainerScale.DIATONIC,
): TrainerMelody {
  return { notes, bpm, scale };
}

/**
 * This melody with its ήχος's «Μεταφορά βάσης» taken from the shared per-mode value the singer uses
 * today, when there is one; «Διατονικός» has no shift at all. The global shift is not carried over, as
 * the native `copy(scale = TrainerScale(mode, shift))` does not.
 */
export function withLiveShift(melody: TrainerMelody, liveShiftMoria: number | null): TrainerMelody {
  const mode = melody.scale.mode;
  if (mode === null || liveShiftMoria === null) {
    return melody;
  }
  return { ...melody, scale: new TrainerScale(mode, clampBaseShift(liveShiftMoria)) };
}

export const MELODY_SCHEMA_VERSION = 1;

/**
 * The stored form of a {@link TrainerMelody}, frozen once written, ported from the native
 * `TrainerMelodyCodec` (ClickUp 1amndjntq97). Decoding refuses the whole melody (null) for anything it
 * cannot read whole — a newer `schemaVersion`, a missing field, an unknown φθόγγος, mode or sign, a rest —
 * and clamps only what the app itself writes in a range. Numbers keep their Java type (`typed-json.ts`):
 * `schemaVersion` must be the `int` 1, and a `long` keeps its low 32 bits where Kotlin calls `toInt()`.
 */
export function encodeMelody(melody: TrainerMelody): TypedObject {
  const json: TypedObject = new Map<string, TypedJson>([
    ['schemaVersion', JavaNumber.ofLiteral(String(MELODY_SCHEMA_VERSION))],
    ['bpm', integer(melody.bpm)],
  ]);
  if (melody.scale.mode) {
    json.set('mode', melody.scale.mode.key);
    json.set('baseShift', integer(melody.scale.baseShiftMoria));
  }
  json.set('notes', melody.notes.map(encodeNote));
  return json;
}

export function encodeMelodyString(melody: TrainerMelody): string {
  return writeAndroidJson(encodeMelody(melody));
}

/** The melody [json] holds, or null when it cannot be read whole. */
export function decodeMelody(json: TypedJson | undefined): TrainerMelody | null {
  if (!isTypedObject(json)) {
    return null;
  }
  const version = json.get('schemaVersion');
  if (!(version instanceof JavaNumber && version.isInt(MELODY_SCHEMA_VERSION))) {
    return null;
  }
  const bpm = json.get('bpm');
  if (!(bpm instanceof JavaNumber)) {
    return null;
  }
  const modeValue = json.get('mode');
  let mode = null;
  if (modeValue !== undefined && modeValue !== null) {
    mode = typeof modeValue === 'string' ? modeFromKey(modeValue) : null;
    if (mode === null) {
      return null;
    }
  }
  const shiftValue = json.get('baseShift');
  const shift =
    mode === null
      ? BASE_SHIFT_DEFAULT_MORIA
      : clampBaseShift(shiftValue instanceof JavaNumber ? shiftValue.toInt() : BASE_SHIFT_DEFAULT_MORIA);
  const notesJson = json.get('notes');
  if (!Array.isArray(notesJson) || notesJson.length > MAX_NOTES) {
    return null;
  }
  const notes: TrainerNote[] = [];
  for (const noteJson of notesJson) {
    const note = decodeNote(noteJson);
    if (note === null) {
      return null;
    }
    notes.push(note);
  }
  return {
    notes: new MelodySequence(notes).normalised().notes,
    bpm: clampBpm(bpm.toInt()),
    scale: new TrainerScale(mode, shift),
  };
}

/** {@link decodeMelody} from the stored text; anything that is not a JSON object is null too. */
export function decodeMelodyString(raw: string | null | undefined): TrainerMelody | null {
  return raw == null ? null : decodeMelody(parseTypedObject(raw) ?? undefined);
}

function integer(value: number): JavaNumber {
  return JavaNumber.ofLiteral(String(Math.trunc(value)));
}

function encodeNote(note: TrainerNote): TypedObject {
  const json: TypedObject = new Map<string, TypedJson>([
    ['phthong', note.phthong],
    ['octave', integer(note.octaveShift)],
    ['length', JavaNumber.ofDouble(note.baseDurationBeats)],
  ]);
  if (note.signs.size > 0) {
    json.set('signs', [...note.signs].map((sign) => sign.id).sort());
  }
  if (note.syllable !== null) {
    json.set('syllable', note.syllable);
  }
  return json;
}

function decodeNote(json: TypedJson): TrainerNote | null {
  if (!isTypedObject(json)) {
    return null;
  }
  const phthong = PHTHONG_NAMES.find((name) => name === json.get('phthong'));
  const octave = json.get('octave');
  const length = json.get('length');
  if (phthong === undefined || !(octave instanceof JavaNumber) || !(length instanceof JavaNumber)) {
    return null;
  }
  if (!Number.isFinite(length.toDouble())) {
    return null;
  }
  const signs: TimeSign[] = [];
  const signsJson = json.get('signs');
  if (Array.isArray(signsJson)) {
    for (const id of signsJson) {
      const sign = typeof id === 'string' ? timeSignFromId(id) : null;
      if (sign === null || sign.isRest) {
        return null;
      }
      signs.push(sign);
    }
  }
  const syllable = json.get('syllable');
  const lengthFloat = Math.fround(length.toDouble());
  return trainerNote(
    phthong,
    Math.min(MAX_NOTE_OCTAVE, Math.max(MIN_NOTE_OCTAVE, octave.toInt())),
    Math.min(MAX_LENGTH_BEATS, Math.max(MIN_LENGTH_BEATS, lengthFloat)),
    signs,
    cleanSyllable(typeof syllable === 'string' ? syllable : null),
  );
}
