import { TestBed } from '@angular/core/testing';

import { type Martyria, TESTIMONY_GROUPS } from '../../../logic/theory/testimonies';

import { TestimoniesPage } from './testimonies.page';

describe('TestimoniesPage (ClickUp 1amndjnwyc3)', () => {
  const [ypati, mesi, niti] = TESTIMONY_GROUPS;
  const of = (group: typeof mesi, phthong: Martyria['phthong']) => group.row.find((item) => item.phthong === phthong)!;
  const page = () => TestBed.runInInjectionContext(() => new TestimoniesPage());
  const open = (p: TestimoniesPage) => TESTIMONY_GROUPS.filter((group) => p.isOpen(group)).map((g) => g.position);

  it('opens the card of a testimony under its own row, and tells apart the same φθόγγος of two positions', () => {
    const p = page();
    expect(open(p)).toEqual([]);
    p.toggle(mesi, of(mesi, 'DI'));
    expect(open(p)).toEqual(['mesi']);
    p.toggle(ypati, of(ypati, 'DI'));
    expect(open(p)).toEqual(['ypati']);
    expect(p.selected()).toBe(of(ypati, 'DI'));
  });

  it('closes the open one on a second tap, and keeps what each row showed while its card closes', () => {
    const p = page();
    p.toggle(mesi, of(mesi, 'PA'));
    p.toggle(niti, of(niti, 'PA'));
    p.toggle(niti, of(niti, 'PA'));
    expect(open(p)).toEqual([]);
    expect(p.shown()).toEqual({ mesi: of(mesi, 'PA'), niti: of(niti, 'PA') });
  });

  it('has the file of every picture', () => {
    const p = page();
    const files = TESTIMONY_GROUPS.flatMap((group) => group.row.map((item) => p.src(item)));
    expect(new Set(files).size).toBe(15);
    expect(files.every((file) => /^assets\/drawables\/.+\.png$/.test(file))).toBe(true);
  });
});
