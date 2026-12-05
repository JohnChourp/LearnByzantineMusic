import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ModalController, NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import { ComingSoon } from '../coming-soon';
import { buildNavigationEntries } from '../logic/modes/navigation-search';
import { pathForMenuTopic } from '../logic/modes/theory-topics';

import { PagesMenuComponent, type PagesMenuChoice } from './pages-menu';
import { TheoryFavorites } from './theory-favorites';

/** The texts the «8 Ήχοι» row searches, as the native `EightModesNavigation.entries`. */
const HOME_SEARCH_PARTS = [
  'eight_modes_navigation_home_title',
  'eight_modes_page_title',
  'eight_modes_page_subtitle',
  'eight_modes_current_mode_title',
];

/**
 * The theory pages' navigation, ported from the native `EightModesNavigation` (ClickUp 1amndjntq9b): a page opens at
 * `/theory/<key>` with its breadcrumb trail in `path` and the search that found it in `q`.
 */
@Injectable({ providedIn: 'root' })
export class TheoryNavigation {
  private readonly modals = inject(ModalController);
  private readonly nav = inject(NavController);
  private readonly transloco = inject(TranslocoService);
  private readonly favorites = inject(TheoryFavorites);
  private readonly comingSoon = inject(ComingSoon);
  /** The menu being opened or shown, till it closes. */
  private menu: Promise<void> | null = null;

  openTopic(topicKey: string, pathTopicKeys: readonly string[], highlightQuery?: string): Promise<boolean> {
    const q = highlightQuery?.trim() ? highlightQuery : undefined;
    return this.nav.navigateForward(['/theory', topicKey], { queryParams: { path: pathTopicKeys.join(','), q } });
  }

  /**
   * The pages menu, over the page [selectedTopicKey] (null: the «8 Ήχοι» page or the home). The «8 Ήχοι» row goes
   * there only when [canOpenEightModesHome]: from that page it is where you already are.
   */
  showMenu(selectedTopicKey: string | null, canOpenEightModesHome = selectedTopicKey !== null): Promise<void> {
    // A second tap while it opens or is open: one menu, as one dialog would cover the button.
    this.menu ??= this.openMenu(selectedTopicKey, canOpenEightModesHome).finally(() => (this.menu = null));
    return this.menu;
  }

  private async openMenu(selectedTopicKey: string | null, canOpenEightModesHome: boolean): Promise<void> {
    const t = (key: string) => this.transloco.translate(key);
    const entries = buildNavigationEntries(
      t('eight_modes_navigation_home_menu_title'),
      HOME_SEARCH_PARTS.map(t),
      new Set(await this.favorites.favorites()),
      {
        title: (topic) => t(`theory_topic_${topic.key}_title`),
        body: (topic) => t(`theory_topic_${topic.key}_body`),
      },
    );
    const modal = await this.modals.create({
      component: PagesMenuComponent,
      componentProps: { entries, selectedTopicKey },
      cssClass: 'lbm-pages-menu',
    });
    await modal.present();
    // The native dialog's `requestFocus`, in a browser only. In the app's WebView a field focused in code opens the
    // keyboard at the next touch, and that first tap on a row lands under it instead (review of PR 210).
    if (!Capacitor.isNativePlatform()) {
      requestAnimationFrame(() => modal.querySelector<HTMLInputElement>('input')?.focus());
    }
    const { data, role } = await modal.onDidDismiss<PagesMenuChoice>();
    if (role !== 'choose' || !data) return;
    const topicKey = data.entry.topicKey ?? null;
    if (topicKey === null) {
      // The «8 Ήχοι» page comes in PR 5 of subtask 07.
      if (canOpenEightModesHome) await this.comingSoon.show();
      return;
    }
    if (topicKey === selectedTopicKey) return;
    await this.openTopic(topicKey, pathForMenuTopic(topicKey), data.query);
  }
}
