import { baseNameFor } from './recording-names';

/**
 * Where a recording goes below the folder the user picked, and the sidecar that keeps it, ported from the
 * native `RecordingFiles.kt` (ClickUp 1amndjntq9a).
 *
 * A target is fixed when capture starts: the hymn sub-folders, the prefix that finds a renamed hymn
 * folder, and the label the record card shows. Empty is the picked folder itself.
 */
export interface RecordingTarget {
  readonly folderSegments: readonly string[];
  readonly folderMatchPrefix: string | null;
  readonly label: string | null;
}

export const ROOT_TARGET: RecordingTarget = { folderSegments: [], folderMatchPrefix: null, label: null };

/**
 * True when [folderName] is the folder a match [prefix] such as `"01 "` stands for: a name that starts
 * with the prefix, or the prefix alone without its trailing space (`"01"`). Saving a recording and listing
 * a hymn's recordings use this one rule.
 */
export function matchesPrefix(folderName: string | null | undefined, prefix: string): boolean {
  if (folderName == null || prefix.trim() === '') {
    return false;
  }
  return folderName === prefix.trimEnd() || folderName.startsWith(prefix);
}

/**
 * The folder of [folders] that a sub-folder [segment] resolves to: the one named exactly [segment], else
 * the first that [matchesPrefix] [prefix], in the given order; null when there is none (a new folder is
 * then created). Saving and the hymn page's «αποθηκεύονται στον φάκελο» both use it, so they name the
 * same folder.
 */
export function pickFolder<T>(
  folders: readonly T[],
  segment: string,
  prefix: string | null,
  name: (folder: T) => string | null,
): T | null {
  const exact = folders.find((folder) => name(folder) === segment);
  if (exact !== undefined) {
    return exact;
  }
  if (prefix === null) {
    return null;
  }
  return folders.find((folder) => matchesPrefix(name(folder), prefix)) ?? null;
}

/** Everything about a recording that is not audio: its target and, once it has one, its file name. */
export interface RecordingMeta {
  readonly target: RecordingTarget;
  /** `recording_yyyyMMdd_HHmmss`, given at the first save attempt and kept by every retry. */
  readonly baseName: string | null;
}

export const EMPTY_META: RecordingMeta = { target: ROOT_TARGET, baseName: null };

/** [meta] with a name from [millis], unless it has one already. */
export function namedAt(meta: RecordingMeta, millis: number): RecordingMeta {
  return meta.baseName !== null ? meta : { ...meta, baseName: baseNameFor(millis) };
}

const SIDECAR_VERSION = 1;

/** `<id>.wav` keeps its meta in `<id>.json`, beside it: the name up to its last dot, then `.json`. */
export function sidecarNameOf(wavName: string): string {
  const dot = wavName.lastIndexOf('.');
  return (dot < 0 ? wavName : wavName.substring(0, dot)) + '.json';
}

/**
 * The sidecar's text. It is a stored format: its keys (`version`, `baseName`, `folder`, `matchPrefix`,
 * `label`) are never renamed, and a recording kept by the native app reads back here.
 */
export function encodeSidecar(meta: RecordingMeta): string {
  const json: Record<string, unknown> = { version: SIDECAR_VERSION };
  if (meta.baseName !== null) json['baseName'] = meta.baseName;
  json['folder'] = [...meta.target.folderSegments];
  if (meta.target.folderMatchPrefix !== null) json['matchPrefix'] = meta.target.folderMatchPrefix;
  if (meta.target.label !== null) json['label'] = meta.target.label;
  return JSON.stringify(json);
}

/**
 * A JSON value as the native app's `optString` reads it on a phone, with the `org.json` Android ships:
 * text as it is, a JSON `null` as the text `null`, anything else as its JSON, and a missing key as
 * nothing. (The `org.json` library of the JVM unit tests reads a `null` as nothing; the phone is what
 * counts.) The native writer never writes `null`, so this matters only for a file edited by hand.
 */
export function optString(value: unknown): string {
  if (value === undefined) return '';
  if (value === null) return 'null';
  return typeof value === 'string' ? value : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function nonBlank(value: string): string | null {
  return value.trim() === '' ? null : value;
}

/**
 * The meta a sidecar holds, or null when it cannot be read. That is not an error: the audio is what
 * matters, and it then goes to the picked folder under a name taken from the file's time. Blank entries
 * are left out, as the native app leaves them out.
 */
export function decodeSidecar(text: string): RecordingMeta | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return null;
  }
  const record = json as Record<string, unknown>;
  const folder = Array.isArray(record['folder']) ? (record['folder'] as unknown[]) : [];
  return {
    target: {
      folderSegments: folder.map(optString).filter((segment) => segment.trim() !== ''),
      folderMatchPrefix: nonBlank(optString(record['matchPrefix'])),
      label: nonBlank(optString(record['label'])),
    },
    baseName: nonBlank(optString(record['baseName'])),
  };
}
