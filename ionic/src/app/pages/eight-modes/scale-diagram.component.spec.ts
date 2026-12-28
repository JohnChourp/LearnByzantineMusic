import { TestBed } from '@angular/core/testing';

import { type ChroaDiagramRow, chroaDiagram, phthoraDiagram } from '../../logic/modes/chroa-diagram';
import { CHROAI } from '../../logic/modes/chroai';
import { PHTHORAI } from '../../logic/modes/phthorai';
import { scaleOf } from '../../logic/modes/scales';
import { MODES } from '../../logic/music/mode';
import { PHTHONG_NAMES } from '../../logic/music/phthong';

import { ScaleDiagramComponent } from './scale-diagram.component';

/** The diagram of the theory sheets of «Χρόα» (ClickUp 1amndjnu38p) and «Φθορά» (1amndjnwyan). */
describe('ScaleDiagramComponent', () => {
  function drawn(rows: readonly ChroaDiagramRow[]): ScaleDiagramComponent {
    const fixture = TestBed.createComponent(ScaleDiagramComponent);
    for (const [input, value] of Object.entries({ rows, before: 'before', after: 'after', description: 'both' })) {
      fixture.componentRef.setInput(input, value);
    }
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  function expectInside(diagram: ScaleDiagramComponent, said: string): void {
    expect(diagram.drawn(), said).toHaveLength(8);
    for (const row of diagram.drawn()) {
      // The captions stand over y = 12; a name's letters reach 8 px under its line.
      for (const y of [row.yBefore, row.yAfter]) {
        expect(y, `${said} ${row.label}`).toBeGreaterThanOrEqual(24);
        expect(y + 8, `${said} ${row.label}`).toBeLessThanOrEqual(diagram.height());
      }
    }
  }

  it('draws every φθόγγος of every ήχος inside, name included, with each χρόα, all at one height', () => {
    for (const mode of MODES) {
      for (const chroa of CHROAI) {
        const diagram = drawn(chroaDiagram(scaleOf(mode), chroa)!.rows);
        expectInside(diagram, `${mode.key} ${chroa.name}`);
        expect(diagram.height()).toBe(280);
      }
    }
  });

  it('and with each φθορά on each φθόγγος, growing where Νη moves further', () => {
    const heights = new Set<number>();
    for (const mode of MODES) {
      for (const { name } of PHTHORAI) {
        for (const on of PHTHONG_NAMES) {
          const diagram = drawn(phthoraDiagram(scaleOf(mode), { phthora: name, on }).rows);
          expectInside(diagram, `${mode.key} ${name} ${on}`);
          heights.add(diagram.height());
        }
      }
    }
    expect(Math.min(...heights)).toBe(280);
    expect(heights.size).toBeGreaterThan(1);
  });
});
