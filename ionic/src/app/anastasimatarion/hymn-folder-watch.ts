import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';

import { HymnRecordings } from './hymn-recordings';

/**
 * The recordings folder as one page of the Anastasimatarion sees it (ClickUp 1amndjntq9d): the native pages look for
 * it and list it on every `onResume`, and these look for it and scan it on every [look]. Each page provides its own,
 * looks in its `ionViewWillEnter`, and says when it is [shown].
 */
@Injectable()
export class HymnFolderWatch {
  private readonly recordings = inject(HymnRecordings);

  /** Undefined until the app has looked; null with none, or with one that cannot be read now. */
  readonly folder = signal<string | null | undefined>(undefined);
  /** What [folder] was when a look last ended, with a scan or with no folder to scan. */
  private readonly looked = signal<string | null | undefined>(undefined);
  /** A look at this [folder] has ended: from here on, what the index lacks is not there. */
  readonly settled = computed(() => this.folder() !== undefined && this.folder() === this.looked());

  /**
   * The page is on screen, from its `ionViewDidEnter` to its `ionViewDidLeave`: a swipe back to it that is let go of
   * sends `ionViewWillEnter` alone, and leaves it under the other page.
   */
  readonly shown = signal(false);

  private looks = 0;
  /** The newest look that found out whether there is a folder: only what it says counts. */
  private answered = 0;
  /** [HymnRecordings.saves] when the last look began. */
  private savesSeen = 0;

  constructor() {
    // A recording can still be on its way to the folder when its page has been left and this one has looked.
    effect(() => {
      const saves = this.recordings.saves();
      if (this.shown() && saves !== this.savesSeen) untracked(() => void this.look());
    });
  }

  /** Looks for the folder, then scans it. */
  async look(): Promise<void> {
    const look = ++this.looks;
    this.savesSeen = untracked(this.recordings.saves);
    const folder = await this.recordings.folder();
    // Not known: what an earlier look said stands, and so does one that has yet to answer.
    if (folder === undefined || look < this.answered) return;
    this.answered = look;
    this.show(folder);
    if (folder !== null) {
      await this.recordings.scan(folder);
      if (look !== this.answered) return;
      this.show(folder);
    }
    this.looked.set(this.folder());
  }

  /** A folder that could be looked up but not read is none, as in the native `rootFolder()`. */
  private show(folder: string | null): void {
    this.folder.set(folder !== null && this.recordings.readable(folder) ? folder : null);
  }
}
