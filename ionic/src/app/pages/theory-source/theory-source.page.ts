import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';

/** What the app shows or plays as theory without the book: the main ones, each with its reason. */
export const NOT_FROM_THE_BOOK = [
  'theory_source_ours_apichimata',
  'theory_source_ours_moria',
  'theory_source_ours_names',
  'theory_source_ours_scales',
  'theory_source_ours_chroai',
  'theory_source_ours_phthores',
  'theory_source_ours_pitch',
  'theory_source_ours_judging',
  'theory_source_ours_exercises',
  'theory_source_ours_lessons',
] as const;

/**
 * «Πηγή της θεωρίας» (ClickUp 1amndjnwycv, owner's choice 2026-12-23): the book of the 1881 Committee, what the app takes
 * from it and what is the app's own. It opens from «Ρυθμίσεις» and from the line under every page of theory
 * (`TheorySourceLineComponent`). Theory only: where the calendar's data comes from is never named in the app.
 * Ionic only.
 */
@Component({
  selector: 'app-theory-source',
  standalone: true,
  imports: [IonContent, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './theory-source.page.html',
  styleUrl: './theory-source.page.scss',
})
export class TheorySourcePage {
  readonly ours = NOT_FROM_THE_BOOK;
}
