import { Component } from '@angular/core';
import { IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';

/**
 * Placeholder home of the skeleton (subtask 01, 1amndjntq95). The real home, with its six sections in teaching
 * order, comes over from the native `MainActivity` in subtask 07.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  imports: [IonHeader, IonToolbar, IonTitle, IonContent],
})
export class HomePage {}
