import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ModalController, NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import { EIGHT_MODES_ROUTE } from '../learning/lesson-screens';
import { buildNavigationEntries } from '../logic/modes/navigation-search';
import { pathForMenuTopic } from '../logic/modes/theory-topics';
import { AppTheme, xmlScreenVariables } from '../settings/app-theme';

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
  private readonly theme = inject(AppTheme);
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
    // A View dialog on XML colours natively, wherever it opens: under high contrast, the dark palette.
    for (const [name, value] of Object.entries(xmlScreenVariables(this.theme.mode()))) {
      modal.style.setProperty(name, value);
    }
    await modal.present();
    // The native dialog's `requestFocus`: the cursor in the field, the keyboard down until it is tapped. Focused in
    // code right after the tap that opened the menu, the field opens the keyboard at once in the app's WebView (07
    // re-check), so it is focused with no keyboard (`inputmode="none"`) and gets its keyboard back at its own first
    // touch. A field focused in code also opens the keyboard at the next touch, and that first tap on a row landed
    // under it (review of PR 210), so a first touch anywhere else takes the focus away before its tap.
    const field = modal.querySelector<HTMLInputElement>('input');
    if (field) field.inputMode = 'none';
    requestAnimationFrame(() => field?.focus());
    if (field) {
      const onFirstTouch = (event: PointerEvent) => {
        modal.removeEventListener('pointerdown', onFirstTouch, true);
        field.inputMode = 'text';
        if (event.target !== field && Capacitor.isNativePlatform()) field.blur();
      };
      modal.addEventListener('pointerdown', onFirstTouch, true);
    }
    const { data, role } = await modal.onDidDismiss<PagesMenuChoice>();
    if (role !== 'choose' || !data) return;
    const topicKey = data.entry.topicKey ?? null;
    if (topicKey === null) {
      if (canOpenEightModesHome) await this.nav.navigateForward(EIGHT_MODES_ROUTE);
      return;
    }
    if (topicKey === selectedTopicKey) return;
    await this.openTopic(topicKey, pathForMenuTopic(topicKey), data.query);
  }
}
