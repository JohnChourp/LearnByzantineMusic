import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { MORIA_PER_OCTAVE, NI_BASE_HZ } from '../../audio/tuning';
import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { provideAppTransloco } from '../../i18n/transloco';
import { TheorySourceLineComponent } from '../../lessons/theory-source-line.component';
import { TheorySourceCardComponent } from '../settings/theory-source-card.component';

import { NOT_FROM_THE_BOOK, TheorySourcePage } from './theory-source.page';

/** «Πηγή της θεωρίας» (ClickUp 1amndjnwycv): the page, and the two ways to it. */
describe('the source of the theory', () => {
  const navigateForward = vi.fn(() => Promise.resolve(true));

  async function language(lang: string): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: { navigateForward, back: vi.fn(), navigateRoot: vi.fn() } },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
  }

  beforeEach(() => navigateForward.mockClear());

  for (const [lang, book, line] of [
    ['el', 'Κωνσταντινούπολη, 1888', 'Θεωρία κατά τη Μουσική Επιτροπή του 1881 · Πηγή'],
    ['en', 'Constantinople, 1888', 'Theory after the Music Committee of 1881 · Source'],
  ] as const) {
    it(`names the book and what is the app's own, with the numbers the app plays by (${lang})`, async () => {
      await language(lang);
      const fixture = TestBed.createComponent(TheorySourcePage);
      fixture.detectChanges();
      const text = (id: string) =>
        (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="theory-source-${id}"]`)!.textContent;
      expect(text('book')).toContain('Στοιχειώδης διδασκαλία της εκκλησιαστικής μουσικής');
      expect(text('book')).toContain(book);
      expect(text('book')).toContain('1881');
      const own = text('ours');
      // The book's 36 τμήματα (§ 4, p. 32) are the code's μόρια two by two.
      expect(own).toContain(` ${MORIA_PER_OCTAVE / 2} `);
      expect(own).toContain(` ${MORIA_PER_OCTAVE} `);
      expect(own).toContain(` ${NI_BASE_HZ} Hz`);
      // The two chromatic scales by the names that the 8 Ήχοι page gives them: «μαλακό» … «σκληρό» χρωματικό.
      const strings = lang === 'el' ? el : en;
      const [soft, chromatic] = strings.eight_modes_genus_soft_chromatic.toLowerCase().split(' ');
      const [hard] = strings.eight_modes_genus_hard_chromatic.toLowerCase().split(' ');
      expect(own).toMatch(new RegExp(`«${soft}» \\S+ «${hard}» ${chromatic}`));
      expect((fixture.nativeElement as HTMLElement).querySelectorAll('li')).toHaveLength(NOT_FROM_THE_BOOK.length);
    });

    it(`opens from the line under a page of theory (${lang})`, async () => {
      await language(lang);
      const fixture = TestBed.createComponent(TheorySourceLineComponent);
      fixture.detectChanges();
      const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
      expect(button.textContent.replace(/\s+/g, ' ').trim()).toBe(line);
      button.click();
      expect(navigateForward).toHaveBeenCalledExactlyOnceWith('/theory-source');
    });
  }

  it('opens from its card in «Ρυθμίσεις»', async () => {
    await language('el');
    const fixture = TestBed.createComponent(TheorySourceCardComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.textContent).toContain('Δες την πηγή');
    button.click();
    expect(navigateForward).toHaveBeenCalledExactlyOnceWith('/theory-source');
  });
});
