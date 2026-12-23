import { clampBpm } from '../audio/metronome-schedule';
import { TONE_TIMBRES } from '../audio/tone-voice';
import { earTrainerLevelFromKey } from '../logic/eartrainer/ear-trainer';
import { decodeEarTrainerScores, encodeEarTrainerScores } from '../logic/eartrainer/ear-trainer-scores';
import { isLearningPathStep } from '../logic/learning/learning-path';
import { decodePages, encodePages, importedPages } from '../logic/lectern/pages-codec';
import { clampBaseShift } from '../logic/music/base-shift';
import { modeFromKey } from '../logic/music/mode';
import { decodePracticeLog, encodePracticeLog } from '../logic/practice/practice-log-codec';
import {
  decodePhthong,
  decodePhthongList,
  encodePhthong,
  encodePhthongList,
} from '../logic/recordings/analysis/stored-phthongs';
import {
  DEFAULT_RECORDING_FORMAT,
  RECORDING_FORMAT_NAMES,
  RECORDING_REPLACEMENT,
} from '../logic/recordings/recording-format';
import { ExerciseBook } from '../logic/trainer/exercise-book';
import { decodeMelodyString, encodeMelodyString } from '../logic/trainer/trainer-melody';
import { normalizeFontStep } from '../settings/app-font-scale';
import { normalizeLanguageCode } from '../settings/app-language';
import { LEGACY_FOLLOW_DEVICE, themeModeFromStored } from '../settings/app-theme';

import { NATIVE_PREF_KEYS, NATIVE_STORES, type NativePrefKey } from './app-prefs';

/**
 * The «Δεδομένα μάθησης» file, ported from the native `LearningDataFile` (ClickUp 1amndjntq9f, PR 3): the favourites,
 * the «Από το μηδέν» progress, the practice history, the Melody Trainer's exercises and the settings, in one file the
 * learner saves and opens through the system pickers to take them to another phone. **The same file as the native
 * app's**, both ways: a file either app wrote opens in the other.
 *
 * **Format, version 1 — readable forever.**
 * `{"schemaVersion": 1, "exportedAt": <epoch ms>, "appVersion": "1.17.0",
 * "stores": {"<native preferences file>": {"<stored key>": {"type": "INT", "value": 80}}}}`,
 * the types being the registry's (`native-prefs.json`). Here every value is kept as a string (`legacy-migration.ts`):
 * the file carries it typed, as the native app does.
 *
 * **What travels** is decided per key in the registry (`export`). Folder and recording URIs never do; as a last
 * guard, no key or value containing `://` is ever exported or imported.
 *
 * **One rule for both directions: [normalized]**, the value the app itself would use when it reads that key. The
 * export writes normalised values; the import accepts a value only when it is already in that form. So whatever
 * either app exports, it can import back. A lectern map from an older version may name an ison φθόγγος that this one
 * keeps otherwise: it is taken in today's form ([importedPages]).
 *
 * **Import is all or nothing.** [decodeLearningData] checks the whole file before anything can be written; one bad
 * entry rejects it. Only an accepted file is written, and then only the keys it carries.
 */
export const LEARNING_DATA_SCHEMA_VERSION = 1;
export const LEARNING_DATA_MIME_TYPE = 'application/json';

/** The largest file the import reads, in characters. A real one is a few kilobytes. */
export const LEARNING_DATA_MAX_CHARS = 1_000_000;

/** A value as the file carries it: `INT` and `LONG` numbers, `BOOLEAN`, `STRING` and `STRING_SET`. */
export type LearningValue = number | boolean | string | ReadonlySet<string>;

/** Per native store name (`SETTINGS`, …), the keys an accepted file writes, with typed values. */
export type LearningChanges = ReadonlyMap<string, ReadonlyMap<string, LearningValue>>;

export type LearningDataRejection = 'NOT_A_LEARNING_DATA_FILE' | 'NEWER_VERSION' | 'NOT_IMPORTABLE' | 'BAD_VALUE';

export type LearningDataResult =
  | { accepted: true; changes: LearningChanges; exportedAt: number; appVersion: string }
  | { accepted: false; reason: LearningDataRejection; detail?: string };

/** The kinds of change an import can make, in the order the dialog lists them. */
export const LEARNING_DATA_ITEMS = [
  'FONT_SIZE',
  'LANGUAGE',
  'THEME',
  'METRONOME',
  'FAVOURITES',
  'PROGRESS',
  'PRACTICE',
  'SELECTED_MODE',
  'TIMBRE',
  'ISON_BACKGROUND',
  'BASE_SHIFT',
  'GLOBAL_BASE_SHIFT',
  'RECORDING_FORMAT',
  'ANALYSIS',
  'TRAINER_EXERCISES',
  'TRAINER_LAST_MELODY',
  'EAR_TRAINER_SCORES',
  'EAR_TRAINER_LEVEL',
  'LECTERN_PAGES',
] as const;
export type LearningDataItem = (typeof LEARNING_DATA_ITEMS)[number];

/** One line of the dialog; [count] is how many pages, steps, modes, hymns, exercises or PDFs, where that matters. */
export interface LearningDataLine {
  item: LearningDataItem;
  count: number;
}

export function suggestedLearningDataFileName(isoDate: string): string {
  return `LearnByzantineMusic-learning-data-${isoDate}.json`;
}

// ---- export ---------------------------------------------------------------------------------------------------

/**
 * The file for [stored], every preference of this app by its stored name, as `Preferences` keeps it: only the keys
 * that travel, normalised, sorted so the same data gives the same file.
 */
export function encodeLearningData(
  stored: ReadonlyMap<string, string>,
  exportedAt: number,
  appVersion: string,
): string {
  const stores: Record<string, Record<string, { type: string; value: unknown }>> = {};
  for (const store of NATIVE_STORES) {
    const entries: Record<string, { type: string; value: unknown }> = {};
    for (const name of [...stored.keys()].sort()) {
      const key = exportedKey(store.name, name);
      if (!key) continue;
      const typed = fromStoredString(stored.get(name)!, key.type);
      const value = typed === null ? null : normalized(key, typed);
      if (value === null || carriesUri(name, value)) continue;
      entries[name] = { type: key.type, value: value instanceof Set ? [...value].sort() : value };
    }
    if (Object.keys(entries).length > 0) stores[store.fileName] = entries;
  }
  return JSON.stringify({ schemaVersion: LEARNING_DATA_SCHEMA_VERSION, exportedAt, appVersion, stores }, null, 2);
}

// ---- import ---------------------------------------------------------------------------------------------------

export function decodeLearningData(json: string): LearningDataResult {
  const notOurs: LearningDataResult = { accepted: false, reason: 'NOT_A_LEARNING_DATA_FILE' };
  if (json.length > LEARNING_DATA_MAX_CHARS) return notOurs;
  let root: unknown;
  try {
    root = JSON.parse(json);
  } catch {
    return notOurs;
  }
  if (!isObject(root)) return notOurs;
  const version = root['schemaVersion'];
  if (!isInt(version) || version < 1) return notOurs;
  if (version > LEARNING_DATA_SCHEMA_VERSION) return { accepted: false, reason: 'NEWER_VERSION' };
  // One branch per version ever written: a new format adds a branch and keeps this one.
  return decodeVersion1(root);
}

function decodeVersion1(root: Record<string, unknown>): LearningDataResult {
  const exportedAt = root['exportedAt'];
  const appVersion = root['appVersion'];
  const stores = root['stores'];
  if (
    typeof exportedAt !== 'number' ||
    !Number.isInteger(exportedAt) ||
    exportedAt <= 0 ||
    typeof appVersion !== 'string' ||
    appVersion.trim() === '' ||
    !isObject(stores)
  ) {
    return { accepted: false, reason: 'NOT_A_LEARNING_DATA_FILE' };
  }
  const changes = new Map<string, Map<string, LearningValue>>();
  for (const [fileName, entries] of Object.entries(stores)) {
    const store = NATIVE_STORES.find((candidate) => candidate.fileName === fileName);
    if (!store) return { accepted: false, reason: 'NOT_IMPORTABLE', detail: fileName };
    if (!isObject(entries)) return { accepted: false, reason: 'NOT_A_LEARNING_DATA_FILE', detail: fileName };
    const values = new Map<string, LearningValue>();
    for (const [name, entry] of Object.entries(entries)) {
      const key = exportedKey(store.name, name);
      if (!key) return { accepted: false, reason: 'NOT_IMPORTABLE', detail: name };
      const value = isObject(entry) ? fromJson(entry, key.type) : null;
      const taken = value === null ? null : imported(key, value);
      if (value === null || taken === null || carriesUri(name, value)) {
        return { accepted: false, reason: 'BAD_VALUE', detail: name };
      }
      values.set(name, taken);
    }
    if (values.size > 0) changes.set(store.name, values);
  }
  return { accepted: true, changes, exportedAt, appVersion };
}

/** [value] as `Preferences` keeps it, as the move of the native data writes it (`encodeLegacyValue`). */
export function toStoredString(value: LearningValue): string {
  if (value instanceof Set) return JSON.stringify([...value].sort());
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

// ---- what the confirmation dialog lists -----------------------------------------------------------------------

export function learningDataSummary(changes: LearningChanges): LearningDataLine[] {
  const things = new Map<LearningDataItem, Set<string>>();
  for (const [store, values] of changes) {
    for (const [name, value] of values) {
      const key = exportedKey(store, name);
      const item = key && itemOf(key);
      if (!item) continue;
      const bucket = things.get(item) ?? new Set<string>();
      things.set(item, bucket);
      switch (item) {
        case 'FAVOURITES':
        case 'PROGRESS':
          (value as ReadonlySet<string>).forEach((member) => bucket.add(member));
          break;
        case 'PRACTICE':
          decodePracticeLog(value as string).days.forEach((_, day) => bucket.add(day));
          break;
        case 'BASE_SHIFT':
          bucket.add(name.slice(BASE_SHIFT_PREFIX.length));
          break;
        case 'ANALYSIS':
          bucket.add(analysisContext(name));
          break;
        // The exercises the list will hold; one a newer app wrote, and this one cannot read, is not counted.
        case 'TRAINER_EXERCISES':
          ExerciseBook.decode(value as string).exercises.forEach((exercise) => bucket.add(exercise.name));
          break;
        // The ήχοι that have a score.
        case 'EAR_TRAINER_SCORES':
          decodeEarTrainerScores(value as string).forEach((_, mode) => bucket.add(mode));
          break;
        case 'LECTERN_PAGES':
          bucket.add(name.slice(LECTERN_PAGES_PREFIX.length));
          break;
        default:
          bucket.add(name);
      }
    }
  }
  return LEARNING_DATA_ITEMS.filter((item) => things.has(item)).map((item) => ({
    item,
    count: things.get(item)!.size,
  }));
}

const ITEMS: Readonly<Record<string, LearningDataItem>> = {
  FontStep: 'FONT_SIZE',
  LanguageCode: 'LANGUAGE',
  ThemeMode: 'THEME',
  MetronomeBpm: 'METRONOME',
  MetronomeVibrate: 'METRONOME',
  MetronomeSilent: 'METRONOME',
  MetronomeFootMode: 'METRONOME',
  FavoriteTopicIds: 'FAVOURITES',
  LearningCompletedStepIds: 'PROGRESS',
  PracticeLogJson: 'PRACTICE',
  SelectedModeKey: 'SELECTED_MODE',
  SelectedToneTimbre: 'TIMBRE',
  IsonInBackground: 'ISON_BACKGROUND',
  BaseShiftMoria: 'BASE_SHIFT',
  GlobalBaseShift: 'GLOBAL_BASE_SHIFT',
  RecordingsOutputFormat: 'RECORDING_FORMAT',
  AnalysisExpectedMelody: 'ANALYSIS',
  AnalysisModeKey: 'ANALYSIS',
  AnalysisStartPhthong: 'ANALYSIS',
  TrainerExercises: 'TRAINER_EXERCISES',
  TrainerLastMelody: 'TRAINER_LAST_MELODY',
  EarTrainerScoresJson: 'EAR_TRAINER_SCORES',
  EarTrainerChosenLevel: 'EAR_TRAINER_LEVEL',
  LecternPageModes: 'LECTERN_PAGES',
};

/** Every key that travels has a line; the spec fails on one that does not. */
export function itemOf(key: NativePrefKey): LearningDataItem | null {
  return ITEMS[key.id] ?? null;
}

// ---- which stored names travel, and in what form --------------------------------------------------------------

const BASE_SHIFT_PREFIX = 'mode_base_shift_moria_';
const LECTERN_PAGES_PREFIX = 'lectern_pages_';
const ANALYSIS_SUFFIXES: Readonly<Record<string, string>> = {
  AnalysisExpectedMelody: '|expected',
  AnalysisModeKey: '|mode',
  AnalysisStartPhthong: '|start',
};

/** The registry key behind [storedName] in native store [store] when the file may carry it; null otherwise. */
export function exportedKey(store: string, storedName: string): NativePrefKey | null {
  const key = NATIVE_PREF_KEYS.find((candidate) => candidate.store === store && isNameOf(candidate, storedName));
  if (!key) return null;
  switch (key.export) {
    case 'YES':
      return key;
    case 'HYMN_CONTEXTS_ONLY':
      return isHymnContext(analysisContext(storedName)) ? key : null;
    default:
      return null;
  }
}

/** Whether [storedName] is [key]'s own name, or a member of its family. */
function isNameOf(key: NativePrefKey, storedName: string): boolean {
  switch (key.id) {
    case 'BaseShiftMoria':
      return (
        storedName.startsWith(BASE_SHIFT_PREFIX) && modeFromKey(storedName.slice(BASE_SHIFT_PREFIX.length)) !== null
      );
    case 'AnalysisExpectedMelody':
    case 'AnalysisModeKey':
    case 'AnalysisStartPhthong':
      return storedName.endsWith(ANALYSIS_SUFFIXES[key.id]);
    // Named by the PDF's SHA-256, so the name itself can carry nothing else.
    case 'LecternPageModes':
      return (
        storedName.startsWith(LECTERN_PAGES_PREFIX) &&
        /^[0-9a-f]{64}$/.test(storedName.slice(LECTERN_PAGES_PREFIX.length))
      );
    default:
      return storedName === key.name;
  }
}

/** `hymn:<mode>:<code>`, as the analysis page names a hymn's settings; codes are digits. */
const HYMN_CONTEXT = /^hymn:([a-z_]+):(\d+)$/;

function analysisContext(storedName: string): string {
  const bar = storedName.lastIndexOf('|');
  return bar < 0 ? storedName : storedName.slice(0, bar);
}

function isHymnContext(context: string): boolean {
  const match = HYMN_CONTEXT.exec(context);
  return match !== null && modeFromKey(match[1]) !== null;
}

/** What the import writes for [value] under [key], or null when it refuses it: see the file's header. */
function imported(key: NativePrefKey, value: LearningValue): LearningValue | null {
  if (key.id === 'LecternPageModes') return typeof value === 'string' ? importedPages(value) : null;
  return sameValue(normalized(key, value), value) ? value : null;
}

/**
 * The value the app itself uses when it reads [value] under [key], or null when it cannot use it (the key then falls
 * back to its default, so nothing is exported for it). The native `LearningDataFile.normalized`, rule for rule.
 */
export function normalized(key: NativePrefKey, value: LearningValue): LearningValue | null {
  const text = typeof value === 'string' ? value : null;
  const int = typeof value === 'number' ? value : null;
  switch (key.id) {
    case 'FontStep':
      return int === null ? null : normalizeFontStep(int);
    case 'LanguageCode':
      return text === null ? null : normalizeLanguageCode(text);
    // A file from v1.16.0–v1.17.3 may say «system»: it stays, so the theme settles it into what the device shows,
    // exactly as for an app updated in place.
    case 'ThemeMode':
      return text === null ? null : text === LEGACY_FOLLOW_DEVICE ? text : themeModeFromStored(text);
    case 'MetronomeBpm':
      return int === null ? null : clampBpm(int);
    case 'MetronomeVibrate':
    case 'MetronomeSilent':
    case 'MetronomeFootMode':
    case 'IsonInBackground':
      return typeof value === 'boolean' ? value : null;
    // Ids the path no longer has count for nothing.
    case 'LearningCompletedStepIds':
      return value instanceof Set ? new Set([...value].filter(isLearningPathStep)) : null;
    // The registry keeps unknown topic ids on purpose: a star survives a topic briefly missing.
    case 'FavoriteTopicIds':
      return value instanceof Set ? new Set([...value].filter((id) => id.trim() !== '')) : null;
    case 'SelectedModeKey':
    case 'AnalysisModeKey':
      return modeFromKey(text)?.key ?? null;
    case 'SelectedToneTimbre':
      return text !== null && Object.hasOwn(TONE_TIMBRES, text) ? text : null;
    case 'BaseShiftMoria':
    case 'GlobalBaseShift':
      return int === null ? null : clampBaseShift(int);
    // The native `RecordingFormatOption.fromStoredValue`: blank or unknown is FLAC, MP3 is M4A, opus stays.
    case 'RecordingsOutputFormat':
      return text === null ? null : storedRecordingFormat(text);
    case 'AnalysisExpectedMelody':
      return text === null ? null : encodePhthongList(decodePhthongList(text));
    case 'AnalysisStartPhthong': {
      const phthong = decodePhthong(text);
      return phthong === null ? null : encodePhthong(phthong);
    }
    // An empty or unreadable history is not carried, so an import never replaces a history with nothing.
    case 'PracticeLogJson': {
      if (text === null) return null;
      const log = decodePracticeLog(text);
      return log.days.size > 0 ? encodePracticeLog(log) : null;
    }
    // The same for the Trainer: a melody without notes, or a list without entries, is not carried, and neither is
    // one the Trainer cannot read or a newer app wrote.
    case 'TrainerLastMelody': {
      const melody = decodeMelodyString(text);
      return melody !== null && melody.notes.length > 0 ? encodeMelodyString(melody) : null;
    }
    case 'TrainerExercises':
      return text === null ? null : ExerciseBook.normalized(text);
    // «Μάντεψε τον ήχο»: a record without an answer is not carried, like the practice history.
    case 'EarTrainerScoresJson': {
      if (text === null) return null;
      const scores = decodeEarTrainerScores(text);
      return scores.size > 0 ? encodeEarTrainerScores(scores) : null;
    }
    case 'EarTrainerChosenLevel':
      return earTrainerLevelFromKey(text)?.key ?? null;
    // The canonical text of a readable, non-empty map.
    case 'LecternPageModes': {
      if (text === null) return null;
      const pages = decodePages(text);
      return Array.isArray(pages) && pages.length > 0 ? encodePages(pages) : null;
    }
    // A key the file may not carry has no value in it.
    default:
      return null;
  }
}

function storedRecordingFormat(stored: string): string {
  if (stored.trim() === '') return DEFAULT_RECORDING_FORMAT;
  const name = RECORDING_FORMAT_NAMES.find((format) => format === stored.toUpperCase());
  if (!name) return DEFAULT_RECORDING_FORMAT;
  return name === 'MP3' ? RECORDING_REPLACEMENT : name;
}

function carriesUri(name: string, value: LearningValue): boolean {
  const strings = value instanceof Set ? [...value] : typeof value === 'string' ? [value] : [];
  return [...strings, name].some((text) => text.includes('://'));
}

/** [stored], as `Preferences` keeps a value of [type], typed; null when it is not one. */
function fromStoredString(stored: string, type: string): LearningValue | null {
  switch (type) {
    case 'INT':
    case 'LONG':
      return /^-?\d+$/.test(stored) ? integerOf(Number(stored), type) : null;
    case 'BOOLEAN':
      return stored === 'true' ? true : stored === 'false' ? false : null;
    case 'STRING_SET':
      try {
        const parsed: unknown = JSON.parse(stored);
        return stringSetOf(parsed);
      } catch {
        return null;
      }
    case 'STRING':
      return stored;
    default:
      return null;
  }
}

/** The typed value of [entry] when its declared type is [type] and its value is of that type. */
function fromJson(entry: Record<string, unknown>, type: string): LearningValue | null {
  if (entry['type'] !== type) return null;
  const raw = entry['value'];
  switch (type) {
    case 'INT':
    case 'LONG':
      return typeof raw === 'number' ? integerOf(raw, type) : null;
    case 'BOOLEAN':
      return typeof raw === 'boolean' ? raw : null;
    case 'STRING':
      return typeof raw === 'string' ? raw : null;
    case 'STRING_SET':
      return stringSetOf(raw);
    default:
      return null;
  }
}

const INT_MIN = -2_147_483_648;
const INT_MAX = 2_147_483_647;

function integerOf(value: number, type: string): number | null {
  if (!Number.isSafeInteger(value)) return null;
  return type === 'INT' && (value < INT_MIN || value > INT_MAX) ? null : value;
}

function stringSetOf(raw: unknown): ReadonlySet<string> | null {
  return Array.isArray(raw) && raw.every((item) => typeof item === 'string') ? new Set(raw as string[]) : null;
}

function sameValue(a: LearningValue | null, b: LearningValue): boolean {
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((item) => b.has(item));
  return a === b;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}
