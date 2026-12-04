import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { pocRoutes } from '../../poc.routes';

/**
 * Placeholder home of the skeleton (subtask 01, 1amndjntq95). The real home, with its six sections in teaching
 * order, comes over from the native `MainActivity` in subtask 07; until then it links to the showcase of its look,
 * named «Προεπισκόπηση» with the native string for a preview.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, RouterLink, TranslocoPipe],
})
export class HomePage {
  /** Debug builds link to the audio PoC of subtask 02 (ClickUp 1amndjntq96). */
  readonly showAudioPoc = pocRoutes.length > 0;
}
