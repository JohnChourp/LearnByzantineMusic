import { TestBed } from '@angular/core/testing';

import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { MODE_THEORY } from '../../logic/modes/eight-modes';
import { TheoryNavigation } from '../../modes/theory-navigation';

import { PhthoresComponent } from './phthores.component';

describe('PhthoresComponent (native PhthoresSection)', () => {
  it('draws each φθορά’s sign, unread, beside its own line, for every ήχος in both languages', () => {
    TestBed.configureTestingModule({ providers: [{ provide: TheoryNavigation, useValue: {} }] });
    const fixture = TestBed.createComponent(PhthoresComponent);
    for (const strings of [el, en] as Record<string, unknown>[]) {
      for (const [mode, theory] of Object.entries(MODE_THEORY)) {
        const text = String(strings[theory.phthores]);
        fixture.componentRef.setInput('text', text);
        fixture.componentRef.setInput('signs', theory.phthoraSigns);
        fixture.detectChanges();
        const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.phthora')];
        const read = rows.map((row) => [
          row.querySelector('svg[aria-hidden=true] text')!.textContent,
          row.querySelector('app-linked-theory-text')!.textContent,
        ]);
        expect(read, mode).toEqual(text.split('\n').map((line, i) => [theory.phthoraSigns[i], line]));
      }
    }
  });
});
