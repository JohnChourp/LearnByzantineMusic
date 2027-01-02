import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { IonRouterOutlet, NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { NEVER } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { misfitOnPlagalSecond } from '../../logic/modes/misfit-scale.testing';
import type { PitchTrack } from '../../logic/recordings/analysis/pitch-track';
import { ExerciseBook } from '../../logic/trainer/exercise-book';
import { AnalysisSettingsStore } from '../../recordings/analysis/analysis-settings-store';
import { firstFrameAt } from '../../recordings/analysis/pitch-diagram';
import { AnalysisAborted, RecordingAnalyzer } from '../../recordings/analysis/recording-analyzer';

import { RecordingAnalysisPage, analysisClock } from './recording-analysis.page';

/** [seconds] of one steady pitch: the segmenter finds one note on it. */
function steady(hz: number, seconds: number): PitchTrack {
  const hopMs = 10;
  const frames = Array.from({ length: (seconds * 1000) / hopMs }, (_, i) => ({ timeMs: i * hopMs, frequencyHz: hz }));
  return { frames, hopMs, durationMs: seconds * 1000 };
}

/** The page on stand-ins; [render] draws it with its texts. */
function setUp(options: { stored?: Record<string, string>; track?: () => Promise<PitchTrack>; render?: boolean } = {}) {
  const back = vi.fn();
  const stored: Record<string, string> = { ...options.stored };
  const settings = {
    modeKey: vi.fn(async (context: string): Promise<string | null> => stored[`${context}|mode`] ?? null),
    startPhthong: vi.fn(async (context: string) => (stored[`${context}|start`] as never) ?? null),
    expected: vi.fn(async (context: string) => (stored[`${context}|expected`]?.split(',') ?? []) as never),
    chroa: vi.fn(async (context: string): Promise<string | null> => stored[`${context}|chroa`] ?? null),
    saveExpected: vi.fn(async () => undefined),
    saveScale: vi.fn(async () => undefined),
    exercises: vi.fn(async () => ExerciseBook.EMPTY),
  };
  const analyzer = { track: vi.fn(options.track ?? (async () => steady(220, 2))) };
  TestBed.configureTestingModule({
    providers: [
      { provide: AnalysisSettingsStore, useValue: settings },
      { provide: RecordingAnalyzer, useValue: analyzer },
      { provide: NavController, useValue: { back } },
      { provide: IonRouterOutlet, useValue: { canGoBack: () => true, stackWillChange: NEVER } },
      options.render
        ? provideAppTransloco()
        : { provide: TranslocoService, useValue: { translate: (key: string) => key } },
    ],
  });
  if (!options.render) TestBed.overrideComponent(RecordingAnalysisPage, { set: { template: '' } });
  const fixture = TestBed.createComponent(RecordingAnalysisPage);
  fixture.componentRef.setInput('uri', 'content://doc/a.flac');
  fixture.componentRef.setInput('rootUri', 'content://tree/root');
  fixture.componentRef.setInput('name', 'a.flac');
  return { page: fixture.componentInstance, fixture, settings, analyzer, back };
}

/** The page as Angular starts it (ngOnInit on the first check), once its analysis has ended. */
async function settled(fixture: ComponentFixture<RecordingAnalysisPage>, page: RecordingAnalysisPage): Promise<void> {
  fixture.detectChanges();
  await vi.waitFor(() => expect(['READY', 'NO_PITCH', 'FAILED']).toContain(page.state().status));
}

describe('RecordingAnalysisPage', () => {
  it('draws the native screen: the hero with the name, the cards, and the melody typed on its buttons', async () => {
    // jsdom draws on no canvas.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const { page, fixture, back } = setUp({ render: true });
    const root = fixture.nativeElement as HTMLElement;
    const one = (id: string) => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
    const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();
    await settled(fixture, page);
    // The texts come in a file of their own, after the page.
    await vi.waitFor(() => expect(text(one('lesson-title'))).toBe('Ανάλυση φθόγγων'));
    await fixture.whenStable();

    expect(text(one('lesson-subtitle'))).toBe('a.flac');
    expect(all('.lesson-card__title').map(text)).toEqual([
      'Κλίμακα',
      'Τι έψαλες',
      'Διάγραμμα',
      'Σύγκριση με τη μελωδία',
    ]);
    // It judges the pitch, not how the voice moves (ClickUp 1amndjnx8mc).
    expect(text(one('analysis-aid'))).toContain('τα ακούει ο δάσκαλος');
    expect(text(one('analysis-attractions'))).toContain('Οι έλξεις δεν υπολογίζονται');
    expect(all('.lesson-chip[aria-pressed="true"]').length).toBe(3);
    expect((one('analysis-backspace') as HTMLButtonElement).disabled).toBe(true);

    all('[data-testid="analysis-phthong"]')[1].click();
    await fixture.whenStable();
    expect(text(one('analysis-expected'))).toBe('Πα');
    expect((one('analysis-backspace') as HTMLButtonElement).disabled).toBe(false);
    expect(one('analysis-score')).not.toBeNull();
    one('analysis-clear')!.click();
    await fixture.whenStable();
    expect(one('analysis-expected')).toBeNull();

    one('lesson-back')!.click();
    expect(back).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('shows how much of the voice is analysed on a named bar, whole while nothing is', async () => {
    let analysing: (fraction: number) => void = () => undefined;
    const { fixture, analyzer } = setUp({
      render: true,
      track: (...args: unknown[]) => {
        analysing = args[1] as (fraction: number) => void;
        return new Promise(() => undefined);
      },
    });
    const bar = () =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="analysis-progress"]');
    fixture.detectChanges();
    await vi.waitFor(() => expect(analyzer.track).toHaveBeenCalled());
    // Still opening the file: only the moving bar, which has no value, and the same name.
    expect(bar()).toBeNull();
    // The texts come in a file of their own, after the page.
    await vi.waitFor(() => {
      fixture.detectChanges();
      const moving = (fixture.nativeElement as HTMLElement).querySelector('ion-progress-bar');
      expect(moving!.getAttribute('aria-label')).toBe('Ανάλυση φθόγγων');
    });

    analysing(0);
    fixture.detectChanges();
    expect(bar()!.getAttribute('role')).toBe('progressbar');
    expect(bar()!.getAttribute('aria-valuenow')).toBe('0');
    expect(bar()!.classList).not.toContain('lbm-progress--started');
    expect(bar()!.getAttribute('aria-label')).toBe('Ανάλυση φθόγγων');

    analysing(Math.fround(0.45));
    fixture.detectChanges();
    expect(bar()!.getAttribute('aria-valuenow')).toBe('45');
    expect(bar()!.classList).toContain('lbm-progress--started');
    expect(parseFloat(bar()!.style.getPropertyValue('--progress'))).toBeCloseTo(45, 3);
  });

  it('goes back only once when back is pressed twice while the page leaves', () => {
    const { page, back } = setUp();
    page.backAction();
    page.backAction();
    expect(back).toHaveBeenCalledOnce();
  });

  it('closes itself when it opens without a recording, once, and analyses nothing', async () => {
    const { page, fixture, analyzer, back } = setUp();
    fixture.componentRef.setInput('uri', undefined);
    await page.ngOnInit();
    page.backAction();
    expect(back).toHaveBeenCalledOnce();
    expect(analyzer.track).not.toHaveBeenCalled();
  });

  it('opens on what the recording stored, analyses it and finds what was sung', async () => {
    const { page, fixture, analyzer } = setUp({
      stored: { 'recording:content://doc/a.flac|mode': 'fourth', 'recording:content://doc/a.flac|expected': 'PA,VOU' },
    });
    await settled(fixture, page);

    expect(analyzer.track).toHaveBeenCalledWith(
      { rootUri: 'content://tree/root', uri: 'content://doc/a.flac', name: 'a.flac' },
      expect.any(Function),
      expect.any(AbortSignal),
    );
    const state = page.state();
    expect(state.mode.key).toBe('fourth');
    expect(state.status).toBe('READY');
    expect(state.notes.length).toBeGreaterThan(0);
    expect(state.expected).toEqual(['PA', 'VOU']);
    expect(state.comparison).not.toBeNull();
  });

  it('keeps the scale and the melody it is given, for its context', async () => {
    const { page, fixture, settings } = setUp();
    await settled(fixture, page);

    page.selectMode(page.modes[2]);
    expect(page.state().startPhthong).not.toBeNull();
    expect(settings.saveScale).toHaveBeenLastCalledWith(
      'recording:content://doc/a.flac',
      'third',
      page.state().startPhthong,
      null,
    );
    page.addExpected('GA');
    page.addExpected('DI');
    page.removeLastExpected();
    expect(settings.saveExpected).toHaveBeenLastCalledWith('recording:content://doc/a.flac', ['GA']);
    expect(page.state().comparison?.expected).toEqual(['GA']);
  });

  it('finds the notes again on the χρόα chosen, keeps it for its context, and drops it with a new mode', async () => {
    const { page, fixture, settings } = setUp();
    await settled(fixture, page);
    const plain = page.positions();

    page.selectChroa('KLITON');
    expect(page.state().chroa).toBe('KLITON');
    expect(page.positions()).not.toEqual(plain);
    expect(settings.saveScale).toHaveBeenLastCalledWith(
      'recording:content://doc/a.flac',
      'first',
      page.state().startPhthong,
      'KLITON',
    );

    page.selectMode(page.modes.find((mode) => mode.key === 'fourth')!);
    expect(page.state().chroa).toBeNull();
    expect(settings.saveScale).toHaveBeenLastCalledWith(
      'recording:content://doc/a.flac',
      'fourth',
      page.state().startPhthong,
      null,
    );
  });

  it('opens on the stored χρόα, and offers none that does not fit the mode', async () => {
    onTestFinished(misfitOnPlagalSecond());
    const opened = setUp({ stored: { 'recording:content://doc/a.flac|chroa': 'first:ZYGOS' } });
    await settled(opened.fixture, opened.page);
    expect(opened.page.state().chroa).toBe('ZYGOS');
    TestBed.resetTestingModule();

    const { page, fixture, settings } = setUp({
      stored: {
        'recording:content://doc/a.flac|mode': 'plagal_second',
        'recording:content://doc/a.flac|chroa': 'plagal_second:SPATHI',
      },
    });
    await settled(fixture, page);
    expect(page.state().chroa).toBeNull();
    expect(page.chroaOptions().find((option) => option.chroa.name === 'SPATHI')?.fits).toBe(false);
    const saves = settings.saveScale.mock.calls.length;
    page.selectChroa('SPATHI');
    expect(page.state().chroa).toBeNull();
    expect(settings.saveScale.mock.calls.length).toBe(saves);
  });

  it('opens without the χρόα kept for another mode, as after an import that changed the mode alone', async () => {
    const { page, fixture } = setUp({
      stored: {
        'recording:content://doc/a.flac|mode': 'fourth',
        'recording:content://doc/a.flac|chroa': 'first:KLITON',
      },
    });
    await settled(fixture, page);
    expect(page.state().mode.key).toBe('fourth');
    expect(page.state().chroa).toBeNull();
  });

  it('keeps the stored mode and melody when only the χρόα cannot be read', async () => {
    const { page, fixture, settings } = setUp({
      stored: { 'recording:content://doc/a.flac|mode': 'fourth', 'recording:content://doc/a.flac|expected': 'DI' },
    });
    settings.chroa.mockRejectedValue(new Error('broken'));
    await settled(fixture, page);
    expect(page.state().mode.key).toBe('fourth');
    expect(page.state().expected).toEqual(['DI']);
    expect(page.state().chroa).toBeNull();
  });

  it('ignores a choice made before the stored settings are on the page', async () => {
    let settle: (value: string | null) => void = () => undefined;
    const { page, fixture, settings } = setUp();
    settings.chroa.mockImplementation(() => new Promise<string | null>((resolve) => (settle = resolve)));
    fixture.detectChanges();
    await vi.waitFor(() => expect(settings.chroa).toHaveBeenCalled());

    page.selectChroa('KLITON');
    page.selectStart('DI');
    page.addExpected('GA');
    expect(settings.saveScale).not.toHaveBeenCalled();
    expect(settings.saveExpected).not.toHaveBeenCalled();

    settle('first:ZYGOS');
    await settled(fixture, page);
    expect(page.state().chroa).toBe('ZYGOS');
    page.selectChroa('KLITON');
    expect(settings.saveScale).toHaveBeenLastCalledWith(
      'recording:content://doc/a.flac',
      'first',
      page.state().startPhthong,
      'KLITON',
    );
  });

  it('outlines what the step pressed was sung as, until the melody or the scale changes (1amndjnrnee)', async () => {
    const { page, fixture, settings } = setUp();
    await settled(fixture, page);
    page.addExpected('PA');
    page.addExpected('VOU');
    const [sung, missing] = page.steps();
    // What is missing was not sung: there is nothing to press.
    expect([sung.note, missing.note]).toEqual([page.state().notes[0], null]);
    expect(page.chosenStep()).toBeNull();

    page.showOnDiagram(sung.note!);
    expect(page.chosenStep()).toBe(page.steps()[0]);
    // The first φθόγγος it is on already is kept for the recording, and finds the same notes.
    page.selectStart('PA');
    expect(settings.saveScale).toHaveBeenCalled();
    expect(page.chosenStep()?.note).toBe(sung.note);

    page.selectStart('DI');
    expect(page.chosenStep()).toBeNull();
    page.showOnDiagram(page.state().notes[0]);
    expect(page.chosenStep()).not.toBeNull();
    page.removeLastExpected();
    expect(page.chosenStep()).toBeNull();
    // With no melody there is no comparison, and no step.
    page.clearExpected();
    page.showOnDiagram(page.state().notes[0]);
    expect(page.chosenStep()).toBeNull();
  });

  it('scrolls to the diagram from a step, and back to that step, at once with reduced motion (1amndjnrnee)', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('matchMedia', () => ({ matches: true }) as MediaQueryList);
    const scrolled: [string | null, ScrollIntoViewOptions][] = [];
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement, options) {
      scrolled.push([this.dataset['testid'] ?? this.textContent.trim(), options as ScrollIntoViewOptions]);
    };
    try {
      const { page, fixture } = setUp({ render: true });
      await settled(fixture, page);
      const root = fixture.nativeElement as HTMLElement;
      const buttons = () => [...root.querySelectorAll<HTMLElement>('[data-testid="analysis-steps"] button')];
      const back = () => root.querySelector<HTMLElement>('[data-testid="analysis-back-to-steps"]');
      // The texts come in a file of their own, after the page.
      await vi.waitFor(() =>
        expect(root.querySelector('[data-testid="lesson-title"]')!.textContent.trim()).toBe('Ανάλυση φθόγγων'),
      );
      page.addExpected('PA');
      page.addExpected('VOU');
      await fixture.whenStable();
      expect(buttons().map((button) => button.textContent.trim())).toEqual(['✓ Πα · 0:00']);
      expect(root.querySelector('[data-testid="analysis-steps"]')!.textContent).toContain('– Βου');
      expect(back()).toBeNull();

      buttons()[0].click();
      await fixture.whenStable();
      expect(scrolled).toEqual([['analysis-diagram', { behavior: 'auto', block: 'start' }]]);
      expect(root.querySelector('.diagram')!.getAttribute('aria-label')).toBe(
        'Διάγραμμα του ύψους στον χρόνο. Με περίγραμμα: ✓ Πα · 0:00',
      );

      back()!.click();
      expect(scrolled[1]).toEqual(['✓ Πα · 0:00', { behavior: 'auto', block: 'center' }]);
      expect(document.activeElement).toBe(buttons()[0]);

      // Another melody: no step is chosen in it, and the way back leads to the card's title.
      page.removeLastExpected();
      await fixture.whenStable();
      expect(page.chosenStep()).toBeNull();
      back()!.click();
      expect(scrolled[2]).toEqual(['Σύγκριση με τη μελωδία', { behavior: 'auto', block: 'start' }]);
      expect(document.activeElement?.id).toBe('analysis-compare-title');
    } finally {
      // jsdom has none of its own.
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it('says a recording failed, and tries again on retry', async () => {
    let fail = true;
    const { page, fixture, analyzer } = setUp({
      track: async () => {
        if (fail) throw new Error('DECODE_FAILED');
        return steady(220, 2);
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await settled(fixture, page);
    expect(page.state().status).toBe('FAILED');

    fail = false;
    page.retry();
    await vi.waitFor(() => expect(page.state().status).toBe('READY'));
    expect(analyzer.track).toHaveBeenCalledTimes(2);
  });

  it('stops the analysis when the page closes, and shows no failure for it', async () => {
    let signal: AbortSignal | undefined;
    const { page, fixture } = setUp({
      track: (...args: unknown[]) =>
        new Promise((_, reject) => {
          signal = args[2] as AbortSignal;
          signal.addEventListener('abort', () => reject(new AnalysisAborted()));
        }),
    });
    fixture.detectChanges();
    await vi.waitFor(() => expect(signal).toBeDefined());

    fixture.destroy();
    await fixture.whenStable();

    expect(signal?.aborted).toBe(true);
    expect(page.state().status).toBe('DECODING');
  });

  it('decodes nothing when the page closes while its settings are still read', async () => {
    let settle: (value: string | null) => void = () => undefined;
    const { page, fixture, settings, analyzer } = setUp();
    settings.modeKey.mockImplementation(() => new Promise<string | null>((resolve) => (settle = resolve)));
    fixture.detectChanges();
    await vi.waitFor(() => expect(settings.modeKey).toHaveBeenCalled());

    fixture.destroy();
    settle(null);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(analyzer.track).not.toHaveBeenCalled();
    expect(page.state().status).toBe('DECODING');
  });

  it('finds the first frame of a window by its time', () => {
    const frames = [0, 10, 20, 30].map((timeMs) => ({ timeMs }));
    expect(firstFrameAt(frames, -5)).toBe(0);
    expect(firstFrameAt(frames, 10)).toBe(1);
    expect(firstFrameAt(frames, 11)).toBe(2);
    expect(firstFrameAt(frames, 31)).toBe(4);
  });

  it('writes times as m:ss', () => {
    expect(analysisClock(0)).toBe('0:00');
    expect(analysisClock(65_400)).toBe('1:05');
  });

  it('opens «my exercises» as a dialog, says when there are none, and uses the one chosen', async () => {
    const { page, fixture, settings } = setUp();
    await settled(fixture, page);
    await page.openExercises();
    expect(settings.exercises).toHaveBeenCalled();
    expect(page.exercises()).toEqual({ choices: [], newerFormat: false });

    page.chooseExercise({ name: 'Άσκηση', phthongs: ['PA', 'VOU'] as never });
    expect(page.exercises()).toBeNull();
    expect(page.state().expected).toEqual(['PA', 'VOU']);
  });

  it('asks in the same dialog before it replaces a melody, and «no» goes back to the list, as natively', async () => {
    const { page, fixture } = setUp();
    await settled(fixture, page);
    page.addExpected('GA');
    await page.openExercises();
    const choice = { name: 'Άσκηση', phthongs: ['PA', 'VOU'] as never };

    page.chooseExercise(choice);
    expect(page.replacing()).toEqual(choice);
    expect(page.state().expected).toEqual(['GA']);
    // Back, or a press outside: the question goes, the list stays.
    expect(await page.mayDismiss()).toBe(false);
    expect(page.replacing()).toBeNull();
    expect(page.exercises()).not.toBeNull();
    expect(await page.mayDismiss()).toBe(true);

    page.chooseExercise(choice);
    page.useExercise(choice);
    expect(page.state().expected).toEqual(['PA', 'VOU']);
    expect(page.exercises()).toBeNull();
    expect(await page.mayDismiss()).toBe(true);
  });
});
