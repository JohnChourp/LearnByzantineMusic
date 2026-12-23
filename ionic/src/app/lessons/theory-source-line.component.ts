import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonRippleEffect, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

/** «Πηγή της θεωρίας» (`TheorySourcePage`). */
export const THEORY_SOURCE_ROUTE = '/theory-source';

/**
 * «Θεωρία κατά τη Μουσική Επιτροπή του 1881 · Πηγή» (ClickUp 1amndjnwycv, owner's choice 2026-12-23), the last thing on
 * every page of theory: the lessons, «8 Ήχοι» and its theory pages. The whole line is one control, a finger tall, and
 * opens the page that says which book it is and what is the app's own. Native has neither.
 */
@Component({
  selector: 'app-theory-source-line',
  standalone: true,
  imports: [IonRippleEffect, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="lbm-body-small line ion-activatable" data-testid="theory-source-line" (click)="open()">
      <ion-ripple-effect></ion-ripple-effect>
      <span
        >{{ 'mode_theory_source_note' | transloco }} ·
        <span class="line__link">{{ 'theory_source_link' | transloco }}</span></span
      >
    </button>
  `,
  styles: `
    :host {
      display: block;
    }

    .line {
      position: relative;
      overflow: hidden;
      width: 100%;
      min-height: 48px;
      margin: 0;
      padding: 8px 12px;
      border: 0;
      border-radius: 12px;
      background: none;
      color: var(--lbm-text-secondary);
      font-family: inherit;
      text-align: center;
    }

    .line__link {
      color: var(--lbm-brown);
      font-weight: 600;
      text-decoration: underline;
    }
  `,
})
export class TheorySourceLineComponent {
  private readonly nav = inject(NavController);

  open(): void {
    void this.nav.navigateForward(THEORY_SOURCE_ROUTE);
  }
}
