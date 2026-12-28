import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { type Martyria, type MartyriaGroup, TESTIMONY_GROUPS } from '../../../logic/theory/testimonies';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';

/**
 * «Μαρτυρίες», ported from the native `TestimoniesScreen` (ClickUp 1amndjntq9b): what the martyria signs are, that they
 * are not sung, and all fifteen of the 1881 Committee in their three positions (1amndjnwyc3; the native page has eight).
 * A testimony opens a card under its own row, with the sign and the modes that start there. Nothing on the page makes a
 * sound, as «οι μαρτυρίες δεν ψέλνονται».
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
  readonly groups = TESTIMONY_GROUPS;
  readonly selected = signal<Martyria | null>(null);
  /** The last testimony each row showed, kept while its card closes. */
  readonly shown = signal<Partial<Record<MartyriaGroup['position'], Martyria>>>({});

  constructor() {
    registerMaterialIcons();
  }

  src(item: Martyria): string {
    return (drawables as Record<string, { file: string }>)[item.drawable].file;
  }

  isOpen(group: MartyriaGroup): boolean {
    const selected = this.selected();
    return selected !== null && group.row.includes(selected);
  }

  /** A testimony opens its card and closes the one before; the open one closes its own. */
  toggle(group: MartyriaGroup, item: Martyria): void {
    if (this.selected() === item) {
      this.selected.set(null);
      return;
    }
    this.selected.set(item);
    this.shown.update((shown) => ({ ...shown, [group.position]: item }));
  }
}
