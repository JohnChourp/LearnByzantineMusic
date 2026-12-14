import { registerPlugin } from '@capacitor/core';

import { LEARNING_DATA_MAX_CHARS, LEARNING_DATA_MIME_TYPE } from '../prefs/learning-data-file';

/**
 * The two system pickers of the «Δεδομένα μάθησης» file (ClickUp 1amndjntq9f, PR 3), from the native
 * `SaveLearningDataFile` and `OpenLearningDataFile`: `android/.../settings/LearningDataFilesPlugin.kt` and
 * `ios/App/App/LearningDataFilesPlugin.swift`. On Android both open in the notes' backup folder when there is one
 * ([folder]), so the file lands next to the notes' snapshots; the iPhone's Files opens where it was last.
 */
export interface LearningDataFilesPlugin {
  /** «Save as» for [text], suggesting [fileName]; `written` is false when the chosen file could not be written. */
  save(options: {
    fileName: string;
    text: string;
    folder?: string;
  }): Promise<{ cancelled: true } | { cancelled: false; written: boolean }>;
  /**
   * «Open» for one file, and its text: cut a little past the import's limit, so a huge file is refused rather than
   * read whole. Rejects with `READ_FAILED` when it cannot be read.
   */
  open(options: { folder?: string }): Promise<{ cancelled: true } | { cancelled: false; text: string }>;
}

/** In a browser (development and the e2e tests): a download, and the browser's own file chooser. */
/** How long after the page's focus returns a chosen file's `change` may still come. */
const CHOOSER_CLOSED_MS = 1000;

export class WebLearningDataFiles implements LearningDataFilesPlugin {
  constructor(private readonly document: Document = globalThis.document) {}

  save(options: { fileName: string; text: string }): Promise<{ cancelled: false; written: boolean }> {
    const url = URL.createObjectURL(new Blob([options.text], { type: LEARNING_DATA_MIME_TYPE }));
    const link = this.document.createElement('a');
    link.href = url;
    link.download = options.fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
    return Promise.resolve({ cancelled: false, written: true });
  }

  open(): Promise<{ cancelled: true } | { cancelled: false; text: string }> {
    return new Promise((resolve, reject) => {
      const input = this.document.createElement('input');
      input.type = 'file';
      input.accept = `${LEARNING_DATA_MIME_TYPE},.json,text/plain`;
      let answered = false;
      const closed = () => {
        if (!answered) resolve({ cancelled: true });
      };
      input.addEventListener('cancel', closed);
      // A browser without the input's `cancel` event: the page gets its focus back when the chooser closes, and a
      // chosen file's `change` comes within a moment of it.
      this.document.defaultView?.addEventListener('focus', () => setTimeout(closed, CHOOSER_CLOSED_MS), { once: true });
      input.addEventListener('change', () => {
        answered = true;
        const file = input.files?.[0];
        if (!file) {
          resolve({ cancelled: true });
          return;
        }
        file
          .slice(0, (LEARNING_DATA_MAX_CHARS + 1) * 4)
          .text()
          .then((text) => resolve({ cancelled: false, text }))
          .catch(() => reject(Object.assign(new Error('The file could not be read'), { code: 'READ_FAILED' })));
      });
      input.click();
    });
  }
}

export const LearningDataFiles = registerPlugin<LearningDataFilesPlugin>('LearningDataFiles', {
  web: () => new WebLearningDataFiles(),
});
