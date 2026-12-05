import { Injectable, inject } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

/**
 * What a control says when its screen comes in a later subtask of the port (ClickUp 1amndjntq93): the control is
 * there, as in the native app, and a press says «Σύντομα» rather than doing nothing.
 */
@Injectable({ providedIn: 'root' })
export class ComingSoon {
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);

  async show(): Promise<void> {
    const toast = await this.toasts.create({
      message: this.transloco.translate('port_coming_soon'),
      duration: 1500,
      position: 'bottom',
    });
    await toast.present();
  }
}
