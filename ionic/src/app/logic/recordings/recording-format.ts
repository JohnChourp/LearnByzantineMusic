/**
 * The audio formats, ported from the native `RecordingFormatOption` (ClickUp 1amndjntq9a). Every one is
 * **recognised**, for listing, sharing and playing files already in the user's folders; FLAC, WAV, AAC and
 * M4A can be **recorded**, on Android and iPhone alike.
 *
 * Decision 3 of subtask 00: MP3 and opus are not recorded. A stored choice of either records as M4A, as
 * the native app does below Android 10, and an unknown or blank one records as FLAC. The stored value is
 * the format's name (`FLAC`, `M4A`, …), the same key the native app wrote.
 */
export const RECORDING_FORMAT_NAMES = ['FLAC', 'MP3', 'WAV', 'AAC', 'M4A', 'OPUS'] as const;
export type RecordingFormatName = (typeof RECORDING_FORMAT_NAMES)[number];

export interface RecordingFormat {
  readonly name: RecordingFormatName;
  readonly extension: string;
  readonly mimeType: string;
  /** Whether the app records to it; the others are only recognised. */
  readonly recordable: boolean;
  /** The i18n keys of its name and description on the recordings page. */
  readonly labelKey: string;
  readonly descriptionKey: string;
}

function format(name: RecordingFormatName, extension: string, mimeType: string, recordable: boolean): RecordingFormat {
  return {
    name,
    extension,
    mimeType,
    recordable,
    labelKey: `recordings_format_${extension}`,
    descriptionKey: `recordings_format_${extension}_description`,
  };
}

/** In the native order, which is also the order the page lists them in. */
export const RECORDING_FORMATS: readonly RecordingFormat[] = [
  format('FLAC', 'flac', 'audio/flac', true),
  format('MP3', 'mp3', 'audio/mpeg', false),
  format('WAV', 'wav', 'audio/wav', true),
  format('AAC', 'aac', 'audio/aac', true),
  format('M4A', 'm4a', 'audio/mp4', true),
  format('OPUS', 'opus', 'audio/ogg', false),
];

export const DEFAULT_RECORDING_FORMAT: RecordingFormatName = 'FLAC';
/** What a stored format the app no longer records to is recorded as. */
export const RECORDING_REPLACEMENT: RecordingFormatName = 'M4A';

export function recordingFormat(name: RecordingFormatName): RecordingFormat {
  return RECORDING_FORMATS.find((entry) => entry.name === name)!;
}

/** The formats the recordings page offers, in display order. */
export function recordableFormats(): RecordingFormat[] {
  return RECORDING_FORMATS.filter((entry) => entry.recordable);
}

/** The stored choice as a format to record to: blank or unknown is FLAC, MP3 and opus are M4A. */
export function formatForRecording(stored: string | null | undefined): RecordingFormat {
  if (stored == null || stored.trim() === '') {
    return recordingFormat(DEFAULT_RECORDING_FORMAT);
  }
  const chosen = RECORDING_FORMATS.find((entry) => entry.name === stored.toUpperCase());
  if (!chosen) {
    return recordingFormat(DEFAULT_RECORDING_FORMAT);
  }
  return chosen.recordable ? chosen : recordingFormat(RECORDING_REPLACEMENT);
}

/** The text after the last dot, trimmed and lower-cased; empty without a dot (Kotlin's `substringAfterLast`). */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0
    ? ''
    : fileName
        .substring(dot + 1)
        .trim()
        .toLowerCase();
}

/** The format a file name's extension names, or null. */
export function formatOfFileName(fileName: string | null | undefined): RecordingFormat | null {
  if (fileName == null) {
    return null;
  }
  const extension = extensionOf(fileName);
  return RECORDING_FORMATS.find((entry) => entry.extension === extension) ?? null;
}

export function supportsFileName(fileName: string | null | undefined): boolean {
  return formatOfFileName(fileName) !== null;
}

export function mimeTypeOfFileName(fileName: string | null | undefined): string | null {
  return formatOfFileName(fileName)?.mimeType ?? null;
}
