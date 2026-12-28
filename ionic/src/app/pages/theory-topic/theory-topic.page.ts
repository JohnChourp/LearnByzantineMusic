import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonContent } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { injectPageBack } from '../../lessons/page-back';
import { TheorySourceLineComponent } from '../../lessons/theory-source-line.component';
import { ALL_PHTHORA_SIGNS } from '../../logic/modes/phthorai';
import { theoryTextPieces } from '../../logic/modes/theory-text-segments';
import { findTopicLinks } from '../../logic/modes/theory-topic-links';
import { pathForLinkedTopic, resolveTopicPath, topicByKey } from '../../logic/modes/theory-topics';
import { theoryMatchRanges } from '../../logic/search/theory-search';
import { TheoryFavorites } from '../../modes/theory-favorites';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { AppTheme, xmlScreenVariables } from '../../settings/app-theme';
import { PhthoresComponent } from '../eight-modes/phthores.component';

import { AccidentalsComponent } from './accidentals.component';
import { SystemsComponent } from './systems.component';

/**
 * One theory page under «8 Ήχοι», ported from the native `TheoryTopicActivity` (ClickUp 1amndjntq9b): the menu, back
 * and the star, the breadcrumb and the title, and the body with its links to other pages. A page with no body yet is
 * a hub and shows no body card. The search that led here (`q`) is lit in the title and the body, by the same rule the
 * menu found the page with; a link keeps working under it. «Υφέσεις και διέσεις» and «Φθορές» have their signs in a card
 * of their own under the text, and «Πεντάχορδο ή τροχός» the two systems side by side, to see and to hear.
 *
 * `key` names the page (an unknown one is the first page), `path` is the trail that led here, comma-separated.
 * Natively a View screen on XML colours: under high contrast it keeps the dark palette (`xmlScreenVariables`).
 */
@Component({
  selector: 'app-theory-topic',
  templateUrl: 'theory-topic.page.html',
  styleUrl: 'theory-topic.page.scss',
  imports: [
    AccidentalsComponent,
    IonContent,
    NgTemplateOutlet,
    PhthoresComponent,
    SystemsComponent,
    TranslocoPipe,
    TheorySourceLineComponent,
  ],
  host: { '[style]': 'xmlColours()' },
})
export class TheoryTopicPage {
  private readonly transloco = inject(TranslocoService);
  private readonly favorites = inject(TheoryFavorites);
  private readonly navigation = inject(TheoryNavigation);
  private readonly theme = inject(AppTheme);

  readonly back = injectPageBack();

  readonly key = input<string>();
  readonly path = input<string>();
  readonly q = input<string>();

  readonly phthoraSigns = ALL_PHTHORA_SIGNS;
  readonly topic = computed(() => topicByKey(this.key()));
  readonly trail = computed(() => resolveTopicPath((this.path() ?? '').split(',').filter(Boolean), this.topic().key));
  readonly xmlColours = computed(() => xmlScreenVariables(this.theme.mode()));
  /** Null until the star is read. */
  readonly favorite = signal<boolean | null>(null);

  /** The texts in the current language; re-read when it changes. */
  private readonly lang = signal(this.transloco.getActiveLang());

  readonly breadcrumb = computed(() => {
    this.lang();
    const labels = [
      this.transloco.translate('eight_modes_navigation_home_title'),
      ...this.trail().map((key) => this.transloco.translate(`theory_topic_${key}_title`)),
    ];
    return labels.join(this.transloco.translate('eight_modes_breadcrumb_separator'));
  });

  readonly titlePieces = computed(() => {
    this.lang();
    const title = this.transloco.translate(`theory_topic_${this.topic().key}_title`);
    return theoryTextPieces(title, [], theoryMatchRanges(title, this.q() ?? ''));
  });

  readonly bodyPieces = computed(() => {
    this.lang();
    const { key } = this.topic();
    const body = this.transloco.translate(`theory_topic_${key}_body`);
    return theoryTextPieces(body, findTopicLinks(body, key), theoryMatchRanges(body, this.q() ?? ''));
  });

  private readonly systems = viewChild(SystemsComponent);

  constructor() {
    this.transloco.langChanges$.pipe(takeUntilDestroyed()).subscribe((lang) => this.lang.set(lang));
    effect(() => {
      const key = this.topic().key;
      this.favorite.set(null);
      void this.favorites.isFavorite(key).then((on) => {
        if (this.topic().key === key) this.favorite.set(on);
      });
    });
  }

  /** Ionic keeps the page alive under the next one: what it plays stops here. */
  ionViewWillLeave(): void {
    this.systems()?.stop();
  }

  /** The star shows what the store says, never a local flip, so a refused toggle cannot show as done. */
  async toggleFavorite(): Promise<void> {
    this.favorite.set(await this.favorites.toggle(this.topic().key));
  }

  openMenu(): void {
    void this.navigation.showMenu(this.topic().key);
  }

  openLink(topicKey: string): void {
    void this.navigation.openTopic(topicKey, pathForLinkedTopic(this.trail(), topicKey));
  }
}
