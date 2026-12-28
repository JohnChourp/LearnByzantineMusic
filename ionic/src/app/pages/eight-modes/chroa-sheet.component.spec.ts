import { TestBed } from '@angular/core/testing';

import { provideAppTransloco } from '../../i18n/transloco';
import { scaleOf } from '../../logic/modes/scales';
import { MODES } from '../../logic/music/mode';

import { ChroaSheetComponent } from './chroa-sheet.component';

/** «Τι είναι;» of the «Χρόα» card (ClickUp 1amndjnu38p). */
describe('ChroaSheetComponent', () => {
  it('has a diagram of each χρόα on every ήχος', () => {
    TestBed.configureTestingModule({ imports: [ChroaSheetComponent], providers: [provideAppTransloco()] });
    for (const mode of MODES) {
      const fixture = TestBed.createComponent(ChroaSheetComponent);
      fixture.componentRef.setInput('plain', scaleOf(mode));
      const sections = fixture.componentInstance.sections();
      expect(
        sections.map(({ rows, fits }) => [rows.length, fits]),
        mode.key,
      ).toEqual(Array(3).fill([8, true]));
    }
  });
});
