import { ChangeDetectionStrategy, Component, booleanAttribute, inject, input, output } from '@angular/core';
import { IonIcon, IonRouterOutlet, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack, menu } from 'ionicons/icons';

import { registerMaterialIcons } from '../theme/material-icons';

/**
 * The head of every lesson page, ported from the native `LessonHero` (`ui/components/LessonScaffold.kt`, ClickUp
 * 1amndjntq9b): a rounded gradient, back, a pulsing badge, the title and the subtitle. Back returns to the page below,
 * or to the home when the lesson opened first, as the native `finish()` returns to the screen under it. A page that
 * gives [menuLabel] also gets the native `onMenuClick` ☰ across from back.
 */
@Component({
  selector: 'app-lesson-hero',
  standalone: true,
  imports: [IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="lesson-hero">
      <div class="lesson-hero__row">
        <button
          type="button"
          class="lesson-hero__back"
          data-testid="lesson-back"
          [attr.aria-label]="'action_back' | transloco"
          (click)="back()"
        >
          <ion-icon name="arrow-back" aria-hidden="true"></ion-icon>
        </button>
        @if (menuLabel(); as label) {
          <button
            type="button"
            class="lesson-hero__back"
            data-testid="lesson-menu"
            [attr.aria-label]="label | transloco"
            (click)="menuClick.emit()"
          >
            <ion-icon name="menu" aria-hidden="true"></ion-icon>
          </button>
        }
      </div>
      <div class="lesson-hero__badge" aria-hidden="true"><ion-icon [name]="icon()"></ion-icon></div>
      <h1 class="lbm-headline-medium lesson-hero__title" data-testid="lesson-title">
        {{ literal() ? heading() : (heading() | transloco) }}
      </h1>
      <p class="lbm-body-medium lesson-hero__subtitle" data-testid="lesson-subtitle">
        {{ literal() ? subheading() : (subheading() | transloco) }}
      </p>
    </header>
  `,
})
export class LessonHeroComponent {
  /**
   * String keys, and an ionicon in place of the native Material icon. Not `title`: a static attribute of that name
   * would also land on the element, as a tooltip and a description read out with the raw key.
   */
  readonly heading = input.required<string>();
  readonly subheading = input.required<string>();
  readonly icon = input.required<string>();
  /** The heading and the subheading are the texts themselves, as a hymn's incipit, not string keys. */
  readonly literal = input(false, { transform: booleanAttribute });
  /** The string key that names the ☰ for a screen reader; none, no ☰. */
  readonly menuLabel = input<string | null>(null);
  readonly menuClick = output<void>();

  private readonly nav = inject(NavController);
  private readonly outlet = inject(IonRouterOutlet, { optional: true });

  constructor() {
    addIcons({ arrowBack, menu });
    // The hero's own icon: the native screen's Material icon.
    registerMaterialIcons();
  }

  back(): void {
    if (this.outlet?.canGoBack()) void this.nav.back();
    else void this.nav.navigateRoot('/', { animationDirection: 'back' });
  }
}
