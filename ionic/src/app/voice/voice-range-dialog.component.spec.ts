import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { formatAndroid } from '../i18n/android-format';
import { provideAppTransloco } from '../i18n/transloco';
import { MIN_HELD_SAMPLES, adviseVoiceRange } from '../logic/voice/voice-range-advisor';

import { VOICE_SAMPLE_EVERY_MS, VoiceRangeDialogComponent } from './voice-range-dialog.component';

/** The native `VoiceRangeDialog`: its steps on screen, the microphone only while a step listens, and the answer. */
describe('VoiceRangeDialogComponent (native VoiceRangeDialog)', () => {
  let fixture: ComponentFixture<VoiceRangeDialogComponent>;
  let listened: boolean[];
  let applied: number[];
  let closed: number;

  beforeEach(async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [VoiceRangeDialogComponent], providers: [provideAppTransloco()] });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load('el'));
    await firstValueFrom(transloco.load('en'));
  });

  afterEach(() => {
    fixture?.destroy();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  function render(currentShift = 0, lang = 'el'): void {
    TestBed.inject(TranslocoService).setActiveLang(lang);
    fixture = TestBed.createComponent(VoiceRangeDialogComponent);
    fixture.componentRef.setInput('currentShift', currentShift);
    listened = [];
    applied = [];
    closed = 0;
    fixture.componentInstance.listen.subscribe((on) => listened.push(on));
    fixture.componentInstance.apply.subscribe((moria) => applied.push(moria));
    fixture.componentInstance.closed.subscribe(() => closed++);
    fixture.detectChanges();
  }

  const text = (): string => (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ').trim();
  const button = (id: 'voice-next' | 'voice-dismiss'): HTMLButtonElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);

  function tap(id: 'voice-next' | 'voice-dismiss'): void {
    button(id)!.click();
    fixture.detectChanges();
  }

  /** The host hears [hz] for [samples] of the dialog's steady reads. */
  function hear(hz: number | null, samples = MIN_HELD_SAMPLES): void {
    fixture.componentRef.setInput('heardHz', hz);
    fixture.detectChanges();
    vi.advanceTimersByTime(VOICE_SAMPLE_EVERY_MS * samples);
    fixture.detectChanges();
  }

  /** Sings [low] then [high], each held long enough, and taps «Έτοιμο» after each. */
  function sing(low: number, high: number): void {
    tap('voice-next');
    hear(low);
    tap('voice-next');
    hear(high);
    tap('voice-next');
  }

  it('says on the introduction that a background ison will stop, only when told so (from Settings)', () => {
    render();
    const hint = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="voice-ison-will-stop"]');
    expect(hint()).toBeNull();
    fixture.componentRef.setInput('isonWillStop', true);
    fixture.detectChanges();
    expect(hint()!.textContent!.trim()).toBe(TestBed.inject(TranslocoService).translate('voice_test_ison_will_stop'));
    tap('voice-next');
    expect(hint()).toBeNull();
  });

  it('opens on the introduction, and asks for the microphone only from «Ξεκίνα» on', () => {
    render();
    expect(text()).toContain('Βρες τη φωνή σου');
    expect(text()).toContain('Περίπου 30 δευτερόλεπτα');
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Όχι τώρα');
    expect(button('voice-next')!.textContent!.trim()).toBe('Ξεκίνα');
    expect(listened).toEqual([false]);

    tap('voice-next');
    expect(listened).toEqual([false, true]);
    expect(text()).toContain('Ψάλε τον χαμηλότερο φθόγγο');
    expect(text()).toContain('Περιμένω να ακούσω…');
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Ακύρωση');
    expect(button('voice-next')!.textContent!.trim()).toBe('Έτοιμο');
    expect(button('voice-next')!.disabled).toBe(true);
  });

  it('reads what it hears at a steady rate, and ends a step only on a held note', () => {
    render();
    tap('voice-next');
    hear(220.6, MIN_HELD_SAMPLES - 1);
    expect(text()).toContain('Ακούω: 221 Hz');
    expect(button('voice-next')!.disabled).toBe(true);
    hear(220.6, 1);
    expect(button('voice-next')!.disabled).toBe(false);

    tap('voice-next');
    expect(text()).toContain('Τώρα τον ψηλότερο');
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Ακύρωση');
    expect(button('voice-next')!.disabled).toBe(true);
    // The same step keeps listening, and asks nothing new of the host.
    expect(listened).toEqual([false, true]);
    // Silence is not a note.
    hear(null);
    expect(text()).toContain('Περιμένω να ακούσω…');
    expect(button('voice-next')!.disabled).toBe(true);
  });

  it('suggests a shift for the range, and «Εφαρμογή» applies it and closes', () => {
    const advice = adviseVoiceRange(220.4, 440)!;
    expect(advice.globalShiftMoria).not.toBe(0);
    render();
    sing(220.4, 440);
    expect(listened).toEqual([false, true, false]);
    expect(text()).toContain('από 220 έως 440 Hz — περίπου 1,0 οκτάβες');
    expect(text()).toContain(formatAndroid('καθολική μεταφορά βάσης %1$+d μόρια', [advice.globalShiftMoria]));
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Όχι');
    expect(button('voice-next')!.textContent!.trim()).toBe('Εφαρμογή');

    tap('voice-next');
    expect(applied).toEqual([advice.globalShiftMoria]);
    expect(closed).toBe(1);
  });

  it('«Όχι» closes and applies nothing', () => {
    render();
    sing(220.4, 440);
    tap('voice-dismiss');
    expect(applied).toEqual([]);
    expect(closed).toBe(1);
  });

  it('says when the suggestion is the shift in force, and offers only «Κλείσιμο»', () => {
    const shift = adviseVoiceRange(220.4, 440)!.globalShiftMoria;
    render(shift);
    sing(220.4, 440);
    expect(text()).toContain(formatAndroid('ταιριάζει ήδη με τη μεταφορά που έχεις (%1$+d μόρια)', [shift]));
    expect(button('voice-dismiss')).toBeNull();
    expect(button('voice-next')!.textContent!.trim()).toBe('Κλείσιμο');

    tap('voice-next');
    expect(applied).toEqual([]);
    expect(closed).toBe(1);
  });

  it('asks again when the high note is not above the low one, and «Ξανά» listens again', () => {
    render();
    sing(440, 220);
    expect(text()).toContain('Ο ψηλός φθόγγος πρέπει να είναι πάνω από τον χαμηλό');
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Ακύρωση');
    expect(button('voice-next')!.textContent!.trim()).toBe('Ξανά');

    tap('voice-next');
    expect(listened).toEqual([false, true, false, true]);
    expect(text()).toContain('Ψάλε τον χαμηλότερο φθόγγο');
  });

  it('says when the microphone is refused, before anything is heard or over what it last heard', () => {
    render();
    tap('voice-next');
    fixture.componentRef.setInput('micDenied', true);
    fixture.detectChanges();
    expect(text()).toContain('Χρειάζεται η άδεια του μικροφώνου');
    expect(text()).not.toContain('Περιμένω');
    hear(220);
    expect(text()).toContain('Χρειάζεται η άδεια του μικροφώνου');
    expect(text()).not.toContain('Ακούω');
  });

  it('reads every 50 ms, and from the first moment of each step', () => {
    expect(VOICE_SAMPLE_EVERY_MS).toBe(50);
    render();
    tap('voice-next');
    hear(220.4);
    fixture.componentRef.setInput('heardHz', 440);
    fixture.detectChanges();
    // The highest step reads 440 at once, then every 50 ms: ten reads by 450 ms.
    tap('voice-next');
    vi.advanceTimersByTime(50 * (MIN_HELD_SAMPLES - 2));
    fixture.detectChanges();
    expect(button('voice-next')!.disabled).toBe(true);
    vi.advanceTimersByTime(50);
    fixture.detectChanges();
    expect(button('voice-next')!.disabled).toBe(false);
  });

  /** The timers still pending once everything due has run: the steady reads, if they still go on. */
  function pendingTimers(): number {
    vi.advanceTimersByTime(1000);
    return vi.getTimerCount();
  }

  it('«Ακύρωση» closes while a step listens, and the reads stop with the dialog', () => {
    render();
    tap('voice-next');
    expect(pendingTimers()).toBe(1);
    tap('voice-dismiss');
    expect(closed).toBe(1);
    fixture.destroy();
    expect(pendingTimers()).toBe(0);
  });

  it('stops reading once the steps stop listening', () => {
    render();
    sing(220.4, 440);
    expect(pendingTimers()).toBe(0);
  });

  it('fades out as it last was, while the host applies the shift as it closes', () => {
    const advice = adviseVoiceRange(220.4, 440)!;
    render();
    sing(220.4, 440);
    tap('voice-next');
    fixture.componentRef.setInput('currentShift', advice.globalShiftMoria);
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(text()).toContain(formatAndroid('καθολική μεταφορά βάσης %1$+d μόρια', [advice.globalShiftMoria]));
    expect(text()).not.toContain('ταιριάζει ήδη');
    expect(button('voice-dismiss')!.textContent!.trim()).toBe('Όχι');
  });

  it('closed while it hears, it keeps what it heard as it fades out, and stops reading', () => {
    render();
    tap('voice-next');
    hear(220.4, 2);
    tap('voice-dismiss');
    fixture.componentRef.setInput('heardHz', null);
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    expect(text()).toContain('Ακούω: 220 Hz');
    expect(pendingTimers()).toBe(0);
  });

  it('answers no button while it fades out', () => {
    render();
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    tap('voice-next');
    expect(listened).toEqual([false]);
    expect(text()).toContain('Περίπου 30 δευτερόλεπτα');
  });

  it('writes the octaves with the decimal mark of the language shown', () => {
    render(0, 'en');
    sing(220.4, 440);
    expect(text()).toContain('from 220 to 440 Hz — about 1.0 octaves');
  });
});
