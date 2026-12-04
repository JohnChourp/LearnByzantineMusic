import { ratioForMoria } from '../../audio/tuning';
import { clampBaseShift } from '../music/base-shift';

/**
 * How the in-app player plays a recording: slower, and higher or lower, ported from the native
 * `player/PlaybackTuning.kt` (ClickUp 1amndjntq9a).
 *
 * **Speed** runs from ½× to 1× and never changes the pitch: slowed down, the phthongs must stay where
 * they are. **Shift** moves the whole recording by whole μόρια, within the «Μεταφορά βάσης» range, and its
 * factor is the app's one conversion of μόρια, [ratioForMoria]. Values are clamped, never rejected.
 * Speed and factor are 32-bit floats, as the native player takes them.
 */
export const MIN_SPEED = 0.5;
export const MAX_SPEED = 1;

export function clampSpeed(value: number): number {
  return Number.isNaN(value) ? MAX_SPEED : Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.fround(value)));
}

export class PlaybackTuning {
  constructor(
    readonly speed = 1,
    readonly shiftMoria = 0,
  ) {}

  /** The pitch factor for [shiftMoria]: 1 unshifted, above 1 higher, below 1 lower. */
  get pitchRatio(): number {
    return Math.fround(ratioForMoria(this.shiftMoria));
  }

  get isDefault(): boolean {
    return this.speed === 1 && this.shiftMoria === 0;
  }

  withSpeed(value: number): PlaybackTuning {
    return new PlaybackTuning(clampSpeed(value), this.shiftMoria);
  }

  /** The shift is whole μόρια, as the native `Int`: a slider's fraction is rounded to the nearest. */
  withShift(moria: number): PlaybackTuning {
    return new PlaybackTuning(this.speed, clampBaseShift(Number.isNaN(moria) ? 0 : Math.round(moria)));
  }
}
