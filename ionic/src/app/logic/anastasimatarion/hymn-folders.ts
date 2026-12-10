import { modeOf } from '../music/mode';
import { matchesPrefix, pickFolder } from '../recordings/recording-files';
import type { IndexedItem } from '../recordings/recordings-index';
import { kotlinTrim } from '../text/kotlin-text';

import { type Hymn, type HymnMode, modeHymns } from './catalog';

/**
 * Where a hymn's recordings live in the user's recordings folder, `Αναστασιματάριο/<mode folder>/<code> <incipit>/`,
 * ported from the native `HymnFolders.kt` (ClickUp 1amndjntq9d).
 *
 * The names are fixed Greek, whatever the app language, so a change of language never hides recordings. The mode
 * folders are `Mode.anastasimatarionFolder`, frozen byte for byte. A hymn folder is found again by its `"<code> "`
 * prefix, so a rename after the code, or a later fix of an incipit, keeps its recordings attached.
 */
export const HYMN_FOLDERS_ROOT = 'Αναστασιματάριο';

const MAX_NAME_LENGTH = 60;

/**
 * The JVM's `\s+`, ASCII whitespace only, as the fixtures have it. Android's regex engine takes Unicode spaces and
 * controls too, here and in [isForbidden]; no incipit has one (`catalog.spec.ts`), so every folder has the same name.
 */
const SPACES = /[ \t\n\v\f\r]+/g;

/** The JVM's `[\\/:*?"<>|\p{Cntrl}]`: `\p{Cntrl}` is ASCII's controls only, U+0000 … U+001F and U+007F. */
function isForbidden(char: string): boolean {
  const code = char.charCodeAt(0);
  return code < 0x20 || code === 0x7f || '\\/:*?"<>|'.includes(char);
}

/** The mode's folder; a key that names no mode is a bug, so it throws. */
export function modeFolder(modeKey: string): string {
  return modeOf(modeKey).anastasimatarionFolder;
}

export function hymnFolder(hymn: Hymn): string {
  return kotlinTrim(`${hymn.code} ${sanitizeFolderName(hymn.incipit)}`);
}

export function hymnFolderPrefix(hymn: Hymn): string {
  return `${hymn.code} `;
}

/** True when [folderName] is this hymn's folder, even renamed after its code or kept as the code alone. */
export function isHymnFolder(folderName: string | null | undefined, hymn: Hymn): boolean {
  return matchesPrefix(folderName, hymnFolderPrefix(hymn));
}

/** Every folder of [hymn] in [folders]: there can be more than one (`01` and `01 …`). */
export function foldersOf<T>(hymn: Hymn, folders: readonly T[], name: (folder: T) => string | null): T[] {
  return folders.filter((folder) => isHymnFolder(name(folder), hymn));
}

/** The folder of [folders] the next recording for [hymn] goes into, as saving picks it; null when it makes one. */
export function savingFolderOf<T>(hymn: Hymn, folders: readonly T[], name: (folder: T) => string | null): T | null {
  return pickFolder(folders, hymnFolder(hymn), hymnFolderPrefix(hymn), name);
}

/** The folders from the recordings root to the hymn's folder. */
export function pathSegments(modeKey: string, hymn: Hymn): string[] {
  return [HYMN_FOLDERS_ROOT, modeFolder(modeKey), hymnFolder(hymn)];
}

/** [pathSegments], with the hymn's folder replaced by [existingFolder], the one that already receives its recordings. */
export function displaySegments(modeKey: string, hymn: Hymn, existingFolder: string | null): string[] {
  return [HYMN_FOLDERS_ROOT, modeFolder(modeKey), existingFolder ?? hymnFolder(hymn)];
}

/** A name every document provider accepts: no path or reserved characters, at most 60 UTF-16 units. */
export function sanitizeFolderName(name: string): string {
  const allowed = Array.from(name, (char) => (isForbidden(char) ? ' ' : char)).join('');
  return kotlinTrim(allowed.replace(SPACES, ' '))
    .slice(0, MAX_NAME_LENGTH)
    .replace(/[. ]+$/, '');
}

/** What a hymn's folders hold: its recordings, and the name of the folder that receives the next one. */
export interface HymnFolderContents {
  readonly recordings: readonly IndexedItem[];
  /** Null when saving would make a new one. */
  readonly savingFolder: string | null;
}

export const NO_CONTENTS: HymnFolderContents = { recordings: [], savingFolder: null };

/**
 * The parts of [relativePath] below the mode's folder, or null outside it.
 *
 * The iPhone's file system keeps an accent apart from its letter (NFD), so the path is composed (NFC), as the names
 * here are, before it is compared.
 */
function partsBelowMode(modeKey: string, relativePath: string): string[] | null {
  const prefix = `${HYMN_FOLDERS_ROOT}/${modeFolder(modeKey)}/`;
  const path = relativePath.normalize('NFC');
  return path.startsWith(prefix) ? path.slice(prefix.length).split('/') : null;
}

/**
 * The native `HymnRecordingsRepository.countsForMode` over the recordings index: [audioPaths] are the relative paths
 * of the audio files in the recordings folder. A hymn counts the files that sit directly in each of its folders, as
 * the native listing of each folder does; hymns with none are left out.
 */
export function recordingCounts(mode: HymnMode, audioPaths: readonly string[]): Map<string, number> {
  const perFolder = new Map<string, number>();
  for (const path of audioPaths) {
    const parts = partsBelowMode(mode.key, path);
    if (parts?.length !== 2) continue;
    perFolder.set(parts[0], (perFolder.get(parts[0]) ?? 0) + 1);
  }
  const folders = [...perFolder.keys()];
  const counts = new Map<string, number>();
  for (const hymn of modeHymns(mode)) {
    const count = foldersOf(hymn, folders, (folder) => folder).reduce(
      (sum, folder) => sum + (perFolder.get(folder) ?? 0),
      0,
    );
    if (count > 0) counts.set(hymn.code, count);
  }
  return counts;
}

/**
 * The native `HymnRecordingsRepository.recordingsFor` over the recordings index: the audio files directly in every
 * folder of [hymn], newest first, and the folder the next one goes into. [items] are the folders and recordings in
 * the order the folder lists them, which is the order saving looks for a folder in.
 */
export function hymnFolderContents(modeKey: string, hymn: Hymn, items: readonly IndexedItem[]): HymnFolderContents {
  // A set: two folders whose names differ only in how they store their accents have one name here.
  const names = new Set<string>();
  const perFolder = new Map<string, IndexedItem[]>();
  for (const item of items) {
    const parts = partsBelowMode(modeKey, item.relativePath);
    if (parts === null) continue;
    if (item.isDirectory) {
      if (parts.length === 1) names.add(parts[0]);
    } else if (parts.length === 2) {
      perFolder.set(parts[0], [...(perFolder.get(parts[0]) ?? []), item]);
    }
  }
  const folders = [...names];
  return {
    recordings: foldersOf(hymn, folders, (folder) => folder)
      .flatMap((folder) => perFolder.get(folder) ?? [])
      .sort((one, other) => other.updatedTs - one.updatedTs),
    savingFolder: savingFolderOf(hymn, folders, (folder) => folder),
  };
}
