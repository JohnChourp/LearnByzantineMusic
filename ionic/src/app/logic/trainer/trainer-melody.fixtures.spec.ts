import codecFixture from '../fixtures/trainer-codec.json';
import exercisesFixture from '../fixtures/trainer-exercises.json';
import { parseTypedJson } from '../json/typed-json';
import { TIME_SIGNS } from '../music/time-sign';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  EXERCISES_SCHEMA_VERSION,
  ExerciseBook,
  type ExerciseChange,
  MAX_EXERCISES,
  MAX_NAME_LENGTH,
} from './exercise-book';
import { MELODY_SCHEMA_VERSION, decodeMelodyString, encodeMelodyString, withLiveShift } from './trainer-melody';
import { melodyOf, melodyRow } from './trainer.testing';

const parsed = (text: unknown): unknown => (typeof text === 'string' ? JSON.parse(text) : text);

/** A book as the fixtures write it, its stored text parsed: the JVM's `org.json` orders keys its own way. */
function bookRow(book: ExerciseBook): unknown[] {
  return [
    book.exercises.map((e) => [e.name, e.savedAtMillis, melodyRow(e.melody)]),
    book.storedCount,
    book.isNewerFormat,
    book.isNewerFormat ? null : parsed(book.encode()),
  ];
}

function fixtureBook(row: readonly unknown[]): unknown[] {
  return [row[0], row[1], row[2], parsed(row[3])];
}

/** The keys of every object in [text], in the order they are written. */
function keyOrder(text: string): string[][] {
  const orders: string[][] = [];
  const walk = (value: unknown): void => {
    if (value instanceof Map) {
      orders.push([...value.keys()] as string[]);
      value.forEach(walk);
    } else if (Array.isArray(value)) {
      value.forEach(walk);
    }
  };
  walk(parseTypedJson(text));
  return orders;
}

/** What no fixture shows: a `long` past 53 bits and a raw tab, both of which Android keeps. */
describe('the stored exercises beyond the fixtures', () => {
  const melody = '{"schemaVersion":1,"bpm":80,"notes":[]}';

  it('writes a stored savedAt back exactly, and sorts on it', () => {
    const raw =
      `{"schemaVersion":1,"exercises":[{"name":"a","savedAt":9007199254740993,"melody":${melody}},` +
      `{"name":"b","savedAt":9007199254740992,"melody":${melody}}]}`;
    const book = ExerciseBook.decode(raw);
    expect(book.exercises.map((e) => e.name)).toEqual(['a', 'b']);
    expect(book.encode()).toContain('"savedAt":9007199254740993,');
    const renamed = book.rename('b', 'c');
    expect(renamed.kind === 'Done' && renamed.book.encode()).toContain('"name":"c","savedAt":9007199254740992,');
  });

  it('reads a list with a raw tab in a name instead of losing it', () => {
    const book = ExerciseBook.decode(
      `{"schemaVersion":1,"exercises":[{"name":"a\tb","savedAt":1,"melody":${melody}}]}`,
    );
    expect(book.exercises.map((e) => e.name)).toEqual(['a\tb']);
  });
});

/** `TrainerMelodyCodecTest`, `TrainerSyllablesStorageTest`, `ExerciseBookTest`: the stored melody and exercises. */
describe('a stored melody with a rest', () => {
  const stored = (sign: string): string =>
    JSON.stringify({
      schemaVersion: MELODY_SCHEMA_VERSION,
      bpm: 80,
      notes: [{ phthong: 'NI', octave: 0, length: 1, signs: [sign] }],
    });

  it('is refused whole, for the two rests of half a χρόνος too: the Trainer has none to sing', () => {
    const rests = TIME_SIGNS.filter((sign) => sign.isRest).map((sign) => sign.id);
    expect(rests).toEqual(['vareia_apli', 'vareia_dipli', 'vareia_tripli', 'vareia_gorgon', 'stavros']);
    for (const id of rests) expect(decodeMelodyString(stored(id)), id).toBeNull();
    expect(decodeMelodyString(stored('fraction'))?.notes).toHaveLength(1);
  });
});

describe('the stored melody and exercises against the Kotlin fixtures', () => {
  it('reads every stored melody as the native codec does', () => {
    expect(MELODY_SCHEMA_VERSION).toBe(codecFixture.data.schemaVersion);
    const decoded = codecFixture.data.decode.map(([text]) => [
      text,
      melodyRow(decodeMelodyString(text as string | null)),
    ]);
    expect(fixtureMismatches(decoded, codecFixture.data.decode)).toEqual([]);
  });

  it('writes the same melody JSON, in the key order Android keeps', () => {
    for (const [row, kotlinText, roundTrip] of codecFixture.data.encode) {
      const text = encodeMelodyString(melodyOf(row as unknown[]));
      expect(fixtureMismatches(JSON.parse(text), JSON.parse(String(kotlinText)))).toEqual([]);
      expect(fixtureMismatches(melodyRow(decodeMelodyString(text)), roundTrip)).toEqual([]);
      const [top, ...notes] = keyOrder(text);
      expect(top).toEqual(
        top.includes('mode')
          ? ['schemaVersion', 'bpm', 'mode', 'baseShift', 'notes']
          : ['schemaVersion', 'bpm', 'notes'],
      );
      notes.forEach((keys) => expect(['phthong', 'octave', 'length']).toEqual(keys.slice(0, 3)));
    }
  });

  it('follows the live shift of the mode, never on «Διατονικός»', () => {
    const shifted = codecFixture.data.liveShift.map(([row, live]) => [
      row,
      live,
      melodyRow(withLiveShift(melodyOf(row as unknown[]), live as number | null)),
    ]);
    expect(fixtureMismatches(shifted, codecFixture.data.liveShift)).toEqual([]);
  });

  it('reads every stored list of exercises, keeping what it cannot read', () => {
    const data = exercisesFixture.data;
    expect([EXERCISES_SCHEMA_VERSION, MAX_EXERCISES, MAX_NAME_LENGTH]).toEqual(data.limits);
    const decoded = data.decode.map(([text]) => {
      const normalized = text === null ? null : ExerciseBook.normalized(String(text));
      return [text, bookRow(ExerciseBook.decode(text as string | null)), parsed(normalized)];
    });
    const expected = data.decode.map(([text, row, normalized]) => [
      text,
      fixtureBook(row as unknown[]),
      parsed(normalized),
    ]);
    expect(fixtureMismatches(decoded, expected)).toEqual([]);
  });

  it('saves, renames and deletes by the native rules', () => {
    const data = exercisesFixture.data;
    const melody = melodyOf(data.melody as unknown[]);
    let book = ExerciseBook.decode(
      '{"schemaVersion":1,"exercises":[{"name":"Αρχή","savedAt":10,"melody":' +
        MELODY +
        '},' +
        '{"name":"Τέλος","savedAt":20,"melody":' +
        MELODY +
        '},{"name":"Τέλος","savedAt":30,"melody":' +
        MELODY +
        '}]}',
    );
    const kind = (change: ExerciseChange): string => {
      if (change.kind === 'Done') {
        book = change.book;
      }
      return change.kind;
    };
    const steps = data.ops.map(([op]) => {
      const [what, a, b] = op as [string, string, string | number];
      const result =
        what === 'find'
          ? (book.find(a)?.name ?? null)
          : what === 'save'
            ? kind(book.saveAs(a, melody, Number(b)))
            : what === 'rename'
              ? kind(book.rename(a, String(b)))
              : kind(book.delete(a));
      return [op, result, bookRow(book)];
    });
    const expected = data.ops.map(([op, result, row]) => [op, result, fixtureBook(row as unknown[])]);
    expect(fixtureMismatches(steps, expected)).toEqual([]);

    const full = ExerciseBook.decode(String(data.decode[data.decode.length - 1][0]));
    expect(full.saveAs('one more', melody, 1).kind).toBe(data.full);
    const newer = ExerciseBook.decode(String(data.decode[8][0]));
    expect([newer.saveAs('b', melody, 1).kind, newer.rename('α', 'b').kind, newer.delete('α').kind]).toEqual(
      data.newer,
    );
    expect(() => newer.encode()).toThrowError();
  });
});

const MELODY = '{"schemaVersion":1,"bpm":80,"notes":[{"phthong":"PA","octave":0,"length":1}]}';
