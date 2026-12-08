import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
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
} from '../../logic/trainer/melody-sequence';
import { TIMING_RULES_HELP, beatsLabel } from '../../logic/trainer/trainer-helpers';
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
  trainerNote,
} from '../../logic/trainer/trainer-note';
import { MAX_NOTE_OCTAVE, MIN_NOTE_OCTAVE, TrainerScale } from '../../logic/trainer/trainer-scale';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import { registerMaterialIcons } from '../../theme/material-icons';
import { TrainerPrefs } from '../../trainer/trainer-prefs';

import {
  type ExerciseDialog,
  type ExerciseNameError,
  TrainerExercisesCardComponent,
} from './trainer-exercises-card.component';
import { TrainerScaleCardComponent } from './trainer-scale-card.component';

/** One note row, as the native `TrainerNoteUi` draws it. */
export interface TrainerNoteRow {
  readonly index: number;
  /** The φθόγγος with its octave marks: «Πα΄», «Δι,». */
  readonly label: string;
  readonly syllable: string | null;
  /** Its length once the rhythm rules are applied, as the Trainer prints it: «1», «1,5». */
  readonly beats: string;
  readonly hasGorgo: boolean;
  readonly lengthChangeable: boolean;
  readonly gorgoToggleable: boolean;
}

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

/**
 * «Γυμναστής Μελωδίας», ported from the native `MelodyTrainerActivity` and `MelodyTrainerScreen` (ClickUp
 * 1amndjntq9c). Writing the melody: the φθόγγοι go in at the chosen octave; each note's length, its γοργόν and its
 * place follow the rules of `MelodySequence`. Every change is kept at once, as the native autosave, and the melody
 * comes back when the page opens again. «Οι ασκήσεις μου» keeps melodies under a name (`ExerciseBook`). «Ήχος και
 * βάση» puts the melody on a ήχος, at that ήχος's «Μεταφορά βάσης», which is the one the «8 Ήχοι» page keeps and
 * changes with it; a melody opened takes the one its ήχος has now. Its tempo is kept as it was saved, for the next
 * part of the port to show.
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
    TrainerScaleCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './melody-trainer.page.html',
  styleUrl: './melody-trainer.page.scss',
})
export class MelodyTrainerPage {
  private readonly prefs = inject(TrainerPrefs);
  private readonly modePrefs = inject(EightModesPrefs);
  private readonly transloco = inject(TranslocoService);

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

  /** The saved melody's tempo, kept as it is until its card is ported. */
  private bpm = DEFAULT_BPM;
  /** Each ήχος's «Μεταφορά βάσης» as the «8 Ήχοι» page keeps it, or null when it keeps none yet. */
  private shifts = new Map<string, number | null>();
  /**
   * Whether what the page keeps was read: only then is a melody or the exercises written, so nothing unread is
   * written over.
   */
  private storeRead = false;
  /** What was last written, so an unchanged melody is not written again. */
  private lastSaved = '';

  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly separator = computed(() => decimalSeparator(this.language()));

  readonly sequence = computed(() => new MelodySequence(this.notes()));
  readonly canAdd = computed(() => this.sequence().canAddNote());
  readonly total = computed(() => beatsLabel(this.sequence().total(), this.separator()));
  readonly octaveLabel = computed(() => (this.octave() > 0 ? `+${this.octave()}` : `${this.octave()}`));

  readonly rows = computed<TrainerNoteRow[]>(() => {
    const sequence = this.sequence();
    const durations = sequence.durations();
    return sequence.notes.map((note, index) => ({
      index,
      label: notePitch(note).label,
      syllable: note.syllable,
      beats: beatsLabel(durations[index], this.separator()),
      hasGorgo: noteHasGorgo(note),
      lengthChangeable: sequence.canChangeLength(index),
      gorgoToggleable: sequence.canToggleGorgon(index),
    }));
  });

  readonly canSave = computed(() => this.notes().length > 0 && !this.exercises().isNewerFormat);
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

  constructor() {
    registerMaterialIcons();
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
   * shift is taken on at once, and a ήχος picked or a melody opened takes the base its ήχος has now. The first entry
   * is `load`'s.
   */
  ionViewWillEnter(): void {
    if (!this.storeRead) return;
    this.readShifts()
      .then((globalShift) => {
        const scale = this.scale();
        if (globalShift !== scale.globalShiftMoria) {
          this.scale.set(new TrainerScale(scale.mode, scale.baseShiftMoria, globalShift));
        }
      })
      .catch((error: unknown) => console.error('The Melody Trainer could not read the bases again.', error));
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
    this.bpm = live.bpm;
    this.scale.set(new TrainerScale(mode, live.scale.baseShiftMoria, this.scale().globalShiftMoria));
  }

  displayName(name: PhthongName): string {
    return PHTHONG_DISPLAY[name].displayName;
  }

  add(name: PhthongName): void {
    if (!this.canAdd()) return;
    this.edit([...this.notes(), trainerNote(name, this.octave())]);
  }

  changeOctave(step: number): void {
    this.octave.set(Math.min(MAX_NOTE_OCTAVE, Math.max(MIN_NOTE_OCTAVE, this.octave() + step)));
  }

  /** One press of − or +: half a χρόνος, from ½ to 4, except while a γοργόν sets the length. */
  changeLength(index: number, longer: boolean): void {
    if (!this.sequence().canChangeLength(index)) return;
    const note = this.notes()[index];
    const length = note.baseDurationBeats + (longer ? LENGTH_STEP_BEATS : -LENGTH_STEP_BEATS);
    const bounded = Math.min(MAX_LENGTH_BEATS, Math.max(MIN_LENGTH_BEATS, length));
    this.replace(index, { ...note, baseDurationBeats: Math.fround(bounded) });
  }

  toggleGorgo(index: number): void {
    if (!this.sequence().canToggleGorgon(index)) return;
    const note = this.notes()[index];
    this.replace(index, noteWithGorgo(note, !noteHasGorgo(note)));
  }

  remove(index: number): void {
    if (index < 0 || index >= this.notes().length) return;
    const left = this.notes().filter((_, i) => i !== index);
    // A removal can move a γοργόν onto the first note, where it has no note to share with: it comes off.
    this.edit(new MelodySequence(left).normalised().notes);
  }

  /**
   * Puts the melody on [mode]'s ladder at the «Μεταφορά βάσης» the «8 Ήχοι» page keeps for it, or back on
   * «Διατονικός» (null), which is always at 0.
   */
  pickScale(mode: Mode | null): void {
    const shift = mode === null ? BASE_SHIFT_DEFAULT_MORIA : (this.shifts.get(mode.key) ?? BASE_SHIFT_DEFAULT_MORIA);
    this.scale.set(new TrainerScale(mode, shift, this.scale().globalShiftMoria));
    this.autosave();
  }

  /** Moves the ήχος's base, clamped, and keeps it under that ήχος's own key, shared with the «8 Ήχοι» page. */
  moveShift(moria: number): void {
    const mode = this.scale().mode;
    const bounded = clampBaseShift(moria);
    if (mode === null || bounded === this.scale().baseShiftMoria) return;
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
    if (this.notes().length === 0) {
      this.openExercise(name);
    } else {
      this.dialog.set({ kind: 'open', name });
    }
  }

  requestRename(name: string): void {
    this.draft.set(name);
    this.dialog.set({ kind: 'rename', name, error: null });
  }

  requestDelete(name: string): void {
    this.dialog.set({ kind: 'delete', name });
  }

  /** The dialog's main button. */
  confirmDialog(): void {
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
    return trainerMelody(this.notes(), this.bpm, this.scale());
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
