import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { type Martyria, TESTIMONY_ROW } from '../../../logic/theory/testimonies';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';

/**
 * «Μαρτυρίες», ported from the native `TestimoniesScreen` (ClickUp 1amndjntq9b): what the martyria signs are, that they
 * are not sung, and the octave Νη → Νη΄, whose columns open a card with the sign and the modes that start there. Nothing on
 * the page makes a sound, as «οι μαρτυρίες δεν ψέλνονται».
 */
@Component({
  selector: 'app-testimonies',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent, TheorySourceLineComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './testimonies.page.html',
  styleUrl: './testimonies.page.scss',
})
export class TestimoniesPage {
  readonly row = TESTIMONY_ROW;
  readonly selected = signal(-1);
  /** The last column shown, kept while its card closes. */
  readonly shown = signal<Martyria | null>(null);

  constructor() {
    registerMaterialIcons();
  }

  src(item: Martyria): string {
    return (drawables as Record<string, { file: string }>)[item.drawable].file;
  }

  /** A column opens its card; the open one closes it. */
  toggle(index: number): void {
    const next = this.selected() === index ? -1 : index;
    this.selected.set(next);
    if (next >= 0) this.shown.set(this.row[next]);
  }
}
