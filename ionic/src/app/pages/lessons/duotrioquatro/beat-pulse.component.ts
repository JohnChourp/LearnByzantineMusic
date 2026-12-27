import {
  ChangeDetectionStrategy,
  Component,
  type OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { IonIcon, IonRange, IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { musicalNote, pause, play } from 'ionicons/icons';

import { BeatMetronome, type BeatMetronomeRun, HapticBeatVibrator } from '../../../audio/beat-metronome';
import {
  type BeatGrouping,
  DEFAULT_METRONOME_OPTIONS,
  type MetronomeOptions,
  beatNumbers,
  chironomyPosition,
  effectiveOptions,
  showsVibrationOptions,
} from '../../../audio/metronome-beats';
import { MetronomePrefs } from '../../../audio/metronome-prefs';
import { DEFAULT_BPM, MAX_BPM, MIN_BPM, clampBpm } from '../../../audio/metronome-schedule';
import { AgogiLineComponent } from '../../../lessons/agogi-line.component';

/** The hand's drawing: a 56 px box, its circle 8 px inside the edge. */
const HAND_SIZE = 56;
const HAND_RADIUS = HAND_SIZE / 2 - 8;

/**
 * The metronome of one grouping, ported from the native `BeatPulse` (ClickUp 1amndjntq9b): the χρόνοι as cells between
 * two crimson measure bars, lit 1 → N and round again; a hand (χειρονομία) that circles once per grouping and reaches
 * the bottom on the θέση; a click, and a vibration strong on the θέση and light on the άρσεις; «Σιωπηλά» drops the
 * click and «Πόδι» marks only the θέσεις. The click, the vibration, the hand and the highlight all follow one run.
 *
 * The screen stays on while it plays, and it stops when the page leaves the screen: nothing ticks or buzzes in the
 * background.
 */
@Component({
  selector: 'app-beat-pulse',
  standalone: true,
  imports: [AgogiLineComponent, IonIcon, IonRange, IonToggle, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './beat-pulse.component.html',
  styleUrl: './beat-pulse.component.scss',
})
export class BeatPulseComponent implements OnDestroy {
  readonly grouping = input.required<BeatGrouping>();

  private readonly metronome = inject(BeatMetronome);
  private readonly prefs = inject(MetronomePrefs);
  readonly vibrator = new HapticBeatVibrator();

  readonly minBpm = MIN_BPM;
  readonly maxBpm = MAX_BPM;
  readonly playing = signal(false);
  readonly bpm = signal(DEFAULT_BPM);
  readonly activeBeat = signal(1);
  readonly options = signal<MetronomeOptions>(DEFAULT_METRONOME_OPTIONS);
  /** Whether the device has a vibrator: absent until it answers, so a stored «Σιωπηλά» never mutes it meanwhile. */
  readonly canVibrate = signal(false);
  readonly effective = computed(() => effectiveOptions(this.options(), this.canVibrate()));
  readonly beats = computed(() => beatNumbers(this.grouping()));
  readonly phase = signal(0);

  /** The hand's marks: the θέση at the bottom, then one for each άρση round the circle. */
  readonly marks = computed(() =>
    Array.from({ length: this.grouping().beats }, (_, k) => ({
      ...this.at(k / this.grouping().beats),
      thesis: k === 0,
    })),
  );
  readonly hand = computed(() => this.at(this.phase()));

  /** The stored switches, read once; [choose] waits for them so a quick first tap keeps the other two. */
  private readonly saved = this.prefs.savedOptions().then(
    (options) => this.options.set(options),
    () => undefined,
  );
  private tempoMoved = false;
  private run?: BeatMetronomeRun;
  private session = 0;
  private frame = 0;
  private wakeLock?: { release(): Promise<void> };

  private readonly visibilityChanged = (): void => {
    if (document.visibilityState === 'hidden') this.stop();
  };

  constructor() {
    addIcons({ musicalNote, pause, play });
    document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.vibrator.detect().then(() => this.canVibrate.set(showsVibrationOptions(this.vibrator)));
    // A tempo the learner already moved is not taken back by a late read.
    void this.prefs.savedBpm().then((bpm) => {
      if (!this.tempoMoved) this.bpm.set(bpm);
    });

    // The highlighted beat goes back to the θέση whenever the grouping changes.
    effect(() => {
      this.grouping();
      untracked(() => this.activeBeat.set(1));
    });
    // A new run whenever it starts, the grouping changes or the tempo moves, as the native LaunchedEffect.
    effect(() => {
      const playing = this.playing();
      const beats = this.grouping().beats;
      const bpm = this.bpm();
      untracked(() => void this.restart(playing, beats, bpm));
    });
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.stop();
  }

  toggle(): void {
    this.playing.update((playing) => !playing);
  }

  /**
   * Stops it, as leaving the page does: the run ends here and now, its queued clicks cut, not when the effects next
   * run (in a hidden page that can be a second away, with the phone buzzing in a pocket).
   */
  stop(): void {
    this.session++;
    this.endRun();
    this.playing.set(false);
  }

  /** A tap on a cell stops the metronome and lights that χρόνος; no queued beat can light another after it. */
  pick(beat: number): void {
    this.stop();
    this.activeBeat.set(beat);
  }

  moveTempo(value: unknown): void {
    this.tempoMoved = true;
    this.bpm.set(clampBpm(Number(value)));
  }

  saveTempo(): void {
    void this.prefs.saveBpm(this.bpm());
  }

  choose(change: Partial<MetronomeOptions>): void {
    void this.saved.then(() => {
      const options = { ...this.options(), ...change };
      this.options.set(options);
      void this.prefs.saveOptions(options);
    });
  }

  private at(phase: number): { x: number; y: number } {
    const { x, y } = chironomyPosition(phase);
    return { x: HAND_SIZE / 2 + HAND_RADIUS * x, y: HAND_SIZE / 2 + HAND_RADIUS * y };
  }

  private async restart(playing: boolean, beats: number, bpm: number): Promise<void> {
    const token = ++this.session;
    this.endRun();
    if (!playing) return;
    let run: BeatMetronomeRun;
    try {
      run = await this.metronome.run(
        bpm,
        beats,
        () => this.effective(),
        this.vibrator,
        (event) => this.activeBeat.set(event.beatInGrouping),
      );
    } catch {
      // No audio context: the pulse cannot run here.
      if (token === this.session) this.playing.set(false);
      return;
    }
    if (token !== this.session) {
      run.end();
      return;
    }
    this.run = run;
    this.keepAwake();
    const follow = (): void => {
      if (this.run !== run) return;
      this.phase.set(run.handPhase());
      this.frame = requestAnimationFrame(follow);
    };
    this.frame = requestAnimationFrame(follow);
  }

  private endRun(): void {
    this.run?.end();
    this.run = undefined;
    cancelAnimationFrame(this.frame);
    // At rest the hand waits on the θέση.
    this.phase.set(0);
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = undefined;
  }

  /** On a stand nobody touches the phone, so the screen must not sleep while it plays. */
  private keepAwake(): void {
    const wakeLock = (navigator as { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } })
      .wakeLock;
    const run = this.run;
    void wakeLock
      ?.request('screen')
      .then((lock) => {
        if (this.run === run) this.wakeLock = lock;
        else void lock.release();
      })
      .catch(() => undefined);
  }
}
