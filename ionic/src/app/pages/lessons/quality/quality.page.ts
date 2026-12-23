import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { warningOutline } from 'ionicons/icons';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { NeumeStackComponent } from '../../../lessons/neume-stack.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import { NEUMES, NEUME_KIND_DESCRIPTION, type Neume, neumeNameKey } from '../../../logic/theory/neume';
import { QUALITY_LEGEND, QUALITY_SIGNS, type QualitySign } from '../../../logic/theory/quality-signs';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';

import { QualityExampleComponent } from './quality-example.component';

/**
 * «Ποιότητος», ported from the native `QualityScreen` (ClickUp 1amndjntq9b): what the quality signs are, a legend of the
 * neumes the examples use, a card for each of the eight signs with its glyph pulsing in crimson and worked examples that
 * open the written character into the neumes it is read as, and a closing tip.
 */
@Component({
  selector: 'app-quality',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    NeumeStackComponent,
    QualityExampleComponent,
    TheorySourceLineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quality.page.html',
  styleUrl: './quality.page.scss',
})
export class QualityPage {
  readonly signs = QUALITY_SIGNS;
  readonly legend = QUALITY_LEGEND;
  /** Each card's «replay» count, by its place. */
  readonly replays = signal<readonly number[]>(QUALITY_SIGNS.map(() => 0));

  constructor() {
    addIcons({ warningOutline });
    registerMaterialIcons();
  }

  name(neume: Neume): string {
    return neumeNameKey(neume);
  }

  /** The TalkBack text of a sign: «Νεύμα: …» or «Σημάδι ποιότητος: …». */
  description(neume: Neume): string {
    return NEUME_KIND_DESCRIPTION[NEUMES[neume].kind];
  }

  drawable(neume: Neume): string {
    return NEUMES[neume].drawable;
  }

  src(drawable: string): string {
    return (drawables as Record<string, { file: string }>)[drawable].file;
  }

  replayable(sign: QualitySign): boolean {
    return sign.examples.some((example) => example.parts.length > 0);
  }

  replay(index: number): void {
    this.replays.update((all) => all.map((n, i) => (i === index ? n + 1 : n)));
  }
}
