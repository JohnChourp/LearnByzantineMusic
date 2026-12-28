import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import { PHTHORAI, type PhthoraPlacement } from '../../logic/modes/phthorai';
import { PHTHONG_NAMES } from '../../logic/music/phthong';

import { PhthoraCardComponent } from './phthora-card.component';

describe('PhthoraCardComponent (ClickUp 1amndjnwyan)', () => {
  let fixture: ComponentFixture<PhthoraCardComponent>;
  let said: unknown[];
  /** What was told to take the focus: the document is shared with other tests, whose open dialogs take it back. */
  let focused: HTMLElement[];

  const radios = (group: number): HTMLButtonElement[] => [
    ...(fixture.nativeElement as HTMLElement)
      .querySelectorAll('[role="radiogroup"]')
      [group].querySelectorAll<HTMLButtonElement>('[role="radio"]'),
  ];
  const press = (chip: HTMLElement, key: string): void => {
    chip.dispatchEvent(new KeyboardEvent('keydown', { key }));
  };

  function open(placement: PhthoraPlacement | null): void {
    TestBed.configureTestingModule({ imports: [PhthoraCardComponent], providers: [provideAppTransloco()] });
    fixture = TestBed.createComponent(PhthoraCardComponent);
    fixture.componentRef.setInput('placement', placement);
    fixture.componentRef.setInput('summary', { key: 'phthora_summary_none', args: [] });
    said = [];
    focused = [];
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
      focused.push(this);
    });
    fixture.componentInstance.chosen.subscribe((name) => said.push(name));
    fixture.componentInstance.placed.subscribe((name) => said.push(name));
    fixture.detectChanges();
  }

  afterEach(() => vi.restoreAllMocks());

  it('has «Καμία» and the twelve, and the φθόγγοι only once one is chosen', () => {
    open(null);
    expect(fixture.nativeElement.querySelectorAll('[role="radiogroup"]')).toHaveLength(1);
    expect(radios(0)).toHaveLength(1 + PHTHORAI.length);
    expect(radios(0).map((chip) => chip.tabIndex)).toEqual([0, ...PHTHORAI.map(() => -1)]);
  });

  it('checks the φθορά and its φθόγγος, each the one its group is entered by', () => {
    open({ phthora: 'SECOND_NI', on: 'KE' });
    const checked = (group: number): string[] =>
      radios(group)
        .filter((chip) => chip.getAttribute('aria-checked') === 'true' && chip.tabIndex === 0)
        .map((chip) => chip.dataset['testid']!);
    expect([checked(0), checked(1)]).toEqual([['modes-phthora-SECOND_NI'], ['modes-phthora-on-KE']]);
    radios(1)[0].click();
    radios(0)[0].click();
    expect(said).toEqual(['NI', null]);
  });

  it('the arrows go through every φθορά in the order drawn, and round, with the focus at once', () => {
    open({ phthora: 'ENHARMONIC', on: 'GA' });
    const chips = radios(0);
    chips.forEach((chip) => press(chip, 'ArrowRight'));
    expect(said).toEqual([...PHTHORAI.map(({ name }) => name), null]);
    expect(focused).toEqual([...chips.slice(1), chips[0]]);
    press(chips[0], 'ArrowUp');
    expect(said.at(-1)).toBe('ENHARMONIC');
    press(chips[0], 'Enter');
    expect(said).toHaveLength(chips.length + 1);
  });

  it('and through the φθόγγοι', () => {
    open({ phthora: 'DIATONIC_NI', on: 'NI' });
    const chips = radios(1);
    chips.forEach((chip) => press(chip, 'ArrowDown'));
    expect(said).toEqual([...PHTHONG_NAMES.slice(1), 'NI']);
    expect(focused).toEqual([...chips.slice(1), chips[0]]);
  });
});
