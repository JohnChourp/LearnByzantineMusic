import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { NeumeStackComponent } from '../../../lessons/neume-stack.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { tween } from '../../../logic/motion/fast-out-slow-in';
import {
  type IntervalCharacter,
  formBase,
  intervalLesson,
  maxVoices,
  voicesLabelKey,
} from '../../../logic/theory/intervals';
import { NEUMES, NEUME_KIND_DESCRIPTION, type Neume, neumeNameKey } from '../../../logic/theory/neume';
import type { NeumeForm } from '../../../logic/theory/neume-form';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';
import { ClimbingRowComponent } from '../climbing/climbing-row.component';

/** A rung of the ladder, 44 px, as the native `RUNG_HEIGHT`. */
export const RUNG_PX = 44;

/**
 * «Ανιόντες» and «Κατιόντες», ported from the native `AscentsScreen` and `DescentsScreen` (ClickUp 1amndjntq9b), one
 * page as the two mirror each other: what the characters are, a ladder the voice climbs or drops by the picked
 * character's φωνές, the simple characters, the leaps and how each is written, and a tip. The route's `direction` picks
 * which. «Κατιόντες» also have «Συνεχείς καταβάσεις», only in this app (ClickUp 1amndjnwyc1).
 */
@Component({
  selector: 'app-intervals',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    NeumeStackComponent,
    ClimbingRowComponent,
    TheorySourceLineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './intervals.page.html',
  styleUrl: './intervals.page.scss',
})
export class IntervalsPage {
  readonly lesson = intervalLesson(inject(ActivatedRoute).snapshot.data['direction']);
  readonly up = this.lesson.direction === 'UP';
  readonly p = this.lesson.prefix;
  readonly top = maxVoices(this.lesson.characters);
  readonly rungPx = RUNG_PX;
  readonly trackPx = RUNG_PX * (this.top + 1);
  /** The rungs, as the labels list them: top down going up, the start first going down. */
  readonly rungs = Array.from({ length: this.top + 1 }, (_, i) => (this.up ? this.top - i : i));

  readonly picked = signal<IntervalCharacter>(this.lesson.characters.find((c) => c.neume === this.lesson.firstPicked)!);
  /** How far the marker has gone, in φωνές; it moves frame by frame, so the rungs light up as it passes them. */
  readonly reached = signal(0);
  readonly leapIndex = signal(0);
  readonly leap = computed(() => this.lesson.leaps[this.leapIndex()]);

  private stopTween: () => void = () => undefined;

  constructor() {
    registerMaterialIcons();
    inject(DestroyRef).onDestroy(() => this.stopTween());
    this.run();
  }

  /** Picking always restarts the move, even between characters of equal φωνές. */
  pick(character: IntervalCharacter): void {
    this.picked.set(character);
    this.run();
  }

  run(): void {
    const target = this.picked().voices;
    this.stopTween();
    this.stopTween = tween(0, target, 220 * (target + 1), (v) => this.reached.set(v));
  }

  /** Where the 10 px tick of [level] sits, from the ladder's start: the rung's middle. */
  tickAt(level: number): number {
    return RUNG_PX * level + RUNG_PX / 2 - 5;
  }

  /** Where the 26 px marker sits, from the ladder's start. */
  markerAt(): number {
    return RUNG_PX * this.reached() + RUNG_PX / 2 - 13;
  }

  /** The filled path, from the start to the marker's middle. */
  fillPx(): number {
    return RUNG_PX * this.reached() + RUNG_PX / 2;
  }

  lit(level: number): boolean {
    return level <= this.reached() + 0.5;
  }

  name(neume: Neume): string {
    return neumeNameKey(neume);
  }

  description(neume: Neume): string {
    return NEUME_KIND_DESCRIPTION[NEUMES[neume].kind];
  }

  src(neume: Neume): string {
    return (drawables as Record<string, { file: string }>)[NEUMES[neume].drawable].file;
  }

  label(voices: number): string {
    return voicesLabelKey(this.lesson.direction, voices);
  }

  rungLabel(level: number): string {
    return !this.up && level === 0 ? 'descents_start' : this.label(level);
  }

  badge(voices: number): string {
    if (this.up) return voices === 0 ? '0' : `+${voices}`;
    return `-${voices}`;
  }

  caption(): string {
    return this.up && this.picked().voices === 0 ? 'ascents_interactive_caption_zero' : `${this.p}_interactive_caption`;
  }

  base(form: NeumeForm): string {
    return neumeNameKey(formBase(form));
  }
}
