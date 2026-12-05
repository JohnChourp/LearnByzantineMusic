import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { sparkles, stopwatch } from 'ionicons/icons';

import { BEAT_GROUPINGS, type BeatGrouping } from '../../../audio/metronome-beats';
import { LessonHeroComponent } from '../../../lessons/lesson-hero.component';
import drawables from '../../../theme/drawables.json';

import { BeatPulseComponent } from './beat-pulse.component';

/**
 * «Δίσημος, Τρίσημος, Τετράσημος», ported from the native `DuotrioquatroScreen` (ClickUp 1amndjntq9b): what the
 * groupings are with a 2·3·4 legend, a metronome that pulses the chosen grouping beside its neumes, the three
 * definitions framed beside their diagrams, and a practice tip.
 */
@Component({
  selector: 'app-duotrioquatro',
  standalone: true,
  imports: [IonContent, IonIcon, TranslocoPipe, LessonHeroComponent, BeatPulseComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './duotrioquatro.page.html',
  styleUrl: './duotrioquatro.page.scss',
})
export class DuotrioquatroPage {
  readonly groupings = BEAT_GROUPINGS;
  readonly selected = signal<BeatGrouping>(BEAT_GROUPINGS[0]);

  private readonly pulse = viewChild(BeatPulseComponent);

  constructor() {
    addIcons({ sparkles, stopwatch });
  }

  /** Leaving the page stops the metronome: nothing ticks or buzzes in the background. */
  ionViewWillLeave(): void {
    this.pulse()?.stop();
  }

  diagram(grouping: BeatGrouping): string {
    return (drawables as Record<string, { file: string }>)[grouping.diagram].file;
  }
}
