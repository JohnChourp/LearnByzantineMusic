import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon, IonModal, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/** The question before a note is deleted, the native `NotesScreen`'s `AlertDialog` (ClickUp 1amndjntq9e). */
@Component({
  selector: 'app-notes-delete-dialog',
  standalone: true,
  imports: [IonIcon, IonModal, IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notes-delete-dialog.component.html',
  styleUrl: './notes-delete-dialog.component.scss',
})
export class NotesDeleteDialogComponent {
  readonly isOpen = input.required<boolean>();
  readonly dismissed = output<void>();
  readonly confirmed = output<void>();
}
