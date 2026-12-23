import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import { baseIndices, rungsOf } from '../../logic/modes/eight-modes';
import { keyCentres } from '../../logic/modes/mode-keyboard';
import { modeLadder, scaleOf } from '../../logic/modes/scales';
import { modeOf } from '../../logic/music/mode';

import { ModeKeyboardComponent } from './mode-keyboard.component';

/** «Πληκτρολόγιο» on the first mode's ladder: the octaves, the keys and what a finger reports. */
describe('ModeKeyboardComponent (ClickUp 869f4tqcn)', () => {
  const scale = scaleOf(modeOf('first'));
  const ladder = modeLadder(scale, 0);
  let fixture: ComponentFixture<ModeKeyboardComponent>;
  let keyboard: ModeKeyboardComponent;
  let reported: number[];

  /** A pointer event on a keys column [width] px wide whose top is at y 0. */
  function at(type: 'down' | 'move' | 'up', y: number, x = 100, pointerId = 1): void {
    const element = fixture.nativeElement.querySelector('[data-testid="keyboard-keys"]') as HTMLElement;
    const event = {
      pointerId,
      clientX: x,
      clientY: y,
      currentTarget: Object.assign(element, {
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: keyboard.height() }),
      }),
      preventDefault: () => undefined,
    } as unknown as PointerEvent;
    keyboard[type](event);
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [ModeKeyboardComponent], providers: [provideAppTransloco()] });
    fixture = TestBed.createComponent(ModeKeyboardComponent);
    keyboard = fixture.componentInstance;
    fixture.componentRef.setInput('labels', ladder.labels);
    fixture.componentRef.setInput('intervals', scale.repeatedIntervals(3).reverse());
    fixture.componentRef.setInput('tonics', baseIndices(modeOf('first'), ladder));
    fixture.componentRef.setInput('octaveEnds', rungsOf(ladder, scale.base));
    fixture.componentRef.setInput('accent', 'gold');
    reported = [];
    keyboard.active.subscribe((index) => reported.push(index));
    fixture.detectChanges();
  });

  it('opens on the middle octave, one key per φθόγγος of it', () => {
    const keys = [...fixture.nativeElement.querySelectorAll('[data-testid="keyboard-key"]')] as HTMLElement[];

    expect(keyboard.octave()).toBe(1);
    expect(keys.map((key) => key.textContent?.trim())).toEqual(ladder.labels.slice(7, 15));
    expect(fixture.nativeElement.querySelectorAll('[data-testid="keyboard-octave"]').length).toBe(3);
  });

  it('marks the φθόγγος of the ison, and keeps every key from the φθόγγος the scale is built from (1amndjnwyb3)', () => {
    const varys = modeOf('varys');
    const varysLadder = modeLadder(varys, 0);
    fixture.componentRef.setInput('labels', varysLadder.labels);
    fixture.componentRef.setInput('intervals', scaleOf(varys).repeatedIntervals(3).reverse());
    fixture.componentRef.setInput('tonics', baseIndices(varys, varysLadder));
    fixture.componentRef.setInput('octaveEnds', rungsOf(varysLadder, scaleOf(varys).base));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const keys = [...root.querySelectorAll('[data-testid="keyboard-key"]')];

    expect(keys.map((key) => key.textContent?.trim())).toEqual(['Νη΄', 'Ζω', 'Κε', 'Δι', 'Γα', 'Βου', 'Πα', 'Νη']);
    expect(keys.filter((key) => key.matches('.key--tonic')).map((key) => key.textContent?.trim())).toEqual(['Γα']);
    expect(root.querySelectorAll('[data-testid="keyboard-octave"]').length).toBe(3);
    // Under the base too, a screen reader hears how far the key is above the base an octave lower.
    expect(varysLadder.labels[14]).toBe('Νη');
    expect(keyboard.moriaFromBase()[14]).toBe(42);
  });

  it('marks a χρόα as the ladder does: its centre, the intervals it changed, how far each key moved (1amndjnu38p)', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.key--centre, .gap--chroa, .key__delta')).toBeNull();
    // Κλιτόν, in the middle octave Πα΄ … Πα (7 … 14): Δι is 11, Γα 12, Βου 13.
    const moved = ladder.labels.map((label) => (label === 'Γα' ? 8 : label === 'Βου' ? 4 : 0));
    fixture.componentRef.setInput('chroa', {
      changed: new Set([11, 12, 13]),
      centres: new Set([4, 11, 18]),
      sign: 'κ',
      name: 'KLITON',
      moved,
    });
    fixture.detectChanges();
    const keys = [...root.querySelectorAll('[data-testid="keyboard-key"]')];
    expect(keys.filter((key) => key.matches('.key--centre')).map((key) => key.firstChild?.textContent?.trim())).toEqual(
      ['Δι'],
    );
    expect([...root.querySelectorAll('.gap')].map((gap) => gap.matches('.gap--chroa'))).toEqual([
      false,
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    expect([...root.querySelectorAll('.key__delta')].map((delta) => delta.textContent)).toEqual(['+8', '+4']);
  });

  it('reports the φθόγγος under the finger as an index of the whole ladder, gliding and letting go', () => {
    const centres = keyCentres(scale.repeatedIntervals(3).reverse().slice(7, 14));
    at('down', centres[3]);
    at('move', centres[3] + 2);
    at('move', centres[4]);
    at('up', centres[4]);

    expect(reported).toEqual([10, 11, -1]);
  });

  it('stops the tone past the side or the ends, and ignores a second finger', () => {
    const centres = keyCentres(scale.repeatedIntervals(3).reverse().slice(7, 14));
    at('down', centres[0]);
    at('down', centres[5], 100, 2);
    at('move', centres[0], 260);
    at('move', centres[1]);
    at('move', -5);

    // 260 px is in the μόρια column of a 300 px keyboard: no key is drawn there.
    expect(reported).toEqual([7, -1, 8, -1]);
  });

  it('another octave silences a held key and plays its own φθόγγοι', () => {
    const centres = keyCentres(scale.repeatedIntervals(3).reverse().slice(14, 21));
    at('down', 40);
    keyboard.chooseOctave(2);
    fixture.detectChanges();
    at('down', centres[0]);

    expect(reported).toEqual([7, -1, 14]);
  });

  it('takes its octave from the page and gives the chosen one back, so the page can keep it', () => {
    const given: (number | null)[] = [];
    keyboard.chosen.subscribe((octave) => given.push(octave));
    fixture.componentRef.setInput('octave', 2);
    fixture.detectChanges();
    expect(keyboard.octave()).toBe(2);

    keyboard.chooseOctave(0);
    expect(given).toEqual([0]);
    expect(keyboard.octave()).toBe(0);
  });

  it('a screen reader’s activation pulses the key, a finger’s click does not', () => {
    const pulses: number[] = [];
    keyboard.pulse.subscribe((index) => pulses.push(index));
    keyboard.activate(new MouseEvent('click', { detail: 0 }), 9);
    keyboard.activate(new MouseEvent('click', { detail: 1 }), 9);

    expect(pulses).toEqual([9]);
  });
});
