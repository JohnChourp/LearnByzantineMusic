import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonContent, IonRouterOutlet, NavController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { theoryTextPieces } from '../../logic/modes/theory-text-segments';
import { findTopicLinks } from '../../logic/modes/theory-topic-links';
import { pathForLinkedTopic, resolveTopicPath, topicByKey } from '../../logic/modes/theory-topics';
import { theoryMatchRanges } from '../../logic/search/theory-search';
import { TheoryFavorites } from '../../modes/theory-favorites';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { AppTheme, xmlScreenVariables } from '../../settings/app-theme';

/**
 * One theory page under «8 Ήχοι», ported from the native `TheoryTopicActivity` (ClickUp 1amndjntq9b): the menu, back
 * and the star, the breadcrumb and the title, and the body with its links to other pages. A page with no body yet is
 * a hub and shows no body card. The search that led here (`q`) is lit in the title and the body, by the same rule the
 * menu found the page with; a link keeps working under it.
 *
 * `key` names the page (an unknown one is the first page), `path` is the trail that led here, comma-separated.
 * Natively a View screen on XML colours: under high contrast it keeps the dark palette (`xmlScreenVariables`).
 */
@Component({
  selector: 'app-theory-topic',
  templateUrl: 'theory-topic.page.html',
  styleUrl: 'theory-topic.page.scss',
  imports: [IonContent, NgTemplateOutlet, TranslocoPipe],
  host: { '[style]': 'xmlColours()' },
})
export class TheoryTopicPage {
  private readonly transloco = inject(TranslocoService);
  private readonly favorites = inject(TheoryFavorites);
  private readonly navigation = inject(TheoryNavigation);
  private readonly nav = inject(NavController);
  private readonly outlet = inject(IonRouterOutlet, { optional: true });
  private readonly theme = inject(AppTheme);

  readonly key = input<string>();
  readonly path = input<string>();
  readonly q = input<string>();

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

  /** Null for a hub page. */
  readonly bodyPieces = computed(() => {
    this.lang();
    const topic = this.topic();
    if (!topic.hasBody) return null;
    const body = this.transloco.translate(`theory_topic_${topic.key}_body`);
    return theoryTextPieces(body, findTopicLinks(body, topic.key), theoryMatchRanges(body, this.q() ?? ''));
  });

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

  /** The star shows what the store says, never a local flip, so a refused toggle cannot show as done. */
  async toggleFavorite(): Promise<void> {
    this.favorite.set(await this.favorites.toggle(this.topic().key));
  }

  openMenu(): void {
    void this.navigation.showMenu(this.topic().key);
  }

  /** `finish()`: the screen under it, or the home when there is none (a page opened first, after a reload). */
  back(): void {
    if (this.outlet?.canGoBack()) void this.nav.back();
    else void this.nav.navigateRoot('/', { animationDirection: 'back' });
  }

  openLink(topicKey: string): void {
    void this.navigation.openTopic(topicKey, pathForLinkedTopic(this.trail(), topicKey));
  }
}
