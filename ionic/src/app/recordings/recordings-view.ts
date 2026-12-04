import type { RecorderEvent, RecorderPhase, RecorderState } from '../audio/native/recorder';

/**
 * What the recordings page says about the session, ported from the native `RecordingsActivity.renderSession`,
 * `RecordingEventText.status` and `RecordingsScreen` (ClickUp 1amndjntq9a). Each text is an i18n key with its
 * arguments, translated by the page.
 */
export interface StatusText {
  key: string;
  args: string[];
}

/** `formatElapsed`: whole minutes and seconds, `%02d:%02d`, minutes uncapped. */
export function formatElapsed(elapsedMs: number): string {
  const totalSeconds = Math.floor(Math.max(0, elapsedMs) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** `RecordingEventText.status`. */
export function eventStatus(event: RecorderEvent): StatusText {
  switch (event.kind) {
    case 'saved':
      return event.fellBackFrom === null
        ? { key: 'recordings_status_saved_template', args: [event.fileName] }
        : { key: 'recordings_saved_as_wav_template', args: [event.fellBackFrom, event.fileName] };
    case 'keptInApp':
      return { key: 'recordings_kept_in_app', args: [] };
    case 'saveFailed':
      return { key: 'recordings_error_save', args: [] };
    case 'startFailed':
      return { key: 'recordings_error_start', args: [] };
  }
}

/**
 * The status line: a recording in progress shows its phase, an error what went wrong, and a finished save its
 * outcome only when this page saw it happen ([sawItHappen]), so an old «saved» does not greet the next visit.
 * Null: the page's own line stays (ready, or choose a folder first).
 */
export function sessionStatus(state: RecorderState, sawItHappen: boolean): StatusText | null {
  switch (state.phase) {
    case 'RECORDING':
      return { key: 'recordings_status_recording', args: [] };
    case 'PAUSED':
      return { key: 'recordings_status_paused', args: [] };
    case 'SAVING':
      return { key: 'recordings_status_saving', args: [] };
    case 'ERROR':
      return state.lastEvent === null ? null : eventStatus(state.lastEvent);
    case 'IDLE':
      return state.lastEvent === null || !sawItHappen ? null : eventStatus(state.lastEvent);
  }
}

/** Recording or paused: the recording can be paused, resumed, stopped or discarded. */
export function isCapturing(phase: RecorderPhase): boolean {
  return phase === 'RECORDING' || phase === 'PAUSED';
}

/** Capturing or saving: a new recording cannot start, and the folder and format stay as they are. */
export function isActive(phase: RecorderPhase): boolean {
  return isCapturing(phase) || phase === 'SAVING';
}

/** The pending row's caption: duration, then the hymn it was for (`RecordingsScreen`). */
export function pendingCaption(durationMs: number, label: string | null): string {
  return [formatElapsed(durationMs), label].filter((part) => part !== null && part !== '').join(' · ');
}
