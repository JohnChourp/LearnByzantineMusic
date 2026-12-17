import { Component, type OnDestroy, type OnInit, computed, inject, input, signal } from '@angular/core';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonProgressBar,
  IonTitle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack, backspaceOutline } from 'ionicons/icons';

import { pluralKey, pluralParams } from '../../i18n/transloco';
import { CHROAI, type ChroaName, chroaFits } from '../../logic/modes/chroai';
import { scaleOf } from '../../logic/modes/scales';
import { IN_TUNE_MORIA } from '../../logic/music/intonation-profile';
import { MODES, type Mode } from '../../logic/music/mode';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, type PhthongName } from '../../logic/music/phthong';
import {
  decodeAnalysisChroa,
  recordingContextKey,
  resolveAnalysisMode,
} from '../../logic/recordings/analysis/analysis-settings';
import {
  INITIAL_ANALYSIS_STATE,
  type AnalysisState,
  withExpected,
  withNotes,
} from '../../logic/recordings/analysis/analysis-state';
import {
  type ExerciseChoice,
  type ExercisePicker,
  exercisePicker,
} from '../../logic/recordings/analysis/exercise-templates';
import { defaultStartPhthong, positionsForMode } from '../../logic/recordings/analysis/mode-scale-positions';
import { calibrate, phthongAt, segment } from '../../logic/recordings/analysis/phthong-segmenter';
import type { AlignmentStep, MelodyComparison } from '../../logic/recordings/analysis/sequence-aligner';
import { ExerciseBook } from '../../logic/trainer/exercise-book';
import { AnalysisSettingsStore } from '../../recordings/analysis/analysis-settings-store';
import { PitchDiagramComponent } from '../../recordings/analysis/pitch-diagram';
import { AnalysisAborted, RecordingAnalyzer } from '../../recordings/analysis/recording-analyzer';

/** One chip of the comparison: its text and its colours. */
export interface StepChip {
  text: string;
  tone: 'match' | 'wrong' | 'missing' | 'extra';
}

/** [chroa] when it fits [mode]'s scale, else none: a stored Σπάθη cannot reach Πλ. Β΄. */
export function fittingChroa(mode: Mode, chroa: ChroaName | null): ChroaName | null {
  const definition = CHROAI.find((it) => it.name === chroa);
  return definition && chroaFits(scaleOf(mode), definition) ? definition.name : null;
}

/** m:ss, as the native screen's `formatDuration`. */
export function analysisClock(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * «Ανάλυση φθόγγων» for one saved recording, ported from the native `RecordingAnalysisActivity` and its screen
 * (ClickUp 1amndjntq9a, PR 4b): which φθόγγοι were sung, in which order and how in tune, a pitch-over-time diagram,
 * and how correct it was against a melody typed or taken from «Οι ασκήσεις μου».
 *
 * Flow: the native decoder (a mono WAV) → the pitch track, in a Web Worker, once per recording → the notes on the
 * chosen mode's scale, calibrated on the starting φθόγγος → the comparison. Changing the mode or the starting
 * φθόγγος only finds the notes again; changing the expected melody only compares again.
 *
 * The route's `uri`, `rootUri` and `name` say which recording; `context` which settings it shares (a hymn's, or its
 * own by default) and `mode` the mode to open on when none is stored (a hymn's).
 */
@Component({
  selector: 'app-recording-analysis',
  templateUrl: 'recording-analysis.page.html',
  styleUrl: 'recording-analysis.page.scss',
  imports: [
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonTitle,
    IonContent,
    IonModal,
    IonProgressBar,
    TranslocoPipe,
    PitchDiagramComponent,
  ],
})
export class RecordingAnalysisPage implements OnInit, OnDestroy {
  readonly uri = input<string>();
  readonly rootUri = input<string>();
  readonly name = input<string>();
  readonly context = input<string>();
  readonly mode = input<string>();
  /** «Από τις ασκήσεις μου» open: a dialog with the list, or why there is none, as natively (`ExercisePickerDialog`). */
  readonly exercises = signal<ExercisePicker | null>(null);

  private readonly analyzer = inject(RecordingAnalyzer);
  private readonly settings = inject(AnalysisSettingsStore);
  private readonly alerts = inject(AlertController);
  private readonly transloco = inject(TranslocoService);
  private readonly nav = inject(NavController);

  readonly modes = MODES;
  readonly phthongs = PHTHONG_NAMES;
  readonly display = PHTHONG_DISPLAY;
  readonly inTuneMoria = Math.round(IN_TUNE_MORIA);
  readonly clock = analysisClock;

  readonly state = signal<AnalysisState>(INITIAL_ANALYSIS_STATE);
  readonly positions = computed(() => positionsForMode(this.state().mode, this.state().chroa));
  /** «Χρόα» (ClickUp 1amndjnu39m): the three χρόες, and whether each fits the chosen mode, as on the 8 Ήχοι page. */
  readonly chroaOptions = computed(() =>
    CHROAI.map((chroa) => ({ chroa, fits: chroaFits(scaleOf(this.state().mode), chroa) })),
  );
  readonly inTune = computed(() => this.state().notes.filter((note) => note.isInTune).length);
  readonly steps = computed(() => {
    const comparison = this.state().comparison;
    return comparison === null ? [] : comparison.alignment.steps.map((step) => this.chip(comparison, step));
  });

  private contextKey = '';
  private run: AbortController | null = null;
  private destroyed = false;
  /**
   * Whether the stored settings are on the page. Until then a choice is ignored: the settings read would overwrite
   * it on screen after it had been saved.
   */
  private loaded = false;

  constructor() {
    addIcons({ arrowBack, backspaceOutline });
  }

  async ngOnInit(): Promise<void> {
    const uri = this.uri();
    if (!uri) {
      this.back();
      return;
    }
    this.contextKey = this.context() || recordingContextKey(uri);
    const [[storedMode, storedStart, expected], storedChroa] = await Promise.all([
      Promise.all([
        this.settings.modeKey(this.contextKey),
        this.settings.startPhthong(this.contextKey),
        this.settings.expected(this.contextKey),
      ]).catch(() => [null, null, []] as const),
      // Read on its own: a χρόα that cannot be read costs only the χρόα.
      this.settings.chroa(this.contextKey).catch(() => null),
    ]);
    // Left while the settings were read: nothing is decoded for a page that is gone.
    if (this.destroyed) return;
    const mode = resolveAnalysisMode(storedMode, this.mode());
    this.state.update((it) =>
      withExpected(
        {
          ...it,
          recordingName: this.name() ?? '',
          mode,
          startPhthong: storedStart ?? defaultStartPhthong(mode),
          chroa: fittingChroa(mode, decodeAnalysisChroa(storedChroa, mode.key)),
        },
        expected,
      ),
    );
    this.loaded = true;
    await this.analyze();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.run?.abort();
  }

  back(): void {
    void this.nav.back();
  }

  retry(): void {
    void this.analyze();
  }

  label(degree: number): string {
    return phthongAt(degree).label;
  }

  percent(fraction: number): number {
    return Math.round(fraction * 100);
  }

  modeName(mode: Mode): string {
    return `mode_${mode.key}`;
  }

  selectMode(mode: Mode): void {
    if (!this.loaded || mode.key === this.state().mode.key) return;
    // A new mode starts without a χρόα, as it starts on its own martyria.
    this.state.update((it) => ({ ...it, mode, startPhthong: defaultStartPhthong(mode), chroa: null }));
    this.saveScale();
    this.recompute();
  }

  selectChroa(chroa: ChroaName | null): void {
    if (!this.loaded || chroa === this.state().chroa || fittingChroa(this.state().mode, chroa) !== chroa) return;
    this.state.update((it) => ({ ...it, chroa }));
    this.saveScale();
    this.recompute();
  }

  selectStart(phthong: PhthongName): void {
    if (!this.loaded) return;
    this.state.update((it) => ({ ...it, startPhthong: phthong }));
    this.saveScale();
    this.recompute();
  }

  addExpected(phthong: PhthongName): void {
    this.updateExpected([...this.state().expected, phthong]);
  }

  removeLastExpected(): void {
    this.updateExpected(this.state().expected.slice(0, -1));
  }

  clearExpected(): void {
    this.updateExpected([]);
  }

  /** «Από τις ασκήσεις μου», read afresh: the Trainer may have changed them since this page opened. */
  async openExercises(): Promise<void> {
    this.exercises.set(exercisePicker(await this.settings.exercises().catch(() => ExerciseBook.EMPTY)));
  }

  /** The dialog's choice; it closes first, so the «replace?» question is not under it. */
  async useExercise(choice: ExerciseChoice): Promise<void> {
    this.exercises.set(null);
    if (await this.mayReplaceWith(choice)) this.updateExpected(choice.phthongs);
  }

  /** A melody already entered is replaced only after a yes, as «Άνοιγμα» asks first in the Melody Trainer. */
  private async mayReplaceWith(choice: ExerciseChoice): Promise<boolean> {
    if (this.state().expected.length === 0) return true;
    const alert = await this.alerts.create({
      message: this.text('analysis_exercise_replace', choice.phthongs.length, choice.name),
      buttons: [
        { text: this.text('melody_trainer_exercise_cancel'), role: 'cancel' },
        { text: this.text('analysis_exercise_replace_confirm'), role: 'confirm' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  private async analyze(): Promise<void> {
    const uri = this.uri();
    if (!uri || this.destroyed) return;
    this.run?.abort();
    const run = new AbortController();
    this.run = run;
    this.state.update((it) => ({ ...it, status: 'DECODING', progress: 0 }));
    try {
      const track = await this.analyzer.track(
        { rootUri: this.rootUri() ?? '', uri, name: this.name() ?? '' },
        (progress) => {
          if (this.run === run) this.state.update((it) => ({ ...it, status: 'ANALYZING', progress }));
        },
        run.signal,
      );
      if (this.run !== run || this.destroyed) return;
      this.state.update((it) => ({ ...it, track }));
      this.recompute();
    } catch (error) {
      if (error instanceof AnalysisAborted || this.run !== run || this.destroyed) return;
      console.error('The recording could not be analysed.', error);
      this.state.update((it) => ({ ...it, status: 'FAILED' }));
    }
  }

  /** The notes on the current scale, then the comparison with the melody as it is now. */
  private recompute(): void {
    const state = this.state();
    const track = state.track;
    if (track === null) return;
    const positions = positionsForMode(state.mode, state.chroa);
    const niHz = calibrate(track, positions, state.startPhthong);
    const notes = niHz === null ? [] : segment(track, niHz, positions);
    this.state.update((it) => withNotes(it, niHz, notes));
  }

  private updateExpected(expected: readonly PhthongName[]): void {
    if (!this.loaded) return;
    this.state.update((it) => withExpected(it, expected));
    void this.settings.saveExpected(this.contextKey, expected).catch(() => undefined);
  }

  private saveScale(): void {
    const { mode, startPhthong, chroa } = this.state();
    void this.settings.saveScale(this.contextKey, mode.key, startPhthong, chroa).catch(() => undefined);
  }

  private chip(comparison: MelodyComparison, step: AlignmentStep): StepChip {
    const expected = (index: number) => PHTHONG_DISPLAY[comparison.expected[index]].displayName;
    const sungLabel = (index: number) => phthongAt(comparison.notes[index].degree).label;
    const at = (index: number) => analysisClock(comparison.notes[index].startMs);
    switch (step.kind) {
      case 'Match':
        return { tone: 'match', text: this.text('analysis_step_match', expected(step.expected), at(step.sung)) };
      case 'Substitution': {
        const off = comparison.stepsOff(step);
        const steps = this.transloco.translate(
          pluralKey(off >= 0 ? 'analysis_steps_up' : 'analysis_steps_down', Math.abs(off)),
          pluralParams(Math.abs(off)),
        );
        return {
          tone: 'wrong',
          text: this.text('analysis_step_wrong', expected(step.expected), sungLabel(step.sung), steps, at(step.sung)),
        };
      }
      case 'Missing':
        return { tone: 'missing', text: this.text('analysis_step_missing', expected(step.expected)) };
      case 'Extra':
        return { tone: 'extra', text: this.text('analysis_step_extra', sungLabel(step.sung), at(step.sung)) };
    }
  }

  text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }
}
