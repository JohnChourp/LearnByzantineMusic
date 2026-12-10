import { Injectable, inject, signal } from '@angular/core';

import { HymnRecordings } from './hymn-recordings';

/**
 * The recordings folder as one page of the Anastasimatarion sees it (ClickUp 1amndjntq9d): the native pages look for
 * it and list it on every `onResume`, and these look for it and scan it on every [look]. Each page provides its own.
 */
@Injectable()
export class HymnFolderWatch {
  private readonly recordings = inject(HymnRecordings);

  /** Undefined until the app has looked; null with none, or with one that cannot be read now. */
  readonly folder = signal<string | null | undefined>(undefined);
  /** A look has ended, with a scan or with no folder to scan: from here on, what the index lacks is not there. */
  readonly settled = signal(false);

  private looks = 0;
  /** The newest look that found out whether there is a folder: only what it says counts. */
  private answered = 0;

  /** Looks for the folder, then scans it. */
  async look(): Promise<void> {
    const look = ++this.looks;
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
    this.settled.set(true);
  }

  /** A folder that could be looked up but not read is none, as in the native `rootFolder()`. */
  private show(folder: string | null): void {
    this.folder.set(folder !== null && this.recordings.readable(folder) ? folder : null);
  }
}
