import { Injectable, inject, signal } from '@angular/core';

import {
  type Added,
  type LecternLibrary,
  addToLibrary,
  decodeLibrary,
  encodeLibrary,
  openedInLibrary,
  withLastPage,
} from '../logic/lectern/lectern-library';
import { AppPrefStores } from '../prefs/pref-stores';
import type { KeyValueStore } from '../settings/app-language';

import { type LecternPdfPlugin, LecternPdfs } from './lectern-pdf-plugin';

export const LECTERN_LIBRARY_KEY = 'lectern_library';

/**
 * The lectern's library as it is stored on this phone, with its lasting access to each PDF; from the native
 * `LecternPrefs` and `ContentResolverGrants` (ClickUp 1amndjntq9e, PR 3). The files themselves are never touched.
 */
@Injectable({ providedIn: 'root' })
export class LecternShelf {
  private store: KeyValueStore = inject(AppPrefStores).device;
  private pdfs: LecternPdfPlugin = LecternPdfs;
  private now = (): number => Date.now();
  private last: Promise<unknown> = Promise.resolve();
  private readonly current = signal<LecternLibrary | null>(null);

  /** Null until it is read. */
  readonly library = this.current.asReadonly();

  /** For tests: the store, the plugin and the clock. */
  useParts(parts: { store: KeyValueStore; pdfs: LecternPdfPlugin; now: () => number }): void {
    this.store = parts.store;
    this.pdfs = parts.pdfs;
    this.now = parts.now;
  }

  load(): Promise<LecternLibrary> {
    return this.change((library) => library);
  }

  /** Adds a PDF just picked, or brings it to the top when it is already here. */
  async add(pdf: { uri: string; title: string }): Promise<Added> {
    let outcome: Added = 'not_kept';
    await this.change(async (library) => {
      const added = await addToLibrary(library, pdf, this.now(), async (uri) => (await this.pdfs.keep({ uri })).kept);
      outcome = added.outcome;
      return added.library;
    });
    return outcome;
  }

  async opened(uri: string): Promise<void> {
    await this.change((library) => openedInLibrary(library, uri, this.now()));
  }

  async leftAt(uri: string, pageIndex: number): Promise<void> {
    await this.change((library) => withLastPage(library, uri, pageIndex));
  }

  /** Forgets [uri] and gives its access back; its page → ήχος map stays, for when it is added again. */
  async remove(uri: string): Promise<void> {
    await this.change(
      (library) =>
        library.some((entry) => entry.uri === uri) ? library.filter((entry) => entry.uri !== uri) : library,
      // Only once the list is stored without it: an entry left there must still open.
      () =>
        this.pdfs.release({ uri }).catch((error: unknown) => console.error('The access was not given back.', error)),
    );
  }

  /**
   * Runs [next] on the library and stores what it returns, one change after the other, then runs [stored] if that
   * changed it. A library that could not be read is never written over, and one that could not be stored is not shown.
   */
  private change(
    next: (library: LecternLibrary) => LecternLibrary | Promise<LecternLibrary>,
    stored?: () => Promise<void>,
  ): Promise<LecternLibrary> {
    const run = this.last.then(async () => {
      const before = this.current() ?? decodeLibrary((await this.store.get({ key: LECTERN_LIBRARY_KEY })).value);
      const after = await next(before);
      if (after !== before) await this.store.set({ key: LECTERN_LIBRARY_KEY, value: encodeLibrary(after) });
      this.current.set(after);
      if (after !== before) await stored?.();
      return after;
    });
    this.last = run.catch(() => undefined);
    return run;
  }
}
