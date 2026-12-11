import { kotlinTrim } from '../text/kotlin-text';

import type { Note } from './notes-editor-sync';

/** The version of the backup file's format, the native app's own: a file goes from either app to the other. */
export const CURRENT_SCHEMA_VERSION = 1;

/** Why a file is not imported: broken, or written by a newer app, whose user has to update and not look for another. */
export class NotesBackupError extends Error {
  constructor(readonly reason: 'invalid' | 'newer') {
    super(`notes backup: ${reason}`);
  }
}

/**
 * The notes' backup file, ported from the native `NotesBackupCodec` (ClickUp 1amndjntq9e): every file ever written
 * stays importable, so a new format adds its own branch to [decodeSnapshot] and keeps the old ones.
 */
export function encodeSnapshot(notes: readonly Note[], exportedAtEpochMs: number): string {
  const items = notes.map(({ id, title, body, createdAtEpochMs, updatedAtEpochMs }) => ({
    id,
    title,
    body,
    createdAtEpochMs,
    updatedAtEpochMs,
  }));
  return JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, exportedAtEpochMs, notes: items }, null, 2);
}

/** The notes in [json], all or nothing, newest first as the native `replaceAllNotesWithImport`. */
export function decodeSnapshot(json: string): Note[] {
  let root: unknown;
  try {
    root = JSON.parse(json.replace(/^\uFEFF/, ''));
  } catch {
    throw new NotesBackupError('invalid');
  }
  const { schemaVersion, notes } = fieldsOf(root);
  const version = numberOf(schemaVersion);
  if (version > CURRENT_SCHEMA_VERSION) throw new NotesBackupError('newer');
  if (version !== 1 || !Array.isArray(notes)) throw new NotesBackupError('invalid');
  return notes
    .map(noteOfVersion1)
    .sort(
      (a, b) =>
        b.updatedAtEpochMs - a.updatedAtEpochMs ||
        b.createdAtEpochMs - a.createdAtEpochMs ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
}

function noteOfVersion1(item: unknown): Note {
  const fields = fieldsOf(item);
  const note = {
    id: kotlinTrim(textOf(fields['id'])),
    title: textOf(fields['title']),
    body: textOf(fields['body']),
    createdAtEpochMs: numberOf(fields['createdAtEpochMs']),
    updatedAtEpochMs: numberOf(fields['updatedAtEpochMs']),
  };
  if (note.id === '' || note.createdAtEpochMs <= 0 || note.updatedAtEpochMs <= 0) throw new NotesBackupError('invalid');
  return note;
}

function fieldsOf(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new NotesBackupError('invalid');
  return value as Record<string, unknown>;
}

/** A missing text is empty, as natively; anything that is not a text makes the file invalid. */
function textOf(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new NotesBackupError('invalid');
  return value;
}

/** A whole number, else -1, which no field accepts. */
function numberOf(value: unknown): number {
  return Number.isSafeInteger(value) ? (value as number) : -1;
}

/** `notes_snapshot_yyyyMMdd_HHmmss_SSS.json`, in local time. */
export function snapshotFileName(epochMs: number): string {
  const at = new Date(epochMs);
  const digits = (value: number, length = 2): string => String(value).padStart(length, '0');
  const day = digits(at.getFullYear(), 4) + digits(at.getMonth() + 1) + digits(at.getDate());
  const time = digits(at.getHours()) + digits(at.getMinutes()) + digits(at.getSeconds());
  return `notes_snapshot_${day}_${time}_${digits(at.getMilliseconds(), 3)}.json`;
}
