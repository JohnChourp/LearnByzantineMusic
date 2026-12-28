import { TestBed } from '@angular/core/testing';

import { type Martyria, TESTIMONY_GROUPS } from '../../../logic/theory/testimonies';

import { TestimoniesPage } from './testimonies.page';

describe('TestimoniesPage (ClickUp 1amndjnwyc3)', () => {
  const [ypati, mesi, niti] = TESTIMONY_GROUPS;
  const of = (group: typeof mesi, phthong: Martyria['phthong']) => group.row.find((item) => item.phthong === phthong)!;
  const page = () => TestBed.runInInjectionContext(() => new TestimoniesPage());

  it('opens the card of a testimony under its own row, and leaves the cards of the others as they are', () => {
    const p = page();
    expect(p.open()).toEqual({});
    p.toggle(mesi, of(mesi, 'DI'));
    p.toggle(ypati, of(ypati, 'DI'));
    expect(p.open()).toEqual({ mesi: of(mesi, 'DI'), ypati: of(ypati, 'DI') });
    p.toggle(mesi, of(mesi, 'PA'));
    expect(p.open()).toEqual({ mesi: of(mesi, 'PA'), ypati: of(ypati, 'DI') });
  });

  it('closes the open one on a second tap, and keeps what the row showed while its card closes', () => {
    const p = page();
    p.toggle(niti, of(niti, 'PA'));
    p.toggle(niti, of(niti, 'PA'));
    expect(p.open().niti).toBeUndefined();
    expect(p.shown()).toEqual({ niti: of(niti, 'PA') });
  });

  it('has the file of every picture', () => {
    const p = page();
    const files = TESTIMONY_GROUPS.flatMap((group) => group.row.map((item) => p.src(item)));
    expect(new Set(files).size).toBe(15);
    expect(files.every((file) => /^assets\/drawables\/.+\.png$/.test(file))).toBe(true);
  });
});
