import { TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import { scaleOf } from '../../logic/modes/scales';
import { MODES } from '../../logic/music/mode';

import { ChroaSheetComponent } from './chroa-sheet.component';

/** «Τι είναι;» of the «Χρόα» card (ClickUp 1amndjnu38p). */
describe('ChroaSheetComponent', () => {
  it('draws every φθόγγος of every ήχος inside its diagram, name included', () => {
    TestBed.configureTestingModule({ imports: [ChroaSheetComponent], providers: [provideAppTransloco()] });
    for (const mode of MODES) {
      const fixture = TestBed.createComponent(ChroaSheetComponent);
      fixture.componentRef.setInput('plain', scaleOf(mode));
      const sheet = fixture.componentInstance;
      for (const { chroa, rows } of sheet.sections()) {
        expect(rows).toHaveLength(8);
        for (const row of rows) {
          // The captions stand over y = 12; a name's letters reach 8 px under its line.
          for (const y of [row.yBefore, row.yAfter]) {
            expect(y, `${mode.key} ${chroa.name} ${row.label}`).toBeGreaterThanOrEqual(24);
            expect(y + 8, `${mode.key} ${chroa.name} ${row.label}`).toBeLessThanOrEqual(sheet.height);
          }
        }
      }
    }
  });
});
