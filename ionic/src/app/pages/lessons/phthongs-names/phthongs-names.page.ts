import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowForward, musicalNote, pause, play, trendingDown, trendingUp } from 'ionicons/icons';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import {
  BY_ALPHABET,
  OCTAVE,
  STAIRCASE_STEP_MS,
  STAIRCASE_TOP,
  nextStaircaseStep,
  phthongAt,
  phthongNameKey,
} from '../../../logic/lessons/phthong-scale';
import { PHTHONG_DISPLAY } from '../../../logic/music/phthong';
import drawables from '../../../theme/drawables.json';

/**
 * «Ονόματα Φθόγγων», ported from the native `PhthongsNamesScreen` and `PhthongStaircase` (ClickUp 1amndjntq9b): where
 * the names come from, the endless octave, the staircase that climbs and comes down, and the first exercise.
 */
@Component({
  selector: 'app-phthongs-names',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent, TheorySourceLineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './phthongs-names.page.html',
  styleUrl: './phthongs-names.page.scss',
})
export class PhthongsNamesPage {
  readonly letters = BY_ALPHABET.map((p) => ({ letter: PHTHONG_DISPLAY[p].sourceLetter, name: phthongNameKey(p) }));
  /** The octave and, as its own step, Νη again one octave up. */
  readonly octave = [...OCTAVE, phthongAt(OCTAVE.length)].map(phthongNameKey);
  /** Top to bottom: the highest tread first. */
  readonly treads = Array.from({ length: STAIRCASE_TOP + 1 }, (_, i) => STAIRCASE_TOP - i).map((position) => ({
    position,
    name: phthongNameKey(phthongAt(position)),
  }));
  readonly staircaseImage = drawables.phthongs_staircase.file;
  readonly exerciseImage = drawables.lesson1_exercise_1.file;

  readonly selectedOctave = signal(0);
  readonly step = signal(0);
  readonly ascending = signal(true);
  readonly playing = signal(false);

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    addIcons({ arrowForward, musicalNote, pause, play, trendingDown, trendingUp });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** The line of the source opens its page over this one, which stays: the climb does not go on behind it. */
  ionViewWillLeave(): void {
    this.stop();
  }

  togglePlay(): void {
    if (this.playing()) {
      this.stop();
      return;
    }
    this.playing.set(true);
    this.timer = setInterval(() => {
      const next = nextStaircaseStep(this.step(), this.ascending());
      this.step.set(next.step);
      this.ascending.set(next.ascending);
    }, STAIRCASE_STEP_MS);
  }

  /** A tread jumps straight to its phthong and stops the climb. */
  tapTread(position: number): void {
    this.stop();
    this.step.set(position);
  }

  private stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.playing.set(false);
  }
}
