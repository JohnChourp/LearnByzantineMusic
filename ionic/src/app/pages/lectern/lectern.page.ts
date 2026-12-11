import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { IonContent, IonIcon, IonRippleEffect, NavController, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { LecternPdfs } from '../../lectern/lectern-pdf-plugin';
import { LecternShelf } from '../../lectern/lectern-shelf';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { type Added, type LibraryEntry, MAX_LIBRARY_ENTRIES } from '../../logic/lectern/lectern-library';
import { registerMaterialIcons } from '../../theme/material-icons';

export const LECTERN_READER_ROUTE = '/lectern/reader';

/** What a PDF that opens this time only says, by why. */
const NOT_IN_LIBRARY: Partial<Record<Added, string>> = {
  full: 'lectern_library_full',
  not_kept: 'lectern_not_kept',
};

/**
 * «Ψηφιακό αναλόγιο», ported from the native `LecternActivity` and `LecternLibraryScreen` (ClickUp 1amndjntq9e, PR 3):
 * the library of the user's own PDFs, the last opened first, each opened in the reader. The app ships none.
 */
@Component({
  selector: 'app-lectern',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lectern.page.html',
  styleUrl: './lectern.page.scss',
})
export class LecternPage {
  private readonly shelf = inject(LecternShelf);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  /** The picker, or a PDF, is opening: a second tap opens nothing. */
  private busy = false;

  readonly library = this.shelf.library;
  /** An iPhone gives its volume keys to no app, so its text does not name them. */
  readonly howBody = Capacitor.getPlatform() === 'ios' ? 'port_lectern_how_body_iphone' : 'lectern_how_body';

  constructor() {
    registerMaterialIcons();
    this.shelf.load().catch((error: unknown) => this.failed(error));
  }

  /** «Άνοιγμα PDF»: the system picker; the PDF goes into the library and opens. */
  pick(): Promise<void> {
    return this.once(async () => {
      const picked = await LecternPdfs.pick();
      if (picked.cancelled) return;
      const pdf = { uri: picked.uri, title: picked.title ?? this.transloco.translate<string>('lectern_untitled') };
      const said = NOT_IN_LIBRARY[await this.shelf.add(pdf)];
      if (said) void this.say(said, [MAX_LIBRARY_ENTRIES]);
      await this.read(pdf);
    });
  }

  open(entry: LibraryEntry): Promise<void> {
    return this.once(async () => {
      await this.shelf.opened(entry.uri);
      await this.read(entry);
    });
  }

  async remove(entry: LibraryEntry): Promise<void> {
    try {
      await this.shelf.remove(entry.uri);
      await this.say('lectern_library_removed');
    } catch (error) {
      this.failed(error);
    }
  }

  private async read({ uri, title }: { uri: string; title: string }): Promise<void> {
    await this.nav.navigateForward(LECTERN_READER_ROUTE, { queryParams: { uri, title } });
  }

  private async once(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await action();
    } catch (error) {
      this.failed(error);
    } finally {
      this.busy = false;
    }
  }

  private failed(error: unknown): void {
    console.error('The lectern’s library could not be read or changed.', error);
    void this.say('lectern_failure_unreadable');
  }

  /** The native `Toast.LENGTH_LONG`. */
  private async say(key: string, args: unknown[] = []): Promise<void> {
    const message = this.transloco.translate(key, { args });
    const toast = await this.toasts.create({ message, duration: 3500, position: 'bottom' });
    await toast.present();
  }
}
