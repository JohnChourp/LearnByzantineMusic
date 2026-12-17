import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import { CHROAI, type ChroaName } from '../../logic/modes/chroai';

import { ChroaCardComponent } from './chroa-card.component';

describe('ChroaCardComponent (ClickUp 1amndjnu38p)', () => {
  let fixture: ComponentFixture<ChroaCardComponent>;
  let chosen: (ChroaName | null)[];
  /** What was told to take the focus: the document is shared with other tests, whose open dialogs take it back. */
  let focused: HTMLElement[];

  const chips = (): HTMLButtonElement[] => [...fixture.nativeElement.querySelectorAll('[role="radio"]')];
  const press = (index: number, key: string): void => {
    chips()[index].dispatchEvent(new KeyboardEvent('keydown', { key }));
  };

  /** The card on a mode Σπάθη does not fit, as Πλ. Β΄, or on one that takes all three. */
  function open(spathiFits: boolean): void {
    TestBed.configureTestingModule({ imports: [ChroaCardComponent], providers: [provideAppTransloco()] });
    fixture = TestBed.createComponent(ChroaCardComponent);
    fixture.componentRef.setInput(
      'options',
      CHROAI.map((chroa) => ({ chroa, fits: spathiFits || chroa.name !== 'SPATHI' })),
    );
    fixture.componentRef.setInput('selected', null);
    fixture.componentRef.setInput('summary', { key: 'chroa_summary_none', args: [] });
    chosen = [];
    focused = [];
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      focused.push(this);
    });
    fixture.componentInstance.chosen.subscribe((name) => chosen.push(name));
    fixture.detectChanges();
  }

  afterEach(() => vi.restoreAllMocks());

  it('the arrows choose the next chip and focus it at once, before the choice is drawn', () => {
    open(true);
    press(0, 'ArrowRight');
    expect(chosen).toEqual(['ZYGOS']);
    expect(focused).toEqual([chips()[1]]);
    press(1, 'ArrowLeft');
    press(0, 'ArrowLeft');
    expect(chosen).toEqual(['ZYGOS', null, 'SPATHI']);
    expect(focused.at(-1)).toBe(chips()[3]);
  });

  it('a χρόα that does not fit is disabled, named by its reason, and passed over by the arrows', () => {
    open(false);
    const misfit = fixture.nativeElement.querySelector('[data-testid="modes-chroa-misfit"]') as HTMLElement;
    expect(chips()[3].disabled).toBe(true);
    expect(chips()[3].getAttribute('aria-describedby')).toBe(misfit.id);
    press(2, 'ArrowRight');
    expect(chosen).toEqual([null]);
    expect(focused).toEqual([chips()[0]]);
  });

  it('gives no reason when all three fit', () => {
    open(true);
    expect(fixture.nativeElement.querySelector('[data-testid="modes-chroa-misfit"]')).toBeNull();
  });
});
