import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../../lessons/theory-source-line.component';
import {
  CARRIED_COMPOSITIONS,
  CLIMBING_LEGEND,
  DIGORGO_COMPOSITIONS,
  DIGORGO_TIMING_COMBINED,
  DIGORGO_TIMING_PARTS,
  GORGO_COMPOSITIONS,
  LEAP_COMPOSITIONS,
  SIMPLE_COMPOSITIONS,
} from '../../../logic/theory/climbing-compositions';
import { NEUMES, NEUME_KIND_DESCRIPTION, type Neume, neumeNameKey } from '../../../logic/theory/neume';
import drawables from '../../../theme/drawables.json';
import { registerMaterialIcons } from '../../../theme/material-icons';

import { ClimbingRowComponent } from './climbing-row.component';

/**
 * «Συνθέσεις ανάβασης», ported from the native `ClimbingCompositionsScreen` (ClickUp 1amndjntq9b): what a composition is,
 * a legend of every sign, then the base compositions, the rest of the table of § 19 of the 1881 Committee, the γοργόν and
 * the δίγοργον, each written character opening into the simpler neumes it is read as, the δίγοργον's timing strip, and a
 * tip. The native «Stairs» icon has no ionicon; the rising bars stand in for it.
 */
@Component({
  selector: 'app-climbing',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    ClimbingRowComponent,
    TheorySourceLineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './climbing.page.html',
  styleUrl: './climbing.page.scss',
})
export class ClimbingPage {
  readonly legend = CLIMBING_LEGEND;
  readonly simple = SIMPLE_COMPOSITIONS;
  /** The rest of the table of § 19 of the 1881 Committee, only in this app (ClickUp 1amndjnwyc2). */
  readonly table = [
    { id: 'leaps', compositions: LEAP_COMPOSITIONS },
    { id: 'over', compositions: CARRIED_COMPOSITIONS },
  ];
  readonly gorgo = GORGO_COMPOSITIONS;
  readonly digorgo = DIGORGO_COMPOSITIONS;
  readonly timingCombined = DIGORGO_TIMING_COMBINED;
  readonly timingParts = DIGORGO_TIMING_PARTS;

  readonly gorgoReplay = signal(0);
  readonly digorgoReplay = signal(0);

  constructor() {
    registerMaterialIcons();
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
}
