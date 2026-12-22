import { Injectable, NgZone, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

import { AudioPocEngine } from './audio-poc-engine';
import {
  type BeatEvent,
  type BeatStrength,
  type BeatVibrator,
  type MetronomeOptions,
  beatEvent,
  chironomyPhase,
  performBeat,
} from './metronome-beats';
import { beatsDue } from './metronome-schedule';
import { DeviceVibrator } from './native/device-vibrator';

/**
 * The metronome's vibration (ClickUp 1amndjntq9b): a strong pulse on the θέση and a light one on the άρσεις. On Android
 * it is the native app's own pulse (`DeviceVibrator.pulse`, PR 9); on the iPhone, which the native app never had,
 * `@capacitor/haptics`' heavy and light impacts.
 *
 * Whether there is anything to feel is asked, not assumed, as the native `DeviceBeatVibrator` does: an Android tablet
 * or an iPad has no vibrator, and there «Σιωπηλά» would leave a metronome that neither sounds nor vibrates. Until
 * [detect] answers it counts as absent, the safe side.
 */
export class HapticBeatVibrator implements BeatVibrator {
  available = false;

  constructor(
    private readonly hasVibrator: () => Promise<boolean> = deviceHasVibrator,
    private readonly android = Capacitor.getPlatform() === 'android',
    private readonly nativePulse = (strong: boolean) => DeviceVibrator.pulse({ strong }),
  ) {}

  /** Asks the device once; a failed question counts as no vibrator. */
  async detect(): Promise<boolean> {
    this.available = await this.hasVibrator().catch(() => false);
    return this.available;
  }

  pulse(strength: BeatStrength): void {
    // A failed pulse is a missed beat, never a broken lesson.
    if (this.android) {
      void this.nativePulse(strength === 'STRONG').catch(() => undefined);
      return;
    }
    void Haptics.impact({ style: strength === 'STRONG' ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(
      () => undefined,
    );
  }
}

/** The app's own `DeviceVibrator` plugin on a phone; in a browser, whether the page may vibrate at all. */
async function deviceHasVibrator(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) return (await DeviceVibrator.hasVibrator()).value;
  return typeof globalThis.navigator?.vibrate === 'function';
}

/**
 * One playing run of the «Δίσημος, Τρίσημος, Τετράσημος» metronome, on the AudioContext clock as the audio gate decided
 * (ClickUp 1amndjntq93): a timer wakes every [TICK_MS] and queues the clicks of the next [LOOK_AHEAD_S] at their
 * absolute times, so a late timer only shrinks the lead and never moves a click. The highlight and the vibration of a
 * beat fire at its own time from the same event, and the hand reads the same start, so nothing drifts apart.
 */
export class BeatMetronomeRun {
  /** Longer than the PoC's 0.1 s, as the gate measured: a busy WebView's timer must never starve a click. */
  static readonly LOOK_AHEAD_S = 0.3;
  static readonly TICK_MS = 25;

  readonly start: number;
  private next = 0;
  private interval?: ReturnType<typeof setInterval>;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private sources = new Set<AudioBufferSourceNode>();

  constructor(
    private readonly engine: AudioPocEngine,
    private readonly context: AudioContext,
    private readonly zone: NgZone,
    readonly bpm: number,
    readonly beats: number,
    /** Read as each beat is queued, so a switch takes effect within the look-ahead, not on a restart. */
    private readonly options: () => MetronomeOptions,
    private readonly vibrator: BeatVibrator,
    private readonly onBeat: (event: BeatEvent) => void,
  ) {
    this.start = context.currentTime + 0.1;
    this.tick();
    this.interval = setInterval(() => this.tick(), BeatMetronomeRun.TICK_MS);
  }

  /** Where the hand is now: 0, its lowest point, on every θέση. */
  handPhase(): number {
    return chironomyPhase(this.context.currentTime - this.start, this.bpm, this.beats);
  }

  /** Stops at once: queued clicks are cut and no highlight or pulse comes after it. */
  end(): void {
    clearInterval(this.interval);
    this.interval = undefined;
    this.timers.forEach((timer) => clearTimeout(timer));
    this.timers.clear();
    this.sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Already played.
      }
    });
    this.sources.clear();
  }

  private tick(): void {
    // With «Σιωπηλά» no click is queued, yet the beats count on the context clock: it must not pause.
    this.engine.keepAwake();
    const now = this.context.currentTime;
    for (const index of beatsDue(this.start, this.bpm, this.next, now, BeatMetronomeRun.LOOK_AHEAD_S)) {
      const event = beatEvent(this.start, this.bpm, this.beats, index, this.options());
      this.next = index + 1;
      const delayMs = Math.max(0, (event.at - this.context.currentTime) * 1000);
      performBeat(
        event,
        (thesis) => {
          const source = this.engine.scheduleClick(event.at, thesis);
          if (source) {
            this.sources.add(source);
            source.onended = () => this.sources.delete(source);
          }
        },
        {
          available: this.vibrator.available,
          pulse: (strength) => this.later(delayMs, () => this.vibrator.pulse(strength)),
        },
      );
      this.later(delayMs, () => this.zone.run(() => this.onBeat(event)));
    }
  }

  private later(delayMs: number, action: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      action();
    }, delayMs);
    this.timers.add(timer);
  }
}

/** Starts runs on the app's one AudioContext. */
@Injectable({ providedIn: 'root' })
export class BeatMetronome {
  private readonly engine = inject(AudioPocEngine);
  private readonly zone = inject(NgZone);

  async run(
    bpm: number,
    beats: number,
    options: () => MetronomeOptions,
    vibrator: BeatVibrator,
    onBeat: (event: BeatEvent) => void,
  ): Promise<BeatMetronomeRun> {
    const context = await this.engine.ensureStarted();
    return new BeatMetronomeRun(this.engine, context, this.zone, bpm, beats, options, vibrator, onBeat);
  }
}
