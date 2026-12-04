import type { RecorderState } from '../audio/native/recorder';

import { eventStatus, formatElapsed, isActive, isCapturing, pendingCaption, sessionStatus } from './recordings-view';

function state(overrides: Partial<RecorderState>): RecorderState {
  return { phase: 'IDLE', elapsedMs: 0, running: false, target: null, lastEvent: null, pending: [], ...overrides };
}

/** The native `RecordingsActivity.renderSession`, `RecordingEventText.status` and `formatElapsed`. */
describe('the recordings page texts', () => {
  it('shows the timer as minutes and seconds, minutes uncapped', () => {
    expect([0, 999, 1_000, 61_500, 3_599_999, 6_000_000, -5].map(formatElapsed)).toEqual([
      '00:00',
      '00:00',
      '00:01',
      '01:01',
      '59:59',
      '100:00',
      '00:00',
    ]);
  });

  it('says how a save ended', () => {
    expect(eventStatus({ kind: 'saved', fileName: 'a.flac', fellBackFrom: null })).toEqual({
      key: 'recordings_status_saved_template',
      args: ['a.flac'],
    });
    expect(eventStatus({ kind: 'saved', fileName: 'a.wav', fellBackFrom: 'FLAC' })).toEqual({
      key: 'recordings_saved_as_wav_template',
      args: ['FLAC', 'a.wav'],
    });
    expect(eventStatus({ kind: 'keptInApp', name: 'x' }).key).toBe('recordings_kept_in_app');
    expect(eventStatus({ kind: 'saveFailed' }).key).toBe('recordings_error_save');
    expect(eventStatus({ kind: 'startFailed' }).key).toBe('recordings_error_start');
  });

  it('shows the phase while recording, an error always, and a save only when the page saw it', () => {
    expect(sessionStatus(state({ phase: 'RECORDING' }), false)?.key).toBe('recordings_status_recording');
    expect(sessionStatus(state({ phase: 'PAUSED' }), false)?.key).toBe('recordings_status_paused');
    expect(sessionStatus(state({ phase: 'SAVING' }), false)?.key).toBe('recordings_status_saving');
    expect(sessionStatus(state({ phase: 'ERROR', lastEvent: { kind: 'saveFailed' } }), false)?.key).toBe(
      'recordings_error_save',
    );
    expect(sessionStatus(state({ phase: 'ERROR' }), true)).toBeNull();
    const saved = state({ lastEvent: { kind: 'saved', fileName: 'a.flac', fellBackFrom: null } });
    expect(sessionStatus(saved, false)).toBeNull();
    expect(sessionStatus(saved, true)?.key).toBe('recordings_status_saved_template');
    expect(sessionStatus(state({}), true)).toBeNull();
  });

  it('knows which phases hold the microphone', () => {
    expect(['IDLE', 'RECORDING', 'PAUSED', 'SAVING', 'ERROR'].map((phase) => isCapturing(phase as never))).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
    expect(['IDLE', 'RECORDING', 'PAUSED', 'SAVING', 'ERROR'].map((phase) => isActive(phase as never))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });

  it('captions a pending recording with its length and hymn', () => {
    expect(pendingCaption(65_000, 'Δόξα')).toBe('01:05 · Δόξα');
    expect(pendingCaption(65_000, null)).toBe('01:05');
    expect(pendingCaption(65_000, '')).toBe('01:05');
  });
});
