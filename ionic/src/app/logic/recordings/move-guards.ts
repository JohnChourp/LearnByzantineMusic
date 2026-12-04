/**
 * Whether the manager may move an entry, ported from the checks of the native
 * `RecordingsRepository.moveEntry` (ClickUp 1amndjntq9a). Paths are relative to the recordings folder,
 * with `/` between folders; the root is the empty path.
 */
export type ManagerEntryType = 'FOLDER' | 'AUDIO_FILE';

export type MoveCheck =
  /** Allowed. */
  | 'ALLOWED'
  /** Already there: nothing to do. */
  | 'SAME_PARENT'
  /** A folder into itself or a folder inside it. */
  | 'BLOCKED_SELF_OR_DESCENDANT';

export interface MoveSource {
  readonly type: ManagerEntryType;
  readonly parentUri: string;
  readonly relativePath: string;
}

export interface MoveTarget {
  readonly uri: string;
  readonly relativePath: string;
}

export function checkMove(source: MoveSource, target: MoveTarget): MoveCheck {
  if (source.parentUri === target.uri) {
    return 'SAME_PARENT';
  }
  if (
    source.type === 'FOLDER' &&
    target.relativePath.trim() !== '' &&
    (target.relativePath === source.relativePath || target.relativePath.startsWith(`${source.relativePath}/`))
  ) {
    return 'BLOCKED_SELF_OR_DESCENDANT';
  }
  return 'ALLOWED';
}
