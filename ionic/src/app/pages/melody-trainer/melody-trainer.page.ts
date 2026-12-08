import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, type PhthongName } from '../../logic/music/phthong';
import {
  LENGTH_STEP_BEATS,
  MAX_LENGTH_BEATS,
  MAX_NOTES,
  MIN_LENGTH_BEATS,
  MelodySequence,
  DEFAULT_BPM,
} from '../../logic/trainer/melody-sequence';
import { TIMING_RULES_HELP, beatsLabel } from '../../logic/trainer/trainer-helpers';
import { encodeMelodyString, trainerMelody } from '../../logic/trainer/trainer-melody';
import {
  type TrainerNote,
  noteHasGorgo,
  notePitch,
  noteWithGorgo,
  trainerNote,
} from '../../logic/trainer/trainer-note';
import { MAX_NOTE_OCTAVE, MIN_NOTE_OCTAVE, TrainerScale } from '../../logic/trainer/trainer-scale';
import { registerMaterialIcons } from '../../theme/material-icons';
import { TrainerPrefs } from '../../trainer/trainer-prefs';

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
 * 1amndjntq9c), first part: writing the melody. The φθόγγοι go in at the chosen octave; each note's length, its
 * γοργόν and its place follow the rules of `MelodySequence`. Every change is kept at once, as the native autosave,
 * and the melody comes back when the page opens again. Its tempo and ήχος are kept as they were saved, for the next
 * parts of the port to show.
 */
@Component({
  selector: 'app-melody-trainer',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './melody-trainer.page.html',
  styleUrl: './melody-trainer.page.scss',
})
export class MelodyTrainerPage {
  private readonly prefs = inject(TrainerPrefs);
  private readonly transloco = inject(TranslocoService);

  readonly phthongs = PHTHONG_NAMES;
  readonly maxNotes = MAX_NOTES;
  readonly minOctave = MIN_NOTE_OCTAVE;
  readonly maxOctave = MAX_NOTE_OCTAVE;

  /** False until the last melody is read: the cards show only then. */
  readonly loaded = signal(false);
  readonly notes = signal<readonly TrainerNote[]>([]);
  /** The octave new notes go in at, from −1 to +1; it starts at 0 each time, as natively. */
  readonly octave = signal(0);

  /** The saved melody's tempo and scale, kept as they are until their cards are ported. */
  private bpm = DEFAULT_BPM;
  private scale = TrainerScale.DIATONIC;
  /** Whether the last melody was read: only then is a change written, so nothing unread is written over. */
  private melodyRead = false;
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
      const melody = await this.prefs.lastMelody();
      if (melody !== null) {
        this.notes.set(melody.notes);
        this.bpm = melody.bpm;
        this.scale = melody.scale;
      }
      this.melodyRead = true;
    } catch (error) {
      // The page still works, from an empty melody, and keeps its changes to itself.
      console.error('The Melody Trainer could not read its last melody.', error);
    }
    this.lastSaved = encodeMelodyString(this.melody());
    this.loaded.set(true);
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

  private replace(index: number, note: TrainerNote): void {
    this.edit(this.notes().map((current, i) => (i === index ? note : current)));
  }

  private edit(notes: readonly TrainerNote[]): void {
    this.notes.set(notes);
    this.autosave();
  }

  private melody() {
    return trainerMelody(this.notes(), this.bpm, this.scale);
  }

  /** Writes the melody as the last one, when it changed since the last write. */
  private autosave(): void {
    if (!this.melodyRead) return;
    const melody = this.melody();
    const text = encodeMelodyString(melody);
    if (text === this.lastSaved) return;
    this.lastSaved = text;
    this.prefs
      .saveLastMelody(melody)
      .catch((error: unknown) => console.error('The Melody Trainer could not keep its melody.', error));
  }
}
