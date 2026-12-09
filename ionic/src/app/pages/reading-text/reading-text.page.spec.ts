import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { CalendarDataset } from '../../calendar/calendar-dataset';
import { provideAppTransloco } from '../../i18n/transloco';
import type { CalendarDayReadings, ParsedCalendarDataset } from '../../logic/calendar/celebrations';

import { ReadingTextPage } from './reading-text.page';

const APOSTLE = {
  id: '2026-12-09-apostle-1',
  reference: 'ΠΡΟΣ ΓΑΛΑΤΑΣ Δ´ 22 - 27',
  textAncient: '22 γέγραπται γὰρ ὅτι Ἀβραὰμ δύο υἱοὺς ἔσχεν',
  // A passage keeps its own line break.
  textModern: '22 Διότι εκεί έχει γραφή\nότι ο Αβραάμ απέκτησε δύο παιδιά',
};
const GOSPEL = {
  id: '2026-12-09-gospel-1',
  reference: 'ΚΑΤΑ ΛΟΥΚΑΝ Η´ 16 - 21',
  textAncient: '16 Οὐδεὶς δὲ λύχνον ἅψας',
  textModern: '16 Κανείς δε, όταν ανάψη λύχνον',
};

function dataset(): ParsedCalendarDataset {
  const readings: CalendarDayReadings = { apostle: [APOSTLE], gospel: [GOSPEL] };
  return { celebrationsByDate: new Map(), readingsByDate: new Map([['2026-12-09', readings]]) };
}

/** The native `ReadingTextActivity` and `ReadingTextScreen`, on the page's own state and template. */
describe('ReadingTextPage (native ReadingTextActivity, ReadingTextScreen)', () => {
  let fixture: ComponentFixture<ReadingTextPage>;
  let read: (parsed: ParsedCalendarDataset) => void;

  /** Opens the page as a reading of the calendar opens it, while the εορτολόγιο is still being read. */
  async function open(params: { id?: string; date?: string }, lang = 'el'): Promise<void> {
    TestBed.configureTestingModule({
      imports: [ReadingTextPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: { back: vi.fn(), navigateRoot: vi.fn() } },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    TestBed.inject(CalendarDataset).useReader(
      () =>
        new Promise((resolve) => {
          read = resolve;
        }),
    );
    fixture = TestBed.createComponent(ReadingTextPage);
    if (params.id !== undefined) fixture.componentRef.setInput('id', params.id);
    if (params.date !== undefined) fixture.componentRef.setInput('date', params.date);
    await settle();
  }

  /** The read is not a task Angular waits for: a macrotask lets it finish. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  async function loaded(): Promise<void> {
    read(dataset());
    await settle();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const find = (testId: string) => root().querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const text = (testId: string) => find(testId)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const pressed = (testId: string) => find(testId)?.getAttribute('aria-pressed');

  function press(testId: string): void {
    find(testId)!.click();
    fixture.detectChanges();
  }

  it('says «Φόρτωση…» in both cards, with no choice, until the εορτολόγιο is read', async () => {
    await open({ id: APOSTLE.id, date: '2026-12-09' });

    expect(text('lesson-title')).toBe('Κείμενο αναγνώσματος');
    expect(text('reading-reference')).toBe('Φόρτωση…');
    expect(text('reading-text')).toBe('Φόρτωση…');
    expect(find('reading-mode-ancient')).toBeNull();

    await loaded();
    expect(text('reading-reference')).toBe(APOSTLE.reference);
    expect(text('reading-text')).toBe(APOSTLE.textAncient);
  });

  it('opens on the ancient text; Νεοελληνικά and Αρχαία swap the passage, the chosen one filled', async () => {
    await open({ id: GOSPEL.id, date: '2026-12-09' });
    await loaded();

    expect(text('reading-reference')).toBe(GOSPEL.reference);
    expect([text('reading-mode-ancient'), text('reading-mode-modern')]).toEqual(['Αρχαία', 'Νεοελληνικά']);
    expect([pressed('reading-mode-ancient'), pressed('reading-mode-modern')]).toEqual(['true', 'false']);
    expect(text('reading-text')).toBe(GOSPEL.textAncient);

    press('reading-mode-modern');
    expect([pressed('reading-mode-ancient'), pressed('reading-mode-modern')]).toEqual(['false', 'true']);
    expect(text('reading-text')).toBe(GOSPEL.textModern);

    press('reading-mode-ancient');
    expect(text('reading-text')).toBe(GOSPEL.textAncient);
  });

  it('shows the passage as it is written, with its own line breaks and nothing around it', async () => {
    await open({ id: APOSTLE.id, date: '2026-12-09' });
    await loaded();
    press('reading-mode-modern');

    expect(find('reading-text')!.textContent).toBe(APOSTLE.textModern);
  });

  it('says the reference and the text were not found, with no choice, for a reading that is not there', async () => {
    for (const params of [{ id: 'missing', date: '2026-12-09' }, { id: APOSTLE.id, date: '2026-12-10' }, {}]) {
      TestBed.resetTestingModule();
      await open(params);
      await loaded();

      expect(text('reading-reference')).toBe('Δεν βρέθηκε παραπομπή αναγνώσματος.');
      expect(text('reading-text')).toBe('Δεν βρέθηκε πλήρες κείμενο για το ανάγνωσμα.');
      expect(find('reading-mode-ancient')).toBeNull();
      expect(find('reading-mode-modern')).toBeNull();
    }
  });

  it('speaks English with the app', async () => {
    await open({ id: APOSTLE.id, date: '2026-12-09' }, 'en');
    await loaded();

    expect(text('lesson-title')).toBe('Reading text');
    expect([...root().querySelectorAll('.lesson-card__title')].map((title) => title.textContent!.trim())).toEqual([
      'Reference',
      'Text',
    ]);
    expect([text('reading-mode-ancient'), text('reading-mode-modern')]).toEqual(['Ancient', 'Modern Greek']);
  });
});
