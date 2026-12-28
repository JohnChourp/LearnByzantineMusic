import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { type Martyria, type MartyriaGroup, TESTIMONY_GROUPS } from '../../../logic/theory/testimonies';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';

import { GenusTestimoniesComponent } from './genus-testimonies.component';
import { OpeningTestimoniesComponent } from './opening-testimonies.component';

/**
 * «Μαρτυρίες», ported from the native `TestimoniesScreen` (ClickUp 1amndjntq9b): what the martyria signs are, that they
 * are not sung, and all fifteen of the 1881 Committee in their three positions (1amndjnwyc3; the native page has eight).
 * A testimony opens a card under its own row, with the sign and the modes that start there. Each row keeps its own card,
 * so that the page does not move under the finger and the same φθόγγος can be compared in two positions. Under them are
 * the ones of the chromatic and the enharmonic genus, and then the signs at the start of a hymn, one ήχος after the other. Nothing on the page makes a sound, as «οι μαρτυρίες δεν
 * ψέλνονται».
 */
@Component({
  selector: 'app-testimonies',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    GenusTestimoniesComponent,
    LessonHeroComponent,
    OpeningTestimoniesComponent,
    TheorySourceLineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './testimonies.page.html',
  styleUrl: './testimonies.page.scss',
})
export class TestimoniesPage {
  readonly groups = TESTIMONY_GROUPS;
  /** The open testimony of each row, if any. */
  readonly open = signal<Partial<Record<MartyriaGroup['position'], Martyria>>>({});
  /** The last testimony each row showed, kept while its card closes. */
  readonly shown = signal<Partial<Record<MartyriaGroup['position'], Martyria>>>({});

  constructor() {
    registerMaterialIcons();
  }

  src(item: Martyria): string {
    return (drawables as Record<string, { file: string }>)[item.drawable].file;
  }

  /** A testimony takes the card of its row; the open one closes it. */
  toggle({ position }: MartyriaGroup, item: Martyria): void {
    const closes = this.open()[position] === item;
    this.open.update((open) => ({ ...open, [position]: closes ? undefined : item }));
    if (!closes) this.shown.update((shown) => ({ ...shown, [position]: item }));
  }
}
