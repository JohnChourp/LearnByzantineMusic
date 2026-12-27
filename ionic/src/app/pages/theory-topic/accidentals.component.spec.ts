import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { ACCIDENTALS, LASTING_DIESIS, LASTING_YFESIS } from '../../logic/modes/accidentals';

import { AccidentalsComponent } from './accidentals.component';

describe('AccidentalsComponent (ClickUp 1amndjnwyba)', () => {
  const root = async (): Promise<HTMLElement> => {
    TestBed.configureTestingModule({ imports: [AccidentalsComponent], providers: [provideAppTransloco()] });
    await firstValueFrom(TestBed.inject(TranslocoService).load('el'));
    const fixture = TestBed.createComponent(AccidentalsComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const drawn = (svg: Element) => ({
    char: svg.querySelector('text')!.textContent,
    extra: svg.querySelector('path')?.getAttribute('d') ?? undefined,
    box: svg.getAttribute('viewBox'),
  });

  it('draws a row for each size, the ύφεση before the δίεση, each read with its size', async () => {
    const rows = [...(await root()).querySelectorAll('tbody tr')];
    expect(rows.map((row) => row.querySelector('th')!.textContent)).toEqual(
      ACCIDENTALS.map(({ moria }) => `${moria} μόρια`),
    );
    rows.forEach((row, i) => {
      const { moria, yfesis, diesis } = ACCIDENTALS[i];
      const signs = [...row.querySelectorAll('td svg')];
      expect(signs.map(drawn)).toEqual([yfesis, diesis]);
      expect(signs.map((svg) => [svg.getAttribute('role'), svg.getAttribute('aria-label')])).toEqual([
        ['img', `Σημάδι ύφεσης, ${moria} μόρια`],
        ['img', `Σημάδι δίεσης, ${moria} μόρια`],
      ]);
    });
  });

  it('heads each part and each column with its own name, and names the table without an id', async () => {
    const page = await root();
    const texts = (selector: string) => [...page.querySelectorAll(selector)].map((element) => element.textContent);
    expect(texts('h2')).toEqual(['Τα σημάδια', 'Κρατούν ώσπου να λυθούν']);
    expect(texts('thead th')).toEqual(['Μέγεθος', 'Ύφεση', 'Δίεση']);
    expect(page.querySelector('table')!.getAttribute('aria-label')).toBe('Τα σημάδια');
    // Ionic keeps the pages under this one, which may be this page too: no id may be there twice.
    expect(texts('[id]')).toEqual([]);
  });

  it('puts the two lasting signs, unread, beside what they do', async () => {
    const lasting = [...(await root()).querySelectorAll('[data-testid=accidentals-lasting]')];
    expect(lasting.map((line) => drawn(line.querySelector('svg[aria-hidden=true]')!))).toEqual(
      [LASTING_YFESIS, LASTING_DIESIS].map((sign) => ({ ...sign, extra: undefined })),
    );
    expect(lasting.map((line) => line.querySelector('span')!.textContent)).toEqual([
      'Μπαίνει στον Κε: ο Ζω έχει ύφεση.',
      'Μπαίνει στον Γα: ο Βου έχει δίεση.',
    ]);
  });
});
