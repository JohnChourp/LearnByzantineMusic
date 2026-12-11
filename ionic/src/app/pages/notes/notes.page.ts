import type { ElementRef, OnDestroy } from '@angular/core';
import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  IonContent,
  IonIcon,
  IonInput,
  IonProgressBar,
  IonRippleEffect,
  IonTextarea,
  ToastController,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { kotlinTrim } from '../../logic/text/kotlin-text';
import { NotesSession } from '../../notes/notes-session';
import { registerMaterialIcons } from '../../theme/material-icons';

import { NotesBackupCardComponent } from './notes-backup-card.component';
import { NotesDeleteDialogComponent } from './notes-delete-dialog.component';
import { NotesListComponent } from './notes-list.component';

/**
 * «Οι Σημειώσεις Μου», ported from the native `NotesActivity` and `NotesScreen` (ClickUp 1amndjntq9e): the editor, the
 * search, the list, and the card of the backup folder, which the page asks for as it opens.
 *
 * The open note's unsaved text is saved on the way out, as natively, and also when the app goes to the background: the
 * native autosave still runs there, while a WebView's timers may not.
 */
@Component({
  selector: 'app-notes',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonInput,
    IonProgressBar,
    IonRippleEffect,
    IonTextarea,
    TranslocoPipe,
    LessonHeroComponent,
    NotesBackupCardComponent,
    NotesDeleteDialogComponent,
    NotesListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notes.page.html',
  styleUrls: ['./notes-buttons.scss', './notes.page.scss'],
  providers: [NotesSession],
})
export class NotesPage implements OnDestroy {
  readonly session = inject(NotesSession);
  readonly state = this.session.state;
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly editor = viewChild.required<ElementRef<HTMLElement>>('editor');
  private readonly pause: Promise<PluginListenerHandle | null>;

  readonly searching = computed(() => kotlinTrim(this.state().searchQuery) !== '');
  readonly confirmingDelete = signal(false);
  readonly statusIcon = { good: 'md-check-circle', info: 'md-info', bad: 'md-error-outline' } as const;

  constructor() {
    registerMaterialIcons();
    this.pause = App.addListener('pause', () => this.session.saveOpen()).catch(() => null);
  }

  /** Once the page has slid in: the system's picker comes over it, not over the page being left. */
  ionViewDidEnter(): void {
    void this.session.requireFolder(this.say);
  }

  ionViewWillLeave(): void {
    this.session.stopAsking();
    this.session.saveOpen();
  }

  ngOnDestroy(): void {
    void this.pause.then((handle) => handle?.remove());
  }

  /** The native `Toast.LENGTH_SHORT`. */
  readonly say = async (key: string): Promise<void> => {
    const message = this.transloco.translate(key);
    const toast = await this.toasts.create({ message, duration: 2000, position: 'bottom' });
    await toast.present();
  };

  create(): void {
    void this.session.create();
    this.showEditor();
  }

  open(noteId: string): void {
    this.session.open(noteId);
    this.showEditor();
  }

  deleteConfirmed(): void {
    this.confirmingDelete.set(false);
    void this.session.delete();
  }

  /** The native `animateScrollToItem`: the editor's card comes to the top. */
  private showEditor(): void {
    this.editor().nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
