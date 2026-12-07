import { Component, inject, signal } from '@angular/core';
import { IonContent, ModalController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { type NavigationEntry, filterNavigationEntries } from '../logic/modes/navigation-search';

/** What a row of the menu gives back: the row, and the search that found it, for the page to light up. */
export interface PagesMenuChoice {
  readonly entry: NavigationEntry;
  readonly query: string;
}

/**
 * «Σελίδες 8 Ήχων», the pages menu with its search over titles and bodies, ported from the native
 * `EightModesNavigation.showMenu` dialog (ClickUp 1amndjntq9b). [selectedTopicKey] is the page it was opened on, null
 * for the «8 Ήχοι» page or the home; its row is ticked.
 */
@Component({
  selector: 'app-pages-menu',
  templateUrl: 'pages-menu.html',
  styleUrl: 'pages-menu.scss',
  imports: [IonContent, TranslocoPipe],
})
export class PagesMenuComponent {
  private readonly modals = inject(ModalController);

  // Plain fields, not signal inputs: Ionic's `componentProps` assigns them as properties.
  entries: readonly NavigationEntry[] = [];
  selectedTopicKey: string | null = null;

  readonly query = signal('');

  visible(): NavigationEntry[] {
    return filterNavigationEntries(this.entries, this.query());
  }

  isSelected(entry: NavigationEntry): boolean {
    return (entry.topicKey ?? null) === this.selectedTopicKey;
  }

  search(value: string): void {
    this.query.set(value);
  }

  choose(entry: NavigationEntry): void {
    void this.modals.dismiss({ entry, query: this.query() } satisfies PagesMenuChoice, 'choose');
  }
}
