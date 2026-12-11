import { Injectable, inject } from '@angular/core';

import type { PageAssignments } from '../logic/lectern/page-assignments';
import { type DecodedPages, decodePages, encodePages } from '../logic/lectern/pages-codec';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

/** The native name of a PDF's page → ήχος map, by the SHA-256 of its bytes: frozen. */
export function lecternPagesKey(sha256: string): string {
  return `lectern_pages_${sha256}`;
}

/** The page → ήχος maps as they are stored, one per PDF; from the native `LecternPrefs` (ClickUp 1amndjntq9e, PR 5). */
@Injectable({ providedIn: 'root' })
export class LecternPages {
  private store: KeyValueStore = inject(AppPrefStores).settings;

  /** For tests: read and write [store] instead of the device's preferences. */
  useStore(store: KeyValueStore): void {
    this.store = store;
  }

  async load(sha256: string): Promise<DecodedPages> {
    return decodePages((await this.store.get({ key: lecternPagesKey(sha256) })).value);
  }

  /** An empty map is stored as one: natively its key goes, and both read as «no ήχος set». */
  async save(sha256: string, assignments: PageAssignments): Promise<void> {
    await this.store.set({ key: lecternPagesKey(sha256), value: encodePages(assignments) });
  }
}
