import { Injectable, inject } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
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

  text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }

  async toast(key: string, ...args: unknown[]): Promise<void> {
    const toast = await this.toasts.create({ message: this.text(key, ...args), duration: 2000, position: 'bottom' });
    await toast.present();
  }

  async ask(header: string, message: string, ok: string): Promise<boolean> {
    const alert = await this.alerts.create({
      cssClass: FRAMEWORK_DIALOG,
      header,
      message,
      buttons: [
        { text: this.text('recordings_delete_cancel_button'), role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  /** A text box in an Ionic alert; null when cancelled. */
  async askText(
    header: string,
    message: string | null,
    value: string,
    placeholder: string,
    ok: string,
  ): Promise<string | null> {
    const alert = await this.alerts.create({
      cssClass: [FRAMEWORK_DIALOG, FRAMEWORK_TEXT_DIALOG],
      header,
      ...(message === null ? {} : { message }),
      inputs: [{ name: 'name', type: 'text', value, placeholder }],
      buttons: [
        { text: this.text('recordings_rename_cancel_button'), role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss<{ values: { name?: string } }>();
    return role === 'confirm' ? (data?.values.name ?? '') : null;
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
