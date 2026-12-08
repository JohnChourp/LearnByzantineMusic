import { ChangeDetectionStrategy, Component, type OnDestroy, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { EIGHT_MODES } from '../../logic/modes/eight-modes';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../../logic/music/base-shift';
import type { Mode } from '../../logic/music/mode';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, type PhthongName } from '../../logic/music/phthong';
import { type ExerciseChange, ExerciseBook } from '../../logic/trainer/exercise-book';
import {
  LENGTH_STEP_BEATS,
  MAX_LENGTH_BEATS,
  MAX_NOTES,
  MIN_LENGTH_BEATS,
  MelodySequence,
  DEFAULT_BPM,
  MelodyTempo,
  clampBpm,
} from '../../logic/trainer/melody-sequence';
import { PitchGreeningEvaluator } from '../../logic/trainer/pitch-greening-evaluator';
import type { PitchMatch } from '../../logic/trainer/pitch-table';
import { type PlannedRound, planMelody, planRound, totalDurationMillis } from '../../logic/trainer/playback-planner';
import { RHYTHM_COUNTDOWN_SECONDS, RhythmTimingEvaluator } from '../../logic/trainer/rhythm-timing-evaluator';
import {
  DEFAULT_SING_ALONG_VOLUMES,
  type SingAlongVolumes,
  guidePercent,
  singAlongIsonFrequencyHz,
  singAlongIsonPhthong,
  singAlongLineLabel,
  singAlongVolumes,
} from '../../logic/trainer/sing-along';
import { TIMING_RULES_HELP, beatsLabel, inTunePhthong } from '../../logic/trainer/trainer-helpers';
import {
  type TrainerMelody,
  encodeMelodyString,
  trainerMelody,
  withLiveShift,
} from '../../logic/trainer/trainer-melody';
import {
  type TrainerNote,
  noteHasGorgo,
  notePitch,
  noteWithGorgo,
  noteWithSyllable,
  trainerNote,
} from '../../logic/trainer/trainer-note';
import { MAX_NOTE_OCTAVE, MIN_NOTE_OCTAVE, TrainerScale } from '../../logic/trainer/trainer-scale';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import { registerMaterialIcons } from '../../theme/material-icons';
import { MelodyTrainerPlayer } from '../../trainer/melody-trainer-player';
import { type MicFrame, TrainerMic } from '../../trainer/trainer-mic';
import { TrainerPrefs } from '../../trainer/trainer-prefs';

import {
  type ExerciseDialog,
  type ExerciseNameError,
  TrainerExercisesCardComponent,
} from './trainer-exercises-card.component';
import {
  type PracticeCard,
  type PracticeMode,
  type PracticeText,
  TrainerPracticeSectionComponent,
} from './trainer-practice-section.component';
import { TrainerScaleCardComponent } from './trainer-scale-card.component';
import { TrainerSequenceCardComponent, type TrainerNoteRow } from './trainer-sequence-card.component';
import {
  type SingAlongSound,
  type SingAlongState,
  TrainerSingAlongCardComponent,
} from './trainer-sing-along-card.component';
import { type SyllableDialog, TrainerSyllableDialogComponent } from './trainer-syllable-dialog.component';
import { TrainerTempoCardComponent } from './trainer-tempo-card.component';
import { TrainerTransportComponent } from './trainer-transport.component';

/** A row of «Κανόνες χρόνου»: its icon and colours, its title, and what it does with the rules' own numbers. */
interface TimingRule {
  readonly icon: string;
  /** The tile's colours: the palette's container and content of the rule's accent. */
  readonly tile: { readonly background: string; readonly color: string };
  readonly title: string;
  readonly body: string;
  readonly args: readonly string[];
}

/** The locale's decimal separator, as the native `DecimalFormatSymbols` gives it: «,» in Greek, «.» in English. */
function decimalSeparator(lang: string): string {
  return new Intl.NumberFormat(lang).formatToParts(1.5).find((part) => part.type === 'decimal')?.value ?? '.';
}

/** A level of 0 … 1 as the whole percentage its slider shows, as the native `percentOf`. */
function percentOf(level: number): number {
  return Math.round(level * 100);
}

/** The practice modes, in the order of their cards. */
const PRACTICE_MODES: readonly PracticeMode[] = ['voice', 'rhythm', 'combo'];
/** What each mode's card says until it runs, and again once it is turned off. */
const PRACTICE_HINTS: Readonly<Record<PracticeMode, string>> = {
  voice: 'melody_trainer_voice_hint',
  rhythm: 'melody_trainer_rhythm_hint',
  combo: 'melody_trainer_combo_hint',
};
/** The countdown's beat, and how long past the melody's end a timed mode still listens, as natively. */
const COUNTDOWN_TICK_MILLIS = 1000;
const RHYTHM_END_GRACE_MILLIS = 1500;

/** The screen's wake lock, where the WebView has one. */
interface WakeLockSentinel {
  release(): Promise<void>;
}

/**
 * «Γυμναστής Μελωδίας», ported from the native `MelodyTrainerActivity` and `MelodyTrainerScreen` (ClickUp
 * 1amndjntq9c). Writing the melody: the φθόγγοι go in at the chosen octave; each note's length, its γοργόν and its
 * place follow the rules of `MelodySequence`. Every change is kept at once, as the native autosave, and the melody
 * comes back when the page opens again. «Οι ασκήσεις μου» keeps melodies under a name (`ExerciseBook`). «Ήχος και
 * βάση» puts the melody on a ήχος, at that ήχος's «Μεταφορά βάσης», which is the one the «8 Ήχοι» page keeps and
 * changes with it; a melody opened takes the one its ήχος has now. «Αναπαραγωγή» plays the melody at its tempo, the
 * note sounding lit; while it plays nothing else changes, as the native `isBusy`, and it stops when the page is left.
 * «Ψάλλε μαζί» loops the line until «Στάση», the guide fading round by round over the ison and the metronome. Each
 * note can carry the syllable of the text sung on it, and the line can show the syllables instead of the φθόγγοι.
 * «Εξάσκηση με τη φωνή» listens while you sing: «Σωστός φθόγγος» greens each note sung in tune, in order; «Σωστός
 * χρόνος» and «Φθόγγος + Χρόνος», after a 5-second countdown, green each note started and held on time, the second
 * only on the right φθόγγος, in tune. The microphone is open only while a mode runs.
 */
@Component({
  selector: 'app-melody-trainer',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    TrainerExercisesCardComponent,
    TrainerPracticeSectionComponent,
    TrainerScaleCardComponent,
    TrainerSequenceCardComponent,
    TrainerSingAlongCardComponent,
    TrainerSyllableDialogComponent,
    TrainerTempoCardComponent,
    TrainerTransportComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './melody-trainer.page.html',
  styleUrl: './melody-trainer.page.scss',
})
export class MelodyTrainerPage implements OnDestroy {
  private readonly prefs = inject(TrainerPrefs);
  private readonly modePrefs = inject(EightModesPrefs);
  private readonly transloco = inject(TranslocoService);
  private readonly player = inject(MelodyTrainerPlayer);
  private readonly mic = inject(TrainerMic);

  readonly phthongs = PHTHONG_NAMES;
  readonly maxNotes = MAX_NOTES;
  readonly minOctave = MIN_NOTE_OCTAVE;
  readonly maxOctave = MAX_NOTE_OCTAVE;

  /** False until what the page keeps is read: the cards show only then. */
  readonly loaded = signal(false);
  readonly notes = signal<readonly TrainerNote[]>([]);
  /** The octave new notes go in at, from −1 to +1; it starts at 0 each time, as natively. */
  readonly octave = signal(0);
  /** The ήχος and its «Μεταφορά βάσης», with the voice's global shift from «Βρες τη φωνή σου». */
  readonly scale = signal(TrainerScale.DIATONIC);
  readonly exercises = signal(ExerciseBook.EMPTY);
  readonly dialog = signal<ExerciseDialog | null>(null);
  /** The name in the dialog's field: empty to save, the current name to rename. */
  readonly draft = signal('');

  /** The tempo, in χρόνοι a minute. */
  readonly bpm = signal(DEFAULT_BPM);
  /** The melody is playing (the native Mode 1). */
  readonly playing = signal(false);
  /** The note sounding while it plays, or -1. */
  readonly activeIndex = signal(-1);
  /** «Ψάλλε μαζί» loops the line. */
  readonly singing = signal(false);
  /** The loop's round, from 0, while it runs. */
  readonly round = signal(0);
  /** The line shows the syllables instead of the φθόγγοι; from φθόγγοι each time, as natively. */
  readonly showSyllables = signal(false);
  /** The loop's three volumes; from the native defaults each time, as natively. */
  readonly volumes = signal<SingAlongVolumes>(DEFAULT_SING_ALONG_VOLUMES);
  /** The note whose syllable is being typed, or null. */
  readonly syllableIndex = signal<number | null>(null);
  /** The practice mode running, from its switch until it ends, as the native `isVoiceActive` and `isRhythmActive`. */
  readonly practice = signal<PracticeMode | null>(null);
  /** What each mode's card says. */
  readonly practiceTexts = signal<Readonly<Record<PracticeMode, PracticeText>>>({
    voice: { key: PRACTICE_HINTS.voice, args: [] },
    rhythm: { key: PRACTICE_HINTS.rhythm, args: [] },
    combo: { key: PRACTICE_HINTS.combo, args: [] },
  });
  /** The notes sung right, green on the line until a new run, an edit that moves them, or the switch turned off. */
  readonly matched = signal<ReadonlySet<number>>(new Set());
  /** How many notes the run has right so far. */
  readonly correct = signal(0);
  /** Something sounds or listens: nothing changes then, as the native `isBusy`. */
  readonly busy = computed(() => this.playing() || this.singing() || this.practice() !== null);
  /** Each ήχος's «Μεταφορά βάσης» as the «8 Ήχοι» page keeps it, or null when it keeps none yet. */
  private shifts = new Map<string, number | null>();
  /**
   * Whether what the page keeps was read: only then is a melody or the exercises written, so nothing unread is
   * written over.
   */
  private storeRead = false;
  /** What was last written, so an unchanged melody is not written again. */
  private lastSaved = '';
  /** Keeps the screen on while «Ψάλλε μαζί» runs, as the native `FLAG_KEEP_SCREEN_ON`. */
  private wakeLock?: WakeLockSentinel;
  /** «Σωστός φθόγγος» while it listens. */
  private greening: PitchGreeningEvaluator | null = null;
  /** A timed mode once its clock started; null during the countdown. */
  private timing: RhythmTimingEvaluator | null = null;
  /** When the timed mode's clock started, on the microphone's clock, and how long its melody lasts. */
  private timingStart = 0;
  private timingTotal = 0;
  /** The countdown's next beat, or the timed mode's end. */
  private practiceTimer?: ReturnType<typeof setTimeout>;

  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly separator = computed(() => decimalSeparator(this.language()));

  readonly sequence = computed(() => new MelodySequence(this.notes()));
  readonly canAdd = computed(() => this.sequence().canAddNote());
  readonly total = computed(() => beatsLabel(this.sequence().total(), this.separator()));
  readonly octaveLabel = computed(() => (this.octave() > 0 ? `+${this.octave()}` : `${this.octave()}`));

  readonly rows = computed<TrainerNoteRow[]>(() => {
    const sequence = this.sequence();
    const durations = sequence.durations();
    const syllables = this.showSyllables();
    return sequence.notes.map((note, index) => ({
      index,
      label: notePitch(note).label,
      lineLabel: singAlongLineLabel(note, syllables),
      otherLabel: note.syllable === null ? null : singAlongLineLabel(note, !syllables),
      syllable: note.syllable,
      beats: beatsLabel(durations[index], this.separator()),
      hasGorgo: noteHasGorgo(note),
      lengthChangeable: sequence.canChangeLength(index),
      gorgoToggleable: sequence.canToggleGorgon(index),
      active: index === this.activeIndex(),
      matched: this.matched().has(index),
    }));
  });

  /** The note sounding, as the line shows it, for the chip by the total; null when nothing sounds. */
  readonly nowPlaying = computed(() =>
    this.playing() || this.singing() ? (this.rows()[this.activeIndex()]?.lineLabel ?? null) : null,
  );
  readonly singAlong = computed<SingAlongState>(() => {
    const singing = this.singing();
    const volumes = this.volumes();
    return {
      running: singing,
      startEnabled: !this.busy() && this.notes().length > 0,
      round: singing ? this.round() + 1 : null,
      guidePercent: singing ? guidePercent(this.round()) : null,
      nowLabel: singing ? this.nowPlaying() : null,
      showSyllables: this.showSyllables(),
      hasSyllables: this.notes().some((note) => note.syllable !== null),
      volumes: {
        melody: percentOf(volumes.melody),
        ison: percentOf(volumes.ison),
        metronome: percentOf(volumes.metronome),
      },
      isonLabel: singAlongIsonPhthong(this.scale()).label,
    };
  });
  readonly syllableDialog = computed<SyllableDialog | null>(() => {
    const index = this.syllableIndex();
    const note = index === null ? undefined : this.notes()[index];
    return index === null || note === undefined
      ? null
      : { index, phthongLabel: notePitch(note).label, syllable: note.syllable ?? '' };
  });
  readonly practiceCards = computed<PracticeCard[]>(() => {
    const running = this.practice();
    const sounding = this.playing() || this.singing();
    const texts = this.practiceTexts();
    return PRACTICE_MODES.map((mode) => ({
      mode,
      checked: running === mode,
      enabled: !sounding && (running === null || running === mode),
      text: texts[mode],
      progress: running === mode ? [this.correct(), this.notes().length] : null,
    }));
  });
  readonly canSave = computed(() => this.notes().length > 0 && !this.exercises().isNewerFormat && !this.busy());
  readonly rules = computed<TimingRule[]>(() => {
    const beats = (ticks: number): string => beatsLabel(ticks, this.separator());
    const help = TIMING_RULES_HELP;
    return [
      {
        icon: 'md-music-note',
        tile: { background: 'var(--lbm-primary-container)', color: 'var(--lbm-brown)' },
        title: 'melody_trainer_rule_default_title',
        body: 'melody_trainer_rule_default_body',
        args: [beats(help.defaultLength)],
      },
      {
        icon: 'md-bolt',
        tile: { background: 'var(--lbm-accent-purple-container)', color: 'var(--lbm-accent-purple-content)' },
        title: 'gorgo',
        body: 'melody_trainer_rule_gorgo_body',
        args: [beats(help.gorgonNote), beats(help.gorgonTakes)],
      },
      {
        icon: 'md-add',
        tile: { background: 'var(--lbm-accent-green-container)', color: 'var(--lbm-accent-green-content)' },
        title: 'melody_trainer_rule_klasma_title',
        body: 'melody_trainer_rule_klasma_body',
        args: [beats(help.klasmaAdds)],
      },
      {
        icon: 'md-speed',
        tile: { background: 'var(--lbm-accent-blue-container)', color: 'var(--lbm-accent-blue-content)' },
        title: 'melody_trainer_rule_speed_title',
        body: 'melody_trainer_rule_speed_body',
        args: [],
      },
    ];
  });

  private readonly visibilityChanged = (): void => {
    // Home, another app, the power button: the melody stops, nothing sounds in the background (the native onPause).
    if (document.visibilityState === 'hidden') this.silence();
  };

  constructor() {
    registerMaterialIcons();
    document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [melody, exercises, globalShift] = await Promise.all([
        this.prefs.lastMelody(),
        this.prefs.exercises(),
        this.readShifts(),
      ]);
      this.exercises.set(exercises);
      this.scale.set(new TrainerScale(null, BASE_SHIFT_DEFAULT_MORIA, globalShift));
      if (melody !== null) this.show(melody);
      this.storeRead = true;
    } catch (error) {
      // The page still works, from an empty melody, and keeps its changes to itself.
      console.error('The Melody Trainer could not read what it keeps.', error);
    }
    this.lastSaved = encodeMelodyString(this.melody());
    this.loaded.set(true);
  }

  /**
   * Back in front of a page opened over it (the «Ίσο» shortcut or the ison's notification opens «8 Ήχοι» so), which
   * may have moved a ήχος's base or the voice's global shift: as the native `onStart` and `selectScale`, the global
   * shift is taken on at once, unless something sounds, and a ήχος picked or a melody opened takes the base its ήχος
   * has now. The first entry is `load`'s.
   */
  ionViewWillEnter(): void {
    if (!this.storeRead) return;
    this.readShifts()
      .then((globalShift) => {
        const scale = this.scale();
        if (globalShift !== scale.globalShiftMoria && !this.busy()) {
          this.scale.set(new TrainerScale(scale.mode, scale.baseShiftMoria, globalShift));
        }
      })
      .catch((error: unknown) => console.error('The Melody Trainer could not read the bases again.', error));
  }

  /** Leaving the page stops the melody, «Ψάλλε μαζί» and a practice mode, whose greens stay, as the native onPause. */
  ionViewWillLeave(): void {
    this.silence();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.silence();
  }

  /** Each ήχος's base as «8 Ήχοι» keeps it now, into [shifts]; then the voice's global shift. */
  private async readShifts(): Promise<number> {
    const [globalShift, shifts] = await Promise.all([
      this.modePrefs.globalShift(),
      Promise.all(EIGHT_MODES.map((row) => this.modePrefs.storedBaseShift(row.mode.key))),
    ]);
    this.shifts = new Map(EIGHT_MODES.map((row, i) => [row.mode.key, shifts[i]]));
    return globalShift;
  }

  /** Puts [melody] on screen, at the «Μεταφορά βάσης» its ήχος has now. The voice's global shift is the singer's. */
  private show(melody: TrainerMelody): void {
    const mode = melody.scale.mode;
    const live = withLiveShift(melody, mode === null ? null : (this.shifts.get(mode.key) ?? null));
    this.notes.set(live.notes);
    this.matched.set(new Set());
    this.bpm.set(live.bpm);
    this.scale.set(new TrainerScale(mode, live.scale.baseShiftMoria, this.scale().globalShiftMoria));
  }

  displayName(name: PhthongName): string {
    return PHTHONG_DISPLAY[name].displayName;
  }

  add(name: PhthongName): void {
    if (this.busy() || !this.canAdd()) return;
    this.edit([...this.notes(), trainerNote(name, this.octave())]);
  }

  changeOctave(step: number): void {
    if (this.busy()) return;
    this.octave.set(Math.min(MAX_NOTE_OCTAVE, Math.max(MIN_NOTE_OCTAVE, this.octave() + step)));
  }

  /** One press of − or +: half a χρόνος, from ½ to 4, except while a γοργόν sets the length. */
  changeLength(index: number, longer: boolean): void {
    if (this.busy() || !this.sequence().canChangeLength(index)) return;
    const note = this.notes()[index];
    const length = note.baseDurationBeats + (longer ? LENGTH_STEP_BEATS : -LENGTH_STEP_BEATS);
    const bounded = Math.min(MAX_LENGTH_BEATS, Math.max(MIN_LENGTH_BEATS, length));
    this.replace(index, { ...note, baseDurationBeats: Math.fround(bounded) });
  }

  toggleGorgo(index: number): void {
    if (this.busy() || !this.sequence().canToggleGorgon(index)) return;
    const note = this.notes()[index];
    this.replace(index, noteWithGorgo(note, !noteHasGorgo(note)));
  }

  remove(index: number): void {
    if (this.busy() || index < 0 || index >= this.notes().length) return;
    const left = this.notes().filter((_, i) => i !== index);
    // The greens would move to other notes: they go, as natively.
    this.matched.set(new Set());
    // A removal can move a γοργόν onto the first note, where it has no note to share with: it comes off.
    this.edit(new MelodySequence(left).normalised().notes);
  }

  /**
   * Puts the melody on [mode]'s ladder at the «Μεταφορά βάσης» the «8 Ήχοι» page keeps for it, or back on
   * «Διατονικός» (null), which is always at 0.
   */
  pickScale(mode: Mode | null): void {
    if (this.busy()) return;
    const shift = mode === null ? BASE_SHIFT_DEFAULT_MORIA : (this.shifts.get(mode.key) ?? BASE_SHIFT_DEFAULT_MORIA);
    this.scale.set(new TrainerScale(mode, shift, this.scale().globalShiftMoria));
    this.autosave();
  }

  /** Moves the ήχος's base, clamped, and keeps it under that ήχος's own key, shared with the «8 Ήχοι» page. */
  moveShift(moria: number): void {
    const mode = this.scale().mode;
    const bounded = clampBaseShift(moria);
    if (this.busy() || mode === null || bounded === this.scale().baseShiftMoria) return;
    this.shifts.set(mode.key, bounded);
    this.scale.set(new TrainerScale(mode, bounded, this.scale().globalShiftMoria));
    this.modePrefs
      .saveBaseShift(mode.key, bounded)
      .catch((error: unknown) => console.error('The Melody Trainer could not keep the base.', error));
    this.autosave();
  }

  requestSave(): void {
    if (!this.canSave()) return;
    this.draft.set('');
    this.dialog.set({ kind: 'save', error: null });
  }

  /** Opening replaces the melody on screen, so a melody being written is asked about first. */
  requestOpen(name: string): void {
    if (this.busy()) return;
    if (this.notes().length === 0) {
      this.openExercise(name);
    } else {
      this.dialog.set({ kind: 'open', name });
    }
  }

  requestRename(name: string): void {
    if (this.busy()) return;
    this.draft.set(name);
    this.dialog.set({ kind: 'rename', name, error: null });
  }

  requestDelete(name: string): void {
    if (this.busy()) return;
    this.dialog.set({ kind: 'delete', name });
  }

  /** The dialog's main button. */
  confirmDialog(): void {
    if (this.busy()) return;
    const dialog = this.dialog();
    switch (dialog?.kind) {
      case 'save':
        this.apply(this.exercises().saveAs(this.draft(), this.melody(), Date.now()), (error) => ({
          kind: 'save',
          error,
        }));
        break;
      case 'rename':
        this.apply(this.exercises().rename(dialog.name, this.draft()), (error) => ({
          kind: 'rename',
          name: dialog.name,
          error,
        }));
        break;
      case 'open':
        this.openExercise(dialog.name);
        break;
      case 'delete':
        this.apply(this.exercises().delete(dialog.name), () => null);
        break;
    }
  }

  dismissDialog(): void {
    this.dialog.set(null);
  }

  /** Moves the tempo, within 30 … 240 χρόνοι a minute, and keeps it with the melody. */
  changeTempo(value: unknown): void {
    const bounded = clampBpm(Math.round(Number(value)));
    if (this.busy() || !Number.isFinite(bounded) || bounded === this.bpm()) return;
    this.bpm.set(bounded);
    this.autosave();
  }

  /** «Αναπαραγωγή»: the melody at its tempo and on its scale, each note lit as it sounds. */
  play(): void {
    if (this.busy() || this.notes().length === 0) return;
    const scale = this.scale();
    const plan = planMelody(this.sequence(), MelodyTempo.of(this.bpm()), (note) => scale.frequencyHz(note));
    if (plan.length === 0) return;
    this.playing.set(true);
    void this.player.play(
      plan,
      (event) => this.activeIndex.set(event.index),
      () => this.stopped(),
    );
  }

  /** «Διακοπή»: the melody stops at once. */
  stop(): void {
    if (!this.playing()) return;
    this.player.stop();
    this.stopped();
  }

  /**
   * «Ψάλλε μαζί»: the line loops on a snapshot of the melody, its tempo and its scale, as nothing changes while it runs.
   * The guide fades round by round while the ison and the metronome go on, until «Στάση».
   */
  startSingAlong(): void {
    if (this.busy() || this.notes().length === 0) return;
    const sequence = this.sequence();
    const tempo = MelodyTempo.of(this.bpm());
    const scale = this.scale();
    const roundAt = (round: number): PlannedRound =>
      planRound(sequence, tempo, round, (note) => scale.frequencyHz(note));
    if (roundAt(0).notes.length === 0) return;
    this.singing.set(true);
    this.round.set(0);
    this.matched.set(new Set());
    this.keepAwake();
    this.player.setVolumes(this.volumes());
    void this.player.playLoop(
      roundAt,
      singAlongIsonFrequencyHz(scale),
      (round, event) => {
        this.round.set(round.index);
        this.activeIndex.set(event.index);
      },
      () => this.stopSingAlong(),
    );
  }

  /** «Στάση»: the loop, its ison and its metronome stop at once. */
  stopSingAlong(): void {
    if (!this.singing()) return;
    this.player.stop();
    this.singing.set(false);
    this.activeIndex.set(-1);
    void this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = undefined;
  }

  /** «Φθόγγους» or «Συλλαβές»: what the line shows, even while the loop runs. */
  showLine(syllables: boolean): void {
    this.showSyllables.set(syllables);
  }

  /** A volume moved: it applies at once, to the next note for the melody, to the sounding ison and the next click. */
  changeVolume(change: { readonly sound: SingAlongSound; readonly percent: number }): void {
    if (!Number.isFinite(change.percent)) return;
    const level = Math.min(1, Math.max(0, change.percent / 100));
    const now = this.volumes();
    const at = (sound: SingAlongSound): number => (sound === change.sound ? level : now[sound]);
    const volumes = singAlongVolumes(at('melody'), at('ison'), at('metronome'));
    this.volumes.set(volumes);
    this.player.setVolumes(volumes);
  }

  /** «Συλλαβή» on a note: its dialog opens. */
  requestSyllable(index: number): void {
    if (this.busy() || this.notes()[index] === undefined) return;
    this.syllableIndex.set(index);
  }

  /** Keeps what was typed, cleaned by the note itself; an empty text takes the syllable off. */
  saveSyllable(change: { readonly index: number; readonly text: string }): void {
    this.syllableIndex.set(null);
    const note = this.notes()[change.index];
    if (this.busy() || note === undefined) return;
    this.replace(change.index, noteWithSyllable(note, change.text));
  }

  dismissSyllable(): void {
    this.syllableIndex.set(null);
  }

  /** A practice mode's switch: on starts it, off stops it and takes the greens off, as natively. */
  togglePractice(change: { readonly mode: PracticeMode; readonly on: boolean }): void {
    if (change.on) void this.startPractice(change.mode);
    else if (this.practice() === change.mode) this.stopPractice(true);
  }

  /**
   * Opens the microphone for [mode], which asks for it the first time. «Σωστός φθόγγος» then listens at once; the timed
   * modes count down from 5 first, the microphone open but not yet heard, so its prompt never cuts into the count.
   */
  private async startPractice(mode: PracticeMode): Promise<void> {
    if (this.busy()) return;
    if (this.notes().length === 0) {
      this.say(mode, 'melody_trainer_voice_need_notes');
      return;
    }
    this.practice.set(mode);
    const opened = await this.mic.start(
      (frame) => this.heard(frame),
      () => this.endPractice('melody_trainer_mic_unavailable'),
    );
    if (opened === 'stopped' || this.practice() !== mode) return;
    if (opened !== 'listening') {
      this.practice.set(null);
      this.say(mode, opened === 'denied' ? 'melody_trainer_mic_permission_required' : 'melody_trainer_mic_unavailable');
      return;
    }
    this.matched.set(new Set());
    this.correct.set(0);
    if (mode === 'voice') {
      this.greening = new PitchGreeningEvaluator(this.notes().map((note) => note.phthong));
      this.sayTarget();
    } else {
      this.countDown(RHYTHM_COUNTDOWN_SECONDS);
    }
  }

  /** One frame, read on the melody's own scale before it is judged; silence, or no usable pitch, is null. */
  private heard(frame: MicFrame): void {
    const mode = this.practice();
    const match = frame.frequency === null ? null : this.scale().match(frame.frequency);
    if (this.greening !== null) this.greeningFrame(this.greening, match);
    else if (this.timing !== null && mode !== null) {
      this.timingFrame(mode, this.timing, match, frame.atMillis - this.timingStart);
    }
  }

  private greeningFrame(evaluator: PitchGreeningEvaluator, match: PitchMatch | null): void {
    const result = evaluator.onFrame(match);
    if (result?.matched) this.green(result.targetIndex);
    if (evaluator.isComplete) this.endPractice('melody_trainer_voice_done', [this.correct(), this.notes().length]);
    else this.sayTarget();
  }

  private sayTarget(): void {
    const target = this.greening?.currentTarget();
    if (target) this.say('voice', 'melody_trainer_voice_listening', [PHTHONG_DISPLAY[target].displayName]);
  }

  private countDown(left: number): void {
    const mode = this.practice();
    if (mode === null) return;
    if (left > 0) {
      this.say(mode, 'melody_trainer_rhythm_countdown', [left]);
      this.practiceTimer = setTimeout(() => this.countDown(left - 1), COUNTDOWN_TICK_MILLIS);
      return;
    }
    this.say(mode, 'melody_trainer_rhythm_go');
    const scale = this.scale();
    const plan = planMelody(this.sequence(), MelodyTempo.of(this.bpm()), (note) => scale.frequencyHz(note));
    if (plan.length === 0) {
      this.stopPractice(true);
      return;
    }
    this.timing = new RhythmTimingEvaluator(plan, mode === 'combo');
    this.timingTotal = totalDurationMillis(plan);
    this.timingStart = this.mic.nowMillis();
    this.practiceTimer = setTimeout(() => this.endTiming(), this.timingTotal + RHYTHM_END_GRACE_MILLIS);
  }

  /** [elapsed] counts from the clock's start to when the frame was captured, so a busy page cannot make it late. */
  private timingFrame(
    mode: PracticeMode,
    evaluator: RhythmTimingEvaluator,
    match: PitchMatch | null,
    elapsed: number,
  ): void {
    // Captured before the clock started: the native engine was not listening yet.
    if (elapsed < 0) return;
    // A time-only run ignores the φθόγγος; a combined one is fed only one sung in tune.
    const verdict = evaluator.onFrame(elapsed, match !== null, inTunePhthong(match));
    if (verdict?.matched) this.green(verdict.noteIndex);
    const active = evaluator.activeNoteIndex(elapsed);
    const note = this.notes()[active];
    if (note !== undefined && !this.matched().has(active)) {
      this.activeIndex.set(active);
      this.say(mode, 'melody_trainer_rhythm_running', [notePitch(note).label]);
    } else {
      this.activeIndex.set(-1);
    }
    // It ends once the singer is silent past the melody's end, so a last note held too long is judged on its release.
    if (elapsed >= this.timingTotal && match === null) this.endTiming();
  }

  /** The timed run's end. A note still sung then is not right (the evaluator's `finish`), so nothing more greens. */
  private endTiming(): void {
    const key = this.practice() === 'combo' ? 'melody_trainer_combo_done' : 'melody_trainer_rhythm_done';
    this.endPractice(key, [this.correct(), this.notes().length]);
  }

  private green(index: number): void {
    this.matched.update((matched) => new Set(matched).add(index));
    this.correct.update((correct) => correct + 1);
  }

  /** The switch turned off, or the page left: the mode stops and its hint comes back; only the switch clears greens. */
  private stopPractice(clearGreens: boolean): void {
    const mode = this.practice();
    if (mode === null) return;
    this.endPractice(PRACTICE_HINTS[mode]);
    if (clearGreens) this.matched.set(new Set());
  }

  /** The running mode ends and its card says [key]: the microphone is released and nothing is lit. */
  private endPractice(key: string, args: readonly (string | number)[] = []): void {
    const mode = this.practice();
    if (mode === null) return;
    clearTimeout(this.practiceTimer);
    this.mic.stop();
    this.greening = null;
    this.timing = null;
    this.activeIndex.set(-1);
    this.practice.set(null);
    this.say(mode, key, args);
  }

  /** What [mode]'s card says; set only when it changes, as frames come about 20 times a second. */
  private say(mode: PracticeMode, key: string, args: readonly (string | number)[] = []): void {
    const now = this.practiceTexts()[mode];
    if (now.key === key && now.args.length === args.length && now.args.every((arg, i) => arg === args[i])) return;
    this.practiceTexts.update((texts) => ({ ...texts, [mode]: { key, args } }));
  }

  /** «Καθαρισμός»: every note goes, at once, as natively. */
  clear(): void {
    if (this.busy() || this.notes().length === 0) return;
    this.matched.set(new Set());
    this.edit([]);
  }

  private stopped(): void {
    this.playing.set(false);
    this.activeIndex.set(-1);
  }

  /** Nothing sounds or listens any more: the melody, «Ψάλλε μαζί» and a practice mode stop; the greens stay. */
  private silence(): void {
    this.stop();
    this.stopSingAlong();
    this.stopPractice(false);
  }

  /** On a stand nobody touches the phone, so the screen must not sleep while the line loops. */
  private keepAwake(): void {
    const wakeLock = (navigator as { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinel> } }).wakeLock;
    void wakeLock
      ?.request('screen')
      .then((lock) => {
        if (this.singing() && this.wakeLock === undefined) this.wakeLock = lock;
        else void lock.release().catch(() => undefined);
      })
      .catch(() => undefined);
  }

  private openExercise(name: string): void {
    this.dialog.set(null);
    const exercise = this.exercises().find(name);
    if (exercise !== null) this.show(exercise.melody);
    this.autosave();
  }

  /** Keeps a change that was done and closes the dialog; a refused one keeps it open, saying why. */
  private apply(change: ExerciseChange, reopen: (error: ExerciseNameError) => ExerciseDialog | null): void {
    if (change.kind === 'Done') {
      this.exercises.set(change.book);
      this.dialog.set(null);
      if (this.storeRead) {
        this.prefs
          .saveExercises(change.book)
          .catch((error: unknown) => console.error('The Melody Trainer could not keep its exercises.', error));
      }
    } else {
      this.dialog.set(change.kind === 'NotFound' ? null : reopen(change.kind));
    }
  }

  private replace(index: number, note: TrainerNote): void {
    this.edit(this.notes().map((current, i) => (i === index ? note : current)));
  }

  private edit(notes: readonly TrainerNote[]): void {
    this.notes.set(notes);
    this.autosave();
  }

  private melody(): TrainerMelody {
    return trainerMelody(this.notes(), this.bpm(), this.scale());
  }

  /** Writes the melody as the last one, when it changed since the last write. */
  private autosave(): void {
    if (!this.storeRead) return;
    const melody = this.melody();
    const text = encodeMelodyString(melody);
    if (text === this.lastSaved) return;
    this.lastSaved = text;
    this.prefs
      .saveLastMelody(melody)
      .catch((error: unknown) => console.error('The Melody Trainer could not keep its melody.', error));
  }
}
