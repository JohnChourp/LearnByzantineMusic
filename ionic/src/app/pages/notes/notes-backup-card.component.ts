import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { noteDate } from '../../logic/notes/note-date';
import type { NotesSyncState } from '../../notes/notes-backup';

/** «Φάκελος backup & sync»: the native `BackupSyncCard` of `NotesScreen` (ClickUp 1amndjntq9e). */
@Component({
  selector: 'app-notes-backup-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notes-backup-card.component.html',
  styleUrls: ['./notes-buttons.scss', './notes-backup-card.component.scss'],
})
export class NotesBackupCardComponent {
  readonly sync = input.required<NotesSyncState>();
  readonly enabled = input.required<boolean>();
  readonly chooseFolder = output();
  readonly resync = output();
  readonly exportNow = output();
  readonly importBackup = output();

  readonly lastSync = computed(() => {
    const at = this.sync().lastSyncEpochMs;
    return at === null ? null : noteDate(at);
  });
}
