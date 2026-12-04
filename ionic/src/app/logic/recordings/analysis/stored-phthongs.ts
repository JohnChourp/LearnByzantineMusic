import { PHTHONG_NAMES, type PhthongName } from '../../music/phthong';

/**
 * How the recording analysis stores φθόγγοι, ported from the native `analysis/StoredPhthongs.kt` (ClickUp
 * 1amndjntq9a). The stored form is the constant name, `KE`, and a melody is the names joined with
 * commas, `NI,PA,VOU`. It is already on users' devices, so it is frozen: an unknown token is dropped on
 * read, and tokens are matched exactly, with no trimming or case folding.
 */
export function encodePhthongList(phthongs: readonly PhthongName[]): string {
  return phthongs.join(',');
}

/** Null (nothing stored) is an empty melody; unknown tokens are dropped. */
export function decodePhthongList(stored: string | null | undefined): PhthongName[] {
  if (stored == null) return [];
  return stored.split(',').flatMap((token) => {
    const phthong = decodePhthong(token);
    return phthong === null ? [] : [phthong];
  });
}

export function encodePhthong(phthong: PhthongName): string {
  return phthong;
}

export function decodePhthong(stored: string | null | undefined): PhthongName | null {
  return PHTHONG_NAMES.find((name) => name === stored) ?? null;
}
