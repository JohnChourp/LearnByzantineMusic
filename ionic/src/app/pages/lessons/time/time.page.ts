import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type OnDestroy, inject, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowForward, play, stop } from 'ionicons/icons';

import { MetronomePrefs } from '../../../audio/metronome-prefs';
import { TimeExamplePlayer } from '../../../audio/time-example-player';
import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { NeumeStackComponent } from '../../../lessons/neume-stack.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { type RevealSchedule, revealSchedule } from '../../../logic/motion/fast-out-slow-in';
import { AGOGES } from '../../../logic/music/agogi';
import type { RhythmCue } from '../../../logic/music/rhythm-timeline';
import { neumeNameKey } from '../../../logic/theory/neume';
import type { NeumeForm } from '../../../logic/theory/neume-form';
import {
  TIME_CARDS,
  TIME_EXAMPLES,
  TIME_PAUSES,
  type TimeEquation,
  type TimeSymbolRow,
  noteTermIndices,
  rowRhythm,
  timeTileWidth,
} from '../../../logic/theory/time-characters';
import { equationCues, exampleTempo, rhythmBeatCount, rowCues } from '../../../logic/theory/time-example-playback';
import { registerMaterialIcons } from '../../../theme/material-icons';

/**
 * The reveal of each equation's «=» and reading, as the native tween: 260 ms and 150 more for each term after the «=».
 */
const REVEALS = new Map<TimeEquation, RevealSchedule>(
  TIME_CARDS.flatMap((card) => card.equations).map((equation) => {
    const equalsAt = equation.terms.findIndex((term) => term.isEquals);
    const after = Math.max(1, equation.terms.length - equalsAt - 1);
    return [equation, revealSchedule(260 + after * 150, after)];
  }),
);

/** Which example sounds, which of its notes (−1 before the first) and which χρόνος is counted. */
interface Listening {
  readonly example: TimeEquation | TimeSymbolRow;
  readonly note: number;
  readonly beat: number;
}

/**
 * «Χαρακτήρες Χρόνου», ported from the native `TimeScreen` (ClickUp 1amndjntq9b): the κλάσμα and κουκίδες that lengthen
 * a note, the βαρεία rests, then a card for each member of the γοργόν and αργόν families, each a worked equation whose
 * «=» and reading slide in. Every example plays: «Άκου» sounds its notes with the lengths the time rules give and a
 * click on every χρόνος, lighting the sounding note and the counted χρόνος; «Αργά» plays it at half the metronome's
 * tempo. One example at a time, and nothing plays once the page leaves the screen. Only in this app: the two rests of
 * half a χρόνος, and the αγωγές of the 1881 Committee at the end (ClickUp 1amndjnwyc8).
 */
@Component({
  selector: 'app-time',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    NeumeStackComponent,
    TheorySourceLineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './time.page.html',
  styleUrl: './time.page.scss',
})
export class TimePage implements OnDestroy {
  private readonly player = inject(TimeExamplePlayer);
  private readonly prefs = inject(MetronomePrefs);

  readonly examples = TIME_EXAMPLES;
  readonly pauses = TIME_PAUSES;
  readonly cards = TIME_CARDS;
  readonly agoges = AGOGES;
  readonly now = signal<Listening | null>(null);

  readonly tileWidth = timeTileWidth;

  /** Counts starts and stops, so a start still reading the tempo knows when it was overtaken. */
  private request = 0;

  private readonly visibilityChanged = (): void => {
    // Home, another app, the power button: the example stops, nothing sounds in the background.
    if (document.visibilityState === 'hidden') this.stop();
  };

  constructor() {
    addIcons({ arrowForward, play, stop });
    registerMaterialIcons();
    document.addEventListener('visibilitychange', this.visibilityChanged);
  }

  ionViewWillLeave(): void {
    this.stop();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.stop();
  }

  name(row: TimeSymbolRow): string {
    return row.names ? neumeNameKey(row.names) : '';
  }

  playing(example: TimeEquation | TimeSymbolRow): Listening | null {
    const now = this.now();
    return now?.example === example ? now : null;
  }

  /** The term of the sounding note (or rest), lit with its beat value; −1 when none. */
  litTerm(equation: TimeEquation): number {
    const now = this.playing(equation);
    return now && now.note >= 0 ? (noteTermIndices(equation)[now.note] ?? -1) : -1;
  }

  /** One dot per χρόνος of the example. */
  dots(example: TimeEquation | TimeSymbolRow): number[] {
    const rhythm = 'terms' in example ? example.rhythm : rowRhythm(example);
    return Array.from({ length: rhythmBeatCount(rhythm) }, (_, i) => i);
  }

  equalsAt(equation: TimeEquation): number {
    return equation.terms.findIndex((term) => term.isEquals);
  }

  /** The reveal of the «=» and the reading, worked out once per equation: the template asks on every change. */
  schedule(equation: TimeEquation): RevealSchedule {
    const schedule = REVEALS.get(equation);
    if (!schedule) throw new Error('an equation the page does not show');
    return schedule;
  }

  formOf(form: NeumeForm | undefined): NeumeForm {
    if (!form) throw new Error('a term without a form is the «=»');
    return form;
  }

  async toggleRow(row: TimeSymbolRow): Promise<void> {
    if (this.playing(row)) {
      this.stop();
      return;
    }
    const bpm = await this.tempo(false);
    if (bpm !== null) await this.listen(row, rowCues(row, bpm));
  }

  async toggleEquation(equation: TimeEquation): Promise<void> {
    if (this.playing(equation)) {
      this.stop();
      return;
    }
    const bpm = await this.tempo(false);
    if (bpm !== null) await this.listen(equation, equationCues(equation, bpm));
  }

  async slow(equation: TimeEquation): Promise<void> {
    const bpm = await this.tempo(true);
    if (bpm !== null) await this.listen(equation, equationCues(equation, bpm));
  }

  stop(): void {
    this.request++;
    this.player.stop();
    this.now.set(null);
  }

  /**
   * The tempo for a start asked for now, or null when a stop (leaving the page, the screen going off) or another start
   * came while the saved tempo was being read: that start is dropped, so nothing plays after the page is gone.
   */
  private async tempo(slow: boolean): Promise<number | null> {
    const request = ++this.request;
    const saved = await this.prefs.savedBpm();
    return request === this.request ? exampleTempo(saved, slow) : null;
  }

  private async listen(example: TimeEquation | TimeSymbolRow, cues: RhythmCue[]): Promise<void> {
    this.now.set({ example, note: -1, beat: -1 });
    const update = (change: Partial<Listening>): void =>
      this.now.update((now) => (now?.example === example ? { ...now, ...change } : now));
    await this.player.play(cues, {
      onNote: (note) => update({ note }),
      onBeat: (beat) => update({ beat }),
      onFinished: () => this.now.update((now) => (now?.example === example ? null : now)),
    });
  }
}
