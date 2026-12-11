import { registerPlugin } from '@capacitor/core';

/** Why a PDF did not open: the names of the native `LecternOpenFailure`. */
export type LecternOpenFailure = 'NO_ACCESS' | 'NOT_FOUND' | 'PASSWORD_PROTECTED' | 'DAMAGED' | 'UNREADABLE';

/** A PDF that is open; `document` is its number in the calls below. */
export interface OpenedPdf {
  document: number;
  pageCount: number;
  /** Of the file's bytes: the name of its page → ήχος map, `lectern_pages_<sha256>`. */
  sha256: string;
}

/**
 * The user's own PDFs, drawn by the phone's own reader (ClickUp 1amndjntq9e, PR 3): `android/.../lectern/
 * LecternPdfPlugin.kt` over `PdfRenderer`, and `ios/App/App/LecternPdfPlugin.swift` over PDFKit.
 */
export interface LecternPdfPlugin {
  /**
   * The system picker for one PDF; `title` is null when its provider names none. On the iPhone it rejects with
   * `PICKER_OPEN` while one is open.
   */
  pick(): Promise<{ cancelled: false; uri: string; title: string | null } | { cancelled: true }>;
  /** Takes lasting access to a PDF just picked; `kept` is false when its provider gives none. */
  keep(options: { uri: string }): Promise<{ kept: boolean }>;
  /** Gives that access back; the file is not touched. */
  release(options: { uri: string }): Promise<void>;
  /** Opens a PDF, and closes the one opened before it. */
  open(options: { uri: string }): Promise<OpenedPdf | { failure: LecternOpenFailure }>;
  /**
   * The image of a page, `width` device pixels wide (4 megapixels at most); `path` is null when it cannot be drawn.
   * Only the last few images stay on the phone: ask again rather than keep a path.
   */
  render(options: { document: number; pageIndex: number; width: number }): Promise<{ path: string | null }>;
  close(options: { document: number }): Promise<void>;
}

export const LecternPdfs = registerPlugin<LecternPdfPlugin>('LecternPdf');
