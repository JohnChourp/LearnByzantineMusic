import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { type TimeExampleListener, TimeExamplePlayer } from '../../audio/time-example-player';
import { provideAppTransloco } from '../../i18n/transloco';
import { systemCues } from '../../logic/modes/systems';

import { SystemsComponent } from './systems.component';

describe('SystemsComponent (ClickUp 1amndjnwybb)', () => {
  let fixture: ComponentFixture<SystemsComponent>;
  let listener: TimeExampleListener;
  const player = {
    play: vi.fn((_cues: unknown, heard: TimeExampleListener) => {
      listener = heard;
      return Promise.resolve();
    }),
    stop: vi.fn(),
  };
  const root = () => fixture.nativeElement as HTMLElement;
  const texts = (selector: string) =>
    [...root().querySelectorAll(selector)].map((element) => element.textContent!.replace(/\s+/g, ' ').trim());
  const press = async (system: string): Promise<void> => {
    root().querySelector<HTMLElement>(`[data-testid=systems-listen-${system}]`)!.click();
    await fixture.whenStable();
  };

  const open = async (lang: 'el' | 'en'): Promise<void> => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [SystemsComponent],
      providers: [provideAppTransloco(), { provide: TimeExamplePlayer, useValue: player }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    fixture = TestBed.createComponent(SystemsComponent);
    await fixture.whenStable();
  };

  it('names each φθόγγος, as which one it is taken and how far it moved, in both languages', async () => {
    await open('el');
    expect(texts('[data-testid=systems-trochos-label]')).toEqual([
      'Δι, ως Πα',
      'Κε, ως Βου −2',
      'Ζω, ως Γα −4',
      'Νη ως Δι',
      'Πα ως Κε',
      'Βου',
      'Γα',
      'Δι',
      'Κε ως Πα',
      'Ζω ως Βου',
      'Νη΄ ως Γα',
      'Πα΄ ως Δι',
      'Βου΄ ως Κε +2',
    ]);
    TestBed.resetTestingModule();
    await open('en');
    expect(texts('[data-testid=systems-trochos-label]').slice(-2)).toEqual(['Pa΄ as Di', 'Vou΄ as Ke +2']);
  });

  it('plays one of the two at a time, marks the φθόγγος that sounds, and a second press stops it', async () => {
    await open('el');
    const buttons = '.systems__button';
    expect(texts(buttons)).toEqual(['Άκου τη διαπασών', 'Άκου τον τροχό']);
    await press('diapason');
    expect(player.play).toHaveBeenLastCalledWith(systemCues('diapason'), expect.anything());
    expect(texts(buttons)).toEqual(['Σταμάτα', 'Άκου τον τροχό']);
    await press('trochos');
    expect(player.play).toHaveBeenLastCalledWith(systemCues('trochos'), expect.anything());
    expect(texts(buttons)).toEqual(['Άκου τη διαπασών', 'Σταμάτα']);
    expect(root().querySelectorAll('[data-testid=systems-sounding]')).toHaveLength(0);

    listener.onNote(12);
    await fixture.whenStable();
    const sounding = [...root().querySelectorAll('[data-testid=systems-sounding]')];
    const highest = root().querySelectorAll('.systems__rung')[25];
    expect(sounding.map((dot) => dot.getAttribute('cy'))).toEqual([highest.getAttribute('y1')]);

    await press('trochos');
    expect(player.stop).toHaveBeenCalledTimes(1);
    expect(texts(buttons)).toEqual(['Άκου τη διαπασών', 'Άκου τον τροχό']);
    expect(root().querySelectorAll('[data-testid=systems-sounding]')).toHaveLength(0);
  });

  it('is silent once it has ended, the app is hidden or the page is gone', async () => {
    await open('el');
    await press('trochos');
    listener.onFinished();
    expect(fixture.componentInstance.now()).toBeNull();
    // Nothing of its own sounds: it stops nobody else's example.
    fixture.componentInstance.stop();
    expect(player.stop).not.toHaveBeenCalled();

    await press('trochos');
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    hidden.mockRestore();
    expect(player.stop).toHaveBeenCalledTimes(1);

    await press('diapason');
    fixture.destroy();
    expect(player.stop).toHaveBeenCalledTimes(2);
  });
});
