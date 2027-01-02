import { Injectable, inject } from '@angular/core';
import { type AlertButton, AlertController, type AlertOptions, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import type { DeleteOutcome, RenameOutcome } from '../audio/native/recording-files';
import { type ManagerListItem, renameStartText, renameTarget } from '../logic/recordings/recordings-index';

import { AppRecordingsIndex } from './app-recordings-index';

/**
 * The class of an alert that stands for the native framework `AlertDialog` (`android.app.AlertDialog` in the app's
 * `Theme.Material`, light or, under both dark themes, night), which the recordings' dialogs are natively: its frame
 * and colours are in `overlays.scss`.
 */
export const FRAMEWORK_DIALOG = 'lbm-framework-dialog';

/** The same, with a text box: under the title, or under a message in the area the native `EditText` leaves it. */
export const FRAMEWORK_TEXT_DIALOG = 'lbm-framework-dialog--text';

/** How long a question must have been on the screen, its answer untouched, before a tap on that answer counts. */
export const ANSWER_QUIET_MS = 500;

/** An alert whose buttons are all objects, none a plain text. */
type Question = Omit<AlertOptions, 'buttons'> & { buttons: AlertButton[] };

/**
 * The recordings' dialogs and their answers, shared by «Διαχείριση ηχογραφήσεων» and the last 10 of mine on
 * «Ηχογραφήσεις» (ClickUp 1amndjntq9a, PR 4a): the native app has one rename and one delete flow for both.
 */
@Injectable({ providedIn: 'root' })
export class RecordingDialogs {
  private readonly index = inject(AppRecordingsIndex);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  /** The question being asked, its alert once there is one. */
  private asked: { alert?: HTMLIonAlertElement } | null = null;

  text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }

  async toast(key: string, ...args: unknown[]): Promise<void> {
    const toast = await this.toasts.create({ message: this.text(key, ...args), duration: 2000, position: 'bottom' });
    await toast.present();
  }

  async ask(
    header: string,
    message: string,
    ok: string,
    cancel = this.text('recordings_delete_cancel_button'),
  ): Promise<boolean> {
    const { role } = await this.answer({
      cssClass: FRAMEWORK_DIALOG,
      header,
      message,
      buttons: [
        { text: cancel, role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    return role === 'confirm';
  }

  /** A text box in an Ionic alert; null when cancelled. */
  async askText(
    header: string,
    message: string | null,
    value: string,
    placeholder: string,
    ok: string,
  ): Promise<string | null> {
    const { role, data } = await this.answer<{ values: { name?: string } }>({
      cssClass: [FRAMEWORK_DIALOG, FRAMEWORK_TEXT_DIALOG],
      header,
      ...(message === null ? {} : { message }),
      inputs: [{ name: 'name', type: 'text', value, placeholder }],
      buttons: [
        { text: this.text('recordings_rename_cancel_button'), role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    return role === 'confirm' ? (data?.values.name ?? '') : null;
  }

  /**
   * One question at a time: a button pressed again before its question came up would open a second one over it, and both
   * answers would count (ClickUp 1amndjnxrr0). The later press gets no answer. A question no longer on the screen
   * stops none, even if it never said how it closed.
   *
   * Nor does a hurried tap answer it: the question can come up under the finger that opened it, and a second quick tap
   * would delete a recording for good (ClickUp 1amndjny2zw). Such a tap leaves it open and starts [ANSWER_QUIET_MS]
   * again. Cancel counts at once.
   */
  private async answer<T>(options: Question): Promise<{ role?: string; data?: T }> {
    if (this.asked !== null && this.asked.alert?.isConnected !== false) return {};
    const question: { alert?: HTMLIonAlertElement } = {};
    this.asked = question;
    // Not before it is fully shown.
    let countsFrom = Infinity;
    const handler = (): boolean => {
      const now = performance.now();
      if (now >= countsFrom) return true;
      countsFrom = Math.max(countsFrom, now + ANSWER_QUIET_MS);
      return false;
    };
    const buttons = options.buttons.map((button) => (button.role === 'cancel' ? button : { ...button, handler }));
    try {
      question.alert = await this.alerts.create({ ...options, buttons });
      await question.alert.present();
      countsFrom = performance.now() + ANSWER_QUIET_MS;
      return await question.alert.onDidDismiss<T>();
    } finally {
      if (this.asked === question) this.asked = null;
    }
  }

  /**
   * Asks for the new name and renames [item]; null when nothing was renamed (cancelled, invalid or unchanged).
   * The outcome is said only while [shown]: a page left meanwhile says nothing on the next one.
   */
  async rename(
    rootUri: string,
    item: ManagerListItem,
    shown: () => boolean = () => true,
    removedKey = 'recordings_manage_error_entry_removed',
  ): Promise<RenameOutcome | null> {
    const typed = await this.askText(
      this.text('recordings_rename_confirm_title'),
      this.text('recordings_rename_confirm_message', item.name),
      renameStartText(item),
      this.text('recordings_rename_input_hint'),
      this.text('recordings_rename_confirm_button'),
    );
    if (typed === null) return null;
    const target = renameTarget(item, typed);
    if (target === null) {
      await this.toast('recordings_rename_invalid_name');
      return null;
    }
    if (target === item.name) return null;
    const outcome = await this.index.rename(rootUri, item, target).catch(() => 'FAILED' as const);
    if (shown())
      await this.toast(
        {
          SUCCESS: 'recordings_renamed_ok',
          NAME_EXISTS: 'recordings_error_rename_name_exists',
          REMOVED: removedKey,
          FAILED: 'recordings_error_rename',
        }[outcome],
      );
    return outcome;
  }

  /** Asks, then deletes [item]; null when cancelled. The outcome is said only while [shown], as for [rename]. */
  async delete(
    rootUri: string,
    item: ManagerListItem,
    shown: () => boolean = () => true,
    removedKey = 'recordings_manage_error_entry_removed',
  ): Promise<DeleteOutcome | null> {
    const folder = item.type === 'FOLDER';
    const confirmed = await this.ask(
      this.text(folder ? 'recordings_manage_delete_folder_confirm_title' : 'recordings_delete_confirm_title'),
      this.text(
        folder ? 'recordings_manage_delete_folder_confirm_message' : 'recordings_delete_confirm_message',
        item.name,
      ),
      this.text('recordings_delete_confirm_button'),
    );
    if (!confirmed) return null;
    const outcome = await this.index.delete(rootUri, item).catch(() => 'FAILED' as const);
    if (shown())
      await this.toast(
        {
          SUCCESS: 'recordings_deleted_ok',
          REMOVED: removedKey,
          FAILED: 'recordings_error_delete',
        }[outcome],
      );
    return outcome;
  }
}
