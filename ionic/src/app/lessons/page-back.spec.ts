import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { IonRouterOutlet, NavController } from '@ionic/angular';
import { Subject } from 'rxjs';

import { injectPageBack } from './page-back';

@Component({ selector: 'app-hero-stand-in', template: '' })
class HeroStandInComponent {
  readonly back = injectPageBack();
}

/** Its own back in the page's class, and the hero's, one element further in. */
@Component({ template: '<app-hero-stand-in />', imports: [HeroStandInComponent] })
class StandInPage {
  readonly back = injectPageBack('/recordings');
}

describe('injectPageBack', () => {
  function setUp(below: boolean) {
    const nav = { back: vi.fn(), navigateRoot: vi.fn() };
    const outlet = {
      canGoBack: () => below,
      stackWillChange: new Subject<{ enteringView: { element: HTMLElement } }>(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: NavController, useValue: nav },
        { provide: IonRouterOutlet, useValue: outlet },
      ],
    });
    const fixture = TestBed.createComponent(StandInPage);
    fixture.detectChanges();
    const hero = fixture.debugElement.children[0].componentInstance as HeroStandInComponent;
    const show = (element: HTMLElement) => outlet.stackWillChange.next({ enteringView: { element } });
    return { nav, outlet, fixture, page: fixture.componentInstance, hero, show };
  }

  it('goes to the page below', () => {
    const { nav, page } = setUp(true);
    page.back();
    expect(nav.back).toHaveBeenCalledOnce();
    expect(nav.navigateRoot).not.toHaveBeenCalled();
  });

  it('goes to the home it is given when there is no page below', () => {
    const { nav, page } = setUp(false);
    page.back();
    expect(nav.back).not.toHaveBeenCalled();
    expect(nav.navigateRoot).toHaveBeenCalledWith('/recordings', { animationDirection: 'back' });
  });

  it('counts only the first press, also once the page below comes in', () => {
    const { nav, page, hero, fixture, show } = setUp(true);
    for (const back of [page.back, hero.back]) {
      nav.back.mockClear();
      show(fixture.nativeElement as HTMLElement);
      back();
      show(document.createElement('app-page-below'));
      back();
      expect(nav.back).toHaveBeenCalledOnce();
    }
  });

  it('works again on a page shown again, after its exit took away a page opened over it', () => {
    const { nav, page, hero, fixture, show } = setUp(true);
    for (const back of [page.back, hero.back]) {
      nav.back.mockClear();
      back();
      show(fixture.nativeElement as HTMLElement);
      back();
      expect(nav.back).toHaveBeenCalledTimes(2);
    }
  });

  it('leaves alone a page opened over it, and works once shown again (1amndjnxbqn)', () => {
    const { nav, page, hero, fixture, show } = setUp(true);
    for (const back of [page.back, hero.back]) {
      nav.back.mockClear();
      show(document.createElement('app-page-over'));
      expect(back()).toBe(false);
      expect(nav.back).not.toHaveBeenCalled();
      show(fixture.nativeElement as HTMLElement);
      expect(back()).toBe(true);
      // On its way out already: a second press says so, and does nothing more.
      expect(back()).toBe(true);
      expect(nav.back).toHaveBeenCalledOnce();
    }
  });

  it('listens to the outlet no longer than the page lives', () => {
    const { outlet, fixture } = setUp(true);
    expect(outlet.stackWillChange.observed).toBe(true);
    fixture.destroy();
    expect(outlet.stackWillChange.observed).toBe(false);
  });
});
