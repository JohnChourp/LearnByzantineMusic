import {
  JavaNumber,
  type TypedJson,
  type TypedObject,
  isTypedObject,
  parseTypedObject,
  writeAndroidJson,
} from '../json/typed-json';

import { type TrainerMelody, decodeMelody, encodeMelody } from './trainer-melody';
import { kotlinTrim } from './trainer-note';

/** One saved exercise: a melody under the name the user gave it. */
export interface TrainerExercise {
  readonly name: string;
  readonly savedAtMillis: number;
  readonly melody: TrainerMelody;
  /**
   * The stored `savedAt` exactly, as the Java `long` it was read as. A JS number holds 53 bits, so this is
   * what is written back and sorted on; absent for an exercise saved here.
   */
  readonly savedAtLong?: bigint;
}

/** What happened to a change asked of an {@link ExerciseBook}. */
export type ExerciseChange =
  | { readonly kind: 'Done'; readonly book: ExerciseBook }
  | { readonly kind: 'NameBlank' | 'NameTooLong' | 'NameTaken' | 'Full' | 'NotFound' | 'NewerFormat' };

export const EXERCISES_SCHEMA_VERSION = 1;
/** The most exercises kept. With `MAX_NOTES` it bounds the stored size. */
export const MAX_EXERCISES = 50;
export const MAX_NAME_LENGTH = 40;

/**
 * «Οι ασκήσεις μου», ported from the native `ExerciseBook` (ClickUp 1amndjntq97): the saved exercises,
 * the rules for changing them and their stored form. Names are trimmed, never blank, at most 40 UTF-16
 * units and unique ignoring case; at most 50 are kept, the newest first. An entry that cannot be read is
 * kept and written back as Android would write it; a list in a newer format is read-only.
 */
export class ExerciseBook {
  private constructor(
    /** The exercises that could be read, newest first. */
    readonly exercises: readonly TrainerExercise[],
    /** Stored entries that could not be read, kept as they were. */
    private readonly unreadable: readonly TypedJson[],
    /** A newer app wrote the whole list: it is read-only here. */
    readonly isNewerFormat: boolean,
  ) {}

  static readonly EMPTY = new ExerciseBook([], [], false);

  /** How many entries the stored list holds, readable or not: what {@link MAX_EXERCISES} limits. */
  get storedCount(): number {
    return this.exercises.length + this.unreadable.length;
  }

  /** The exercise named [name], ignoring case. */
  find(name: string): TrainerExercise | null {
    const wanted = kotlinTrim(name);
    return this.exercises.find((exercise) => equalsIgnoreCase(exercise.name, wanted)) ?? null;
  }

  saveAs(name: string, melody: TrainerMelody, nowMillis: number): ExerciseChange {
    if (this.isNewerFormat) {
      return { kind: 'NewerFormat' };
    }
    const clean = kotlinTrim(name);
    const problem = nameProblem(clean);
    if (problem) {
      return problem;
    }
    if (this.find(clean) !== null) {
      return { kind: 'NameTaken' };
    }
    if (this.storedCount >= MAX_EXERCISES) {
      return { kind: 'Full' };
    }
    return {
      kind: 'Done',
      book: this.copyWith([...this.exercises, { name: clean, savedAtMillis: nowMillis, melody }]),
    };
  }

  rename(from: string, to: string): ExerciseChange {
    if (this.isNewerFormat) {
      return { kind: 'NewerFormat' };
    }
    const current = this.find(from);
    if (current === null) {
      return { kind: 'NotFound' };
    }
    const clean = kotlinTrim(to);
    const problem = nameProblem(clean);
    if (problem) {
      return problem;
    }
    const holder = this.find(clean);
    if (holder !== null && holder !== current) {
      return { kind: 'NameTaken' };
    }
    return {
      kind: 'Done',
      book: this.copyWith(this.exercises.map((e) => (e === current ? { ...e, name: clean } : e))),
    };
  }

  delete(name: string): ExerciseChange {
    if (this.isNewerFormat) {
      return { kind: 'NewerFormat' };
    }
    const current = this.find(name);
    if (current === null) {
      return { kind: 'NotFound' };
    }
    return { kind: 'Done', book: this.copyWith(this.exercises.filter((e) => e !== current)) };
  }

  /** The stored form. Not for a list in a newer format, which must never be written back. */
  encode(): string {
    if (this.isNewerFormat) {
      throw new Error('a list written by a newer app is never overwritten');
    }
    const entries: TypedJson[] = this.exercises.map(
      (exercise) =>
        new Map<string, TypedJson>([
          ['name', exercise.name],
          ['savedAt', JavaNumber.ofLiteral(savedAtOf(exercise).toString())],
          ['melody', encodeMelody(exercise.melody)],
        ]),
    );
    return writeAndroidJson(
      new Map<string, TypedJson>([
        ['schemaVersion', JavaNumber.ofLiteral(String(EXERCISES_SCHEMA_VERSION))],
        ['exercises', [...entries, ...this.unreadable]],
      ]),
    );
  }

  private copyWith(exercises: readonly TrainerExercise[]): ExerciseBook {
    return new ExerciseBook(newestFirst(exercises), this.unreadable, false);
  }

  static decode(raw: string | null | undefined): ExerciseBook {
    return ExerciseBook.read(raw) ?? ExerciseBook.EMPTY;
  }

  /**
   * [raw] exactly as the Trainer would write it back — what the «Δεδομένα μάθησης» file carries — or null
   * when there is nothing to carry: not a list, a list in a newer format, or a list without an entry.
   */
  static normalized(raw: string): string | null {
    const book = ExerciseBook.read(raw);
    return book === null || book.isNewerFormat || book.storedCount === 0 ? null : book.encode();
  }

  /** The book [raw] holds; null when it is not a JSON object at all, so there is nothing to keep. */
  private static read(raw: string | null | undefined): ExerciseBook | null {
    if (raw == null) {
      return null;
    }
    const root = parseTypedObject(raw);
    if (root === null) {
      return null;
    }
    const version = root.get('schemaVersion');
    if (!(version instanceof JavaNumber && version.isInt(EXERCISES_SCHEMA_VERSION))) {
      return new ExerciseBook([], [], true);
    }
    const entries = root.get('exercises');
    if (!Array.isArray(entries)) {
      return ExerciseBook.EMPTY;
    }
    const readable: TrainerExercise[] = [];
    const unreadable: TypedJson[] = [];
    for (const entry of entries) {
      const exercise = isTypedObject(entry) ? decodeExercise(entry) : null;
      const duplicate = exercise !== null && readable.some((e) => equalsIgnoreCase(e.name, exercise.name));
      if (exercise === null || duplicate) {
        unreadable.push(entry);
      } else {
        readable.push(exercise);
      }
    }
    return new ExerciseBook(newestFirst(readable), unreadable, false);
  }
}

function nameProblem(clean: string): ExerciseChange | null {
  if (clean.length === 0) {
    return { kind: 'NameBlank' };
  }
  return clean.length > MAX_NAME_LENGTH ? { kind: 'NameTooLong' } : null;
}

function decodeExercise(json: TypedObject): TrainerExercise | null {
  const rawName = json.get('name');
  const name = typeof rawName === 'string' ? kotlinTrim(rawName) : '';
  const savedAt = json.get('savedAt');
  if (name.length === 0 || !(savedAt instanceof JavaNumber)) {
    return null;
  }
  const melody = decodeMelody(json.get('melody'));
  const savedAtLong = savedAt.toLong();
  return melody === null ? null : { name, savedAtMillis: Number(savedAtLong), melody, savedAtLong };
}

/** The `long` the native app keeps for [exercise]: the stored one, or the time it was saved here. */
function savedAtOf(exercise: TrainerExercise): bigint {
  return exercise.savedAtLong ?? BigInt(Math.trunc(exercise.savedAtMillis));
}

/** Newest first, then by name in UTF-16 order, as the native `compareByDescending … thenBy` sorts. */
function newestFirst(exercises: readonly TrainerExercise[]): TrainerExercise[] {
  return [...exercises].sort(
    (a, b) => compareBigInt(savedAtOf(b), savedAtOf(a)) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
}

function compareBigInt(a: bigint, b: bigint): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Java's `String.equalsIgnoreCase`, which Kotlin's `equals(ignoreCase = true)` is: unit by unit, equal
 * when their upper cases are, or the lower cases of those. Java maps one unit to one unit; where
 * JavaScript's full mapping makes more (ß → SS), the unit stays as it is, as in Java.
 */
export function equalsIgnoreCase(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x === y) {
      continue;
    }
    const upperX = upperUnit(x);
    const upperY = upperUnit(y);
    if (upperX === upperY || lowerUnit(upperX) === lowerUnit(upperY)) {
      continue;
    }
    return false;
  }
  return true;
}

function upperUnit(unit: string): string {
  const upper = unit.toUpperCase();
  return upper.length === 1 ? upper : unit;
}

function lowerUnit(unit: string): string {
  if (unit === 'İ') {
    return 'i';
  }
  const lower = unit.toLowerCase();
  return lower.length === 1 ? lower : unit;
}
