import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from '@capacitor/app';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Subject, firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import type { Note, NoteSaveRequest } from '../../logic/notes/notes-editor-sync';
import { AppNotes } from '../../notes/app-notes';

import { NotesPage } from './notes.page';

const AT = new Date(2026, 11, 9, 14, 5, 7).getTime();

function note(id: string, title: string, body: string): Note {
  return { id, title, body, createdAtEpochMs: AT, updatedAtEpochMs: AT };
}

/** The page around the session: its rows, and the saves on the way out. The flows are in `e2e/notes.spec.ts`. */
describe('NotesPage (native NotesActivity, NotesScreen)', () => {
  let fixture: ComponentFixture<NotesPage>;
  let saves: NoteSaveRequest[];
  let hidden: boolean;

  beforeEach(async () => {
    saves = [];
    hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const changes = new Subject<readonly Note[]>();
    TestBed.configureTestingModule({
      imports: [NotesPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: {} },
        {
          provide: AppNotes,
          useValue: {
            changes,
            load: async () =>
              changes.next([note('a', 'Δόξα', 'α'), note('b', ' \n', 'γ'.repeat(5_000)), note('c', 'Χ', ' ')]),
            save: async (request: NoteSaveRequest) => void saves.push(request),
          },
        },
      ],
    });
    await firstValueFrom(TestBed.inject(TranslocoService).load('el'));
    fixture = TestBed.createComponent(NotesPage);
    await fixture.whenStable();
    // The app plugin loads by itself; once it answers, the page's listener is on.
    await App.getState();
  });

  afterEach(() => vi.restoreAllMocks());

  function rows(part: string): string[] {
    const found = (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="notes-row"] .note__${part}`);
    return [...found].map((element) => element.textContent.trim());
  }

  async function toBackground(): Promise<void> {
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await fixture.whenStable();
  }

  it('names a note with a blank title or text, and lays out only the start of a long one', () => {
    expect(rows('title')).toEqual(['Δόξα', 'Χωρίς τίτλο', 'Χ']);
    expect(rows('body')).toEqual(['α', 'γ'.repeat(400), 'Κενό περιεχόμενο']);
    expect(rows('updated')[0]).toBe('Τελευταία ενημέρωση: 09/12/2026 14:05:07');
  });

  it('saves the open text when the app goes to the background, where a timer may not run', async () => {
    fixture.componentInstance.session.editBody('αβ');
    await toBackground();
    expect(saves).toEqual([{ noteId: 'a', title: 'Δόξα', body: 'αβ' }]);
  });

  it('saves the open text as the page is left, and listens no more once it is gone', async () => {
    fixture.componentInstance.session.editBody('αβγ');
    fixture.componentInstance.ionViewWillLeave();
    expect(saves).toEqual([{ noteId: 'a', title: 'Δόξα', body: 'αβγ' }]);
    const saveOpen = vi.spyOn(fixture.componentInstance.session, 'saveOpen');
    fixture.destroy();
    await Promise.resolve();
    await toBackground();
    expect(saveOpen).not.toHaveBeenCalled();
  });
});
