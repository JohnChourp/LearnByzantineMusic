import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AlertController, IonIcon, IonRippleEffect, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LEARNING_PATH_STEP_IDS } from '../../logic/learning/learning-path';
import {
  type LearningDataLine,
  type LearningDataRejection,
  type LearningDataResult,
  learningDataSummary,
} from '../../prefs/learning-data-file';
import { LearningData } from '../../settings/learning-data';
import { registerMaterialIcons } from '../../theme/material-icons';

/** The native `Toast.LENGTH_LONG` and `LENGTH_SHORT`. */
const TOAST_LONG_MS = 3500;
const TOAST_SHORT_MS = 2000;

/** The Compose `AlertDialog` of the card (`LearningDataDialog`), in the app's palette (`overlays.scss`). */
export const LEARNING_DATA_DIALOG = 'lbm-learning-data-dialog';

const ITEM_TEXT: Readonly<Record<LearningDataLine['item'], string>> = {
  FONT_SIZE: 'learning_data_item_font_size',
  LANGUAGE: 'learning_data_item_language',
  THEME: 'learning_data_item_theme',
  METRONOME: 'learning_data_item_metronome',
  FAVOURITES: 'learning_data_item_favourites',
  PROGRESS: 'learning_data_item_progress',
  PRACTICE: 'learning_data_item_practice',
  SELECTED_MODE: 'learning_data_item_selected_mode',
  TIMBRE: 'learning_data_item_timbre',
  ISON_BACKGROUND: 'learning_data_item_ison_background',
  BASE_SHIFT: 'learning_data_item_base_shift',
  GLOBAL_BASE_SHIFT: 'learning_data_item_global_base_shift',
  RECORDING_FORMAT: 'learning_data_item_recording_format',
  ANALYSIS: 'learning_data_item_analysis',
  TRAINER_EXERCISES: 'learning_data_item_trainer_exercises',
  TRAINER_LAST_MELODY: 'learning_data_item_trainer_last_melody',
  EAR_TRAINER_SCORES: 'learning_data_item_ear_trainer_scores',
  EAR_TRAINER_LEVEL: 'learning_data_item_ear_trainer_level',
  LECTERN_PAGES: 'learning_data_item_lectern_pages',
};

const REJECTION_TEXT: Readonly<Record<LearningDataRejection, string>> = {
  NOT_A_LEARNING_DATA_FILE: 'learning_data_import_not_a_file',
  NEWER_VERSION: 'learning_data_import_newer',
  NOT_IMPORTABLE: 'learning_data_import_not_importable',
  BAD_VALUE: 'learning_data_import_bad_value',
};

/**
 * «Δεδομένα μάθησης» (ClickUp 1amndjntq9f, PR 3), the native `LearningDataCard` and the flow `SettingsActivity` runs
 * around it: «Εξαγωγή» saves the file, «Εισαγωγή» checks a file whole, lists what it changes and, once confirmed,
 * writes it and starts the app again, and «Μηδενισμός προόδου» starts the «Από το μηδέν» path over. One dialog or
 * picker at a time: a tap while one is on its way does nothing.
 */
@Component({
  selector: 'app-learning-data-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './learning-data-card.component.html',
  styleUrls: ['./learning-data-card.component.scss'],
})
export class LearningDataCardComponent {
  private readonly data = inject(LearningData);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly document = inject(DOCUMENT);
  private busy = false;

  constructor() {
    registerMaterialIcons();
  }

  exportData(): Promise<void> {
    return this.once(async () => {
      const outcome = await this.data.export();
      if (outcome === 'cancelled') return;
      await this.toast(outcome === 'done' ? 'learning_data_export_done' : 'learning_data_export_failed', TOAST_LONG_MS);
    });
  }

  importData(): Promise<void> {
    return this.once(async () => {
      const picked = await this.data.pick();
      if ('cancelled' in picked) return;
      if ('readFailed' in picked) return this.notice(this.text('learning_data_import_read_failed'));
      await this.answer(picked);
    });
  }

  resetProgress(): Promise<void> {
    return this.once(async () => {
      const confirmed = await this.ask(
        this.text('learning_data_reset_title'),
        this.text('learning_data_reset_message'),
        this.text('learning_data_reset_confirm'),
      );
      if (!confirmed) return;
      // The native reset cannot fail; here, a progress left as it was is not called reset.
      if (await this.data.resetProgress()) await this.toast('learning_data_reset_done', TOAST_SHORT_MS);
    });
  }

  /** `restartToMainActivity`: the app starts again from the home, every screen built anew. */
  protected restartApp(): void {
    this.document.location.assign(this.document.baseURI);
  }

  private async answer(result: LearningDataResult): Promise<void> {
    if (!result.accepted) return this.notice(this.text(REJECTION_TEXT[result.reason], result.detail ?? ''));
    if (result.changes.size === 0) return this.notice(this.text('learning_data_import_empty'));
    const lines = learningDataSummary(result.changes).map((line) => `• ${this.describe(line)}`);
    const date = new Intl.DateTimeFormat(this.transloco.getActiveLang(), { dateStyle: 'medium' }).format(
      new Date(result.exportedAt),
    );
    const message = [
      this.text('learning_data_import_intro', result.appVersion, date),
      lines.join('\n'),
      this.text('learning_data_import_outro'),
    ].join('\n\n');
    const confirmed = await this.ask(
      this.text('learning_data_import_title'),
      message,
      this.text('settings_learning_data_import'),
    );
    if (!confirmed) return;
    if (await this.data.write(result.changes)) {
      this.restartApp();
    } else {
      await this.notice(
        this.text('learning_data_import_write_failed'),
        this.text('learning_data_import_unfinished_title'),
      );
    }
  }

  private describe(line: LearningDataLine): string {
    const key = ITEM_TEXT[line.item];
    return line.item === 'PROGRESS'
      ? this.text(key, line.count, LEARNING_PATH_STEP_IDS.length)
      : this.text(key, line.count);
  }

  /** A confirmation, «Άκυρο» beside it; true when confirmed. */
  private async ask(header: string, message: string, confirm: string): Promise<boolean> {
    const alert = await this.alerts.create({
      cssClass: LEARNING_DATA_DIALOG,
      header,
      message,
      buttons: [
        { text: this.text('learning_data_cancel'), role: 'cancel', cssClass: 'dialog-dismiss' },
        { text: confirm, role: 'confirm', cssClass: 'dialog-confirm' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'confirm';
  }

  /** A notice with one button: by default, that the import did not happen, and why. */
  private async notice(message: string, header = this.text('learning_data_import_failed_title')): Promise<void> {
    const alert = await this.alerts.create({
      cssClass: LEARNING_DATA_DIALOG,
      header,
      message,
      buttons: [{ text: this.text('learning_data_ok'), role: 'confirm', cssClass: 'dialog-confirm' }],
    });
    await alert.present();
    await alert.onDidDismiss();
  }

  private async toast(key: string, duration: number): Promise<void> {
    const toast = await this.toasts.create({ message: this.text(key), duration, position: 'bottom' });
    await toast.present();
  }

  private text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, args.length > 0 ? { args } : undefined);
  }

  private async once(work: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await work();
    } finally {
      this.busy = false;
    }
  }
}
