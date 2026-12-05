import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonPopover, IonRange, IonToggle } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { caretDown, handLeft, library, refresh } from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';

import { AudioRoute } from '../../audio/native/audio-route';
import { PageIson } from '../../audio/page-ison';
import { PitchMirror } from '../../audio/pitch-mirror';
import type { ToneTimbreName } from '../../audio/tone-voice';
import { TouchTones } from '../../audio/touch-tones';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { APICHIMA_SPEED_MS, apichimaFrequencies, playableApichima } from '../../logic/modes/apichima';
import {
  EIGHT_MODES,
  type EightMode,
  GENUS_ORDER,
  MODE_THEORY,
  TIMBRE_OPTIONS,
  eightModeName,
  eightModeScale,
  eightModesIndexOf,
  genusAccent,
  tonicIndices,
} from '../../logic/modes/eight-modes';
import { TOUR_STOPS, type TourStopKey, nextFirstRun } from '../../logic/modes/eight-modes-first-run';
import { isonChoices } from '../../logic/modes/ison-drone';
import { readLadderPitch, readingInTune, readingLabel } from '../../logic/modes/ladder-pitch-mirror';
import { LADDER_OCTAVES, modeLadder } from '../../logic/modes/scales';
import {
  BASE_SHIFT_DEFAULT_MORIA,
  BASE_SHIFT_MAX_MORIA,
  BASE_SHIFT_MIN_MORIA,
  clampBaseShift,
  combinedBaseShift,
} from '../../logic/music/base-shift';
import type { Phthong } from '../../logic/music/phthong';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import { LinkedTheoryTextComponent } from '../../modes/linked-theory-text.component';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { LANGUAGE_GREEK } from '../../settings/app-language';

import { ApichimaPlayerComponent } from './apichima-player.component';
import { IsonCardComponent, type IsonState } from './ison-card.component';
import { RangeValueTextDirective } from './range-value-text.directive';
import { ScaleLadderComponent } from './scale-ladder.component';
import { TourPanelComponent } from './tour-panel.component';

/** How long a screen reader's activation of a pill sounds its tone. */
const PULSE_MS = 650;

/** The tour panel's gap from the screen's edge, kept clear below each stop too. */
const TOUR_PANEL_MARGIN_PX = 12;

/**
 * «Κλίμακες των 8 Ήχων», first part, ported from the native `EightModesActivity` and `EightModesScreen` (ClickUp
 * 1amndjntq9b): the ☰ pages menu, the γένος legend, the mode picker coloured by γένος, the three-octave ladder to
 * press and hold (native touch tones, gate 02), the timbre, the mode's own «Μεταφορά βάσης», and the numbered details
 * of the mode; and (PR 6a) the ison with «Ίσον σε…», «Πού είμαι», the απήχημα's playback and the first-run tour.
 *
 * **The ison** is this page's own, in the worklet ([PageIson]): it is silenced when the page is left or hidden and
 * comes back on return, as the native page's drone does in onStop/onStart. «Συνέχισε στο παρασκήνιο» and its
 * notification come with PR 6b. **«Πού είμαι»** releases the microphone the same way and takes it again on return.
 *
 * **The first run.** The native page offers «Βρες τη φωνή σου» first, then the tour. The voice test comes with subtask
 * 08, so until then the page goes straight to the tour and leaves the offer's flag unset: the offer still shows, once,
 * when the test is there.
 *
 * `mode` (a mode key) opens the page on that mode **for this opening only**: the saved mode changes only by a tap
 * here, so following the home's tone card never moves where the page opens from its own tile.
 *
 * Every ladder adds the voice's global shift to the mode's own, clamped at the point of use; the slider shows and
 * saves only the mode's own.
 */
@Component({
  selector: 'app-eight-modes',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonPopover,
    IonRange,
    IonToggle,
    NgTemplateOutlet,
    TranslocoPipe,
    LessonHeroComponent,
    LinkedTheoryTextComponent,
    ApichimaPlayerComponent,
    IsonCardComponent,
    RangeValueTextDirective,
    ScaleLadderComponent,
    TourPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './eight-modes.page.html',
  styleUrl: './eight-modes.page.scss',
})
export class EightModesPage implements OnDestroy {
  readonly mode = input<string>();

  private readonly prefs = inject(EightModesPrefs);
  private readonly tones = inject(TouchTones);
  private readonly navigation = inject(TheoryNavigation);
  private readonly ison = inject(PageIson);
  private readonly mirror = inject(PitchMirror);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly content = viewChild(IonContent);
  private readonly tourPanel = viewChild('tourPanel', { read: ElementRef<HTMLElement> });

  readonly modes = EIGHT_MODES;
  readonly genera = GENUS_ORDER;
  readonly timbres = TIMBRE_OPTIONS;
  readonly minShift = BASE_SHIFT_MIN_MORIA;
  readonly maxShift = BASE_SHIFT_MAX_MORIA;
  readonly genusAccent = genusAccent;
  readonly modeName = eightModeName;
  /** A style's rows: its system, then its dominants, cadences and final cadences, which the table gives as one. */
  readonly styleFields = [
    'mode_theory_field_system',
    'mode_theory_field_dominant_phthongs',
    'mode_theory_field_cadences',
    'mode_theory_field_final_cadences',
  ] as const;

  /** Null until the saved state is read: the page shows nothing it would then have to take back. */
  readonly selected = signal<number | null>(null);
  readonly timbre = signal<ToneTimbreName>('CLEAN');
  readonly shifts = signal<Record<string, number>>({});
  readonly globalShift = signal(BASE_SHIFT_DEFAULT_MORIA);
  readonly activeIndex = signal(-1);
  readonly pickerOpen = signal(false);
  /** The tap that opened the picker: the popover hangs under the field it came from, as wide. */
  pickerEvent?: Event;

  /** The ison is wanted; it sounds only while the page is shown ([shown]). */
  readonly droneOn = signal(false);
  /** Where «Ίσον σε…» moved the ison; null is the mode's base. A new ήχος starts on its base; never saved. */
  readonly isonChoice = signal<Phthong | null>(null);
  /** «Πού είμαι» is on; the microphone is open only while the page is shown. */
  readonly listening = signal(false);
  readonly micDenied = this.mirror.denied;
  /** Media plays from the phone's own speaker; off until the device says so, as the native default. */
  readonly onPhoneSpeaker = signal(false);
  /** The page is on screen: not left for another page, not hidden behind another app. */
  private readonly shown = signal(true);
  /** The page is the one in front of the app's stack: a page left for another one stays hidden on the app's return. */
  private active = true;
  /** The απήχημα's sounding step, or -1. */
  readonly apichimaIndex = signal(-1);
  readonly touring = signal(false);
  readonly tourStep = signal(0);
  readonly tourStops = TOUR_STOPS;
  readonly tourPanelHeight = signal(0);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  /** The Greek strings are loaded: the απήχημα's φθόγγοι are read from them whatever the language shown. */
  private readonly greekLoaded = signal(false);

  readonly row = computed(() => EIGHT_MODES[this.selected() ?? 0]);
  readonly scale = computed(() => eightModeScale(this.row()));
  readonly accent = computed(() => genusAccent(this.scale().genus));
  readonly ownShift = computed(() => this.shifts()[this.row().mode.key] ?? BASE_SHIFT_DEFAULT_MORIA);
  readonly ladder = computed(() => modeLadder(this.scale(), combinedBaseShift(this.ownShift(), this.globalShift())));
  readonly intervals = computed(() => this.scale().repeatedIntervals(LADDER_OCTAVES).reverse());
  readonly tonics = computed(() => tonicIndices(this.ladder(), this.scale()));
  readonly nowPlaying = computed(() => this.ladder().labels[this.activeIndex()] ?? null);
  readonly theory = computed(() => MODE_THEORY[this.row().mode.key]);

  /** What the ison can hold on this ladder, and the rung it holds; null when the base is not on it. */
  readonly isonState = computed((): IsonState | null => {
    const ladder = this.ladder();
    const choices = isonChoices(this.row().mode, ladder);
    if (!choices) return null;
    const held = ladder.stepFor(this.isonChoice() ?? choices.base);
    return held ? { choices, held, onBase: held.phthong.equals(choices.base) } : null;
  });

  /** «Πού είμαι»: the heard pitch read against the same ladder the diagram and the ison use. */
  readonly mirrorReading = computed(() => {
    const heard = this.listening() ? this.mirror.heard() : null;
    return heard === null ? null : readLadderPitch(this.ladder(), heard);
  });

  readonly mirrorMessage = computed((): { key: string; args?: (string | number)[]; inTune?: boolean } => {
    if (this.micDenied()) return { key: 'eight_modes_mirror_denied' };
    if (!this.listening()) return { key: 'eight_modes_mirror_hint' };
    const reading = this.mirrorReading();
    if (!reading) return { key: 'eight_modes_mirror_listening' };
    const label = readingLabel(reading);
    if (readingInTune(reading)) return { key: 'eight_modes_mirror_on_pitch', args: [label], inTune: true };
    return reading.deviationMoria > 0
      ? { key: 'eight_modes_mirror_sharp', args: [label, Math.round(reading.deviationMoria)] }
      : { key: 'eight_modes_mirror_flat', args: [label, -Math.round(reading.deviationMoria)] };
  });

  /** The microphone hears the speaker's ison as a voice: said while it can mislead, and only then. */
  readonly speakerIsonHint = computed(() => this.listening() && this.droneOn() && this.onPhoneSpeaker());

  /** The απήχημα's steps: the Greek text's φθόγγοι, with the syllables of the language shown. */
  readonly apichimaSteps = computed(() => {
    this.language();
    if (!this.greekLoaded()) return [];
    const key = this.row().apichimaSyllables;
    return playableApichima(this.transloco.translate(key, {}, LANGUAGE_GREEK), this.transloco.translate(key));
  });

  /** Null when a φθόγγος of the απήχημα is not on the ladder: better silent than a wrong pitch. */
  readonly apichimaTones = computed(() => apichimaFrequencies(this.apichimaSteps(), this.ladder()));

  private pulseTimer?: ReturnType<typeof setTimeout>;
  private apichimaTimer?: ReturnType<typeof setTimeout>;
  private routeListener?: Promise<PluginListenerHandle>;

  private readonly visibilityChanged = (): void => {
    if (document.visibilityState === 'hidden') {
      this.silence();
      this.hide();
    } else if (this.active) {
      this.show();
    }
  };

  constructor() {
    addIcons({ caretDown, handLeft, library, refresh });
    document.addEventListener('visibilitychange', this.visibilityChanged);
    // The ison's pitch is derived, never stored: a new mode, shift, choice or timbre moves it in place, so it can
    // never keep sounding the previous mode's note.
    effect(() => {
      const held = this.droneOn() && this.shown() ? this.isonState()?.held : undefined;
      this.ison.hold(held ? held.frequencyHz : null, this.timbre());
    });
    // A refusal turns the switch back off, so it cannot sit on while nothing is heard.
    effect(() => {
      if (this.micDenied()) this.listening.set(false);
    });
    this.followOutputs();
    void this.load();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    void this.routeListener?.then((handle) => handle.remove());
    this.leave();
    // The effects end with the page: silence its ison now.
    this.ison.hold(null, this.timbre());
  }

  /** Leaving the page: nothing keeps sounding, the native stream closes, and the microphone is released. */
  ionViewWillLeave(): void {
    this.active = false;
    this.leave();
  }

  /** Back on the page: Settings may have found the voice, or reset it, while this page waited behind it. */
  ionViewWillEnter(): void {
    if (this.selected() !== null) void this.prefs.globalShift().then((moria) => this.globalShift.set(moria));
    this.active = true;
    this.show();
  }

  openMenu(): void {
    void this.navigation.showMenu(null, false);
  }

  openPicker(event: Event): void {
    this.pickerEvent = event;
    this.pickerOpen.set(true);
  }

  pick(index: number): void {
    this.pickerOpen.set(false);
    if (index === this.selected()) return;
    // Switching modes never carries a held tone, or the previous mode's απήχημα, over.
    this.silence();
    this.stopApichima();
    this.selected.set(index);
    this.isonChoice.set(null);
    void this.prefs.saveModeKey(EIGHT_MODES[index].mode.key);
  }

  chooseTimbre(timbre: ToneTimbreName): void {
    if (timbre === this.timbre()) return;
    this.silence();
    this.timbre.set(timbre);
    void this.prefs.saveTimbre(timbre);
  }

  setDrone(on: boolean): void {
    this.droneOn.set(on);
  }

  chooseIson(phthong: Phthong | null): void {
    this.isonChoice.set(phthong);
  }

  setListening(on: boolean): void {
    this.listening.set(on);
    if (on) this.mirror.denied.set(false);
    this.applyMicrophone();
  }

  /** «Άκου το απήχημα» (or «Αργά»): its φθόγγοι one by one on the touch tones, each syllable lit as it sounds. */
  playApichima(speed: keyof typeof APICHIMA_SPEED_MS): void {
    const tones = this.apichimaTones();
    if (!tones) return;
    clearTimeout(this.apichimaTimer);
    const step = (index: number): void => {
      if (index >= tones.length) {
        this.stopApichima();
        return;
      }
      this.apichimaIndex.set(index);
      this.tones.start(tones[index], this.timbre());
      this.apichimaTimer = setTimeout(() => step(index + 1), APICHIMA_SPEED_MS[speed]);
    };
    step(0);
  }

  /** The play button: a stop while the απήχημα sounds. */
  toggleApichima(): void {
    if (this.apichimaIndex() >= 0) this.stopApichima();
    else this.playApichima('SHORT');
  }

  stopApichima(): void {
    const sounding = this.apichimaIndex() >= 0;
    clearTimeout(this.apichimaTimer);
    this.apichimaTimer = undefined;
    this.apichimaIndex.set(-1);
    if (sounding) this.tones.stop();
  }

  tourNext(): void {
    const next = this.tourStep() + 1;
    if (next >= TOUR_STOPS.length) this.endTour();
    else this.goToStop(next);
  }

  endTour(): void {
    this.touring.set(false);
    this.tourPanelHeight.set(0);
    void this.prefs.markTourShown();
  }

  isTourStop(key: TourStopKey): boolean {
    return this.touring() && TOUR_STOPS[this.tourStep()].key === key;
  }

  moveShift(value: unknown): void {
    const moria = clampBaseShift(Math.round(Number(value)));
    if (!Number.isFinite(moria)) return;
    const key = this.row().mode.key;
    if (this.shifts()[key] === moria) return;
    // The απήχημα's pitches were the old base's: it stops rather than sound them.
    this.stopApichima();
    this.shifts.update((shifts) => ({ ...shifts, [key]: moria }));
    void this.prefs.saveBaseShift(key, moria);
  }

  resetShift(): void {
    this.moveShift(BASE_SHIFT_DEFAULT_MORIA);
  }

  /** A finger on the ladder: the φθόγγος under it sounds, and -1 lets it go. */
  touch(index: number): void {
    clearTimeout(this.pulseTimer);
    this.activeIndex.set(index);
    const frequency = this.ladder().frequencies[index];
    if (frequency === undefined) this.tones.stop();
    else this.tones.start(frequency, this.timbre());
  }

  /** A screen reader's activation: the tone for a moment; a newer one cuts the older one's release. */
  pulse(index: number): void {
    const frequency = this.ladder().frequencies[index];
    if (frequency === undefined) return;
    clearTimeout(this.pulseTimer);
    this.tones.start(frequency, this.timbre());
    this.pulseTimer = setTimeout(() => this.tones.stop(), PULSE_MS);
  }

  genusOf(row: EightMode): { accent: string; name: string } {
    return genusAccent(eightModeScale(row).genus);
  }

  private silence(): void {
    clearTimeout(this.pulseTimer);
    this.activeIndex.set(-1);
    this.tones.stop();
  }

  private leave(): void {
    clearTimeout(this.pulseTimer);
    this.stopApichima();
    this.activeIndex.set(-1);
    this.tones.close();
    this.hide();
  }

  /** Off screen: the ison falls silent and the microphone is released, both remembered for [show]. */
  private hide(): void {
    this.stopApichima();
    this.shown.set(false);
    this.applyMicrophone();
  }

  private show(): void {
    this.shown.set(true);
    this.applyMicrophone();
    void this.readOutputs();
  }

  private applyMicrophone(): void {
    if (this.listening() && this.shown()) void this.mirror.start();
    else this.mirror.stop();
  }

  /** On a phone, whether media plays from its own speaker, followed while the page lives. */
  private followOutputs(): void {
    if (!Capacitor.isNativePlatform()) return;
    this.routeListener = AudioRoute.addListener('change', (event) => this.onPhoneSpeaker.set(event.onPhoneSpeaker));
    this.routeListener.catch(() => undefined);
    void this.readOutputs();
  }

  private async readOutputs(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      this.onPhoneSpeaker.set((await AudioRoute.onPhoneSpeaker()).value);
    } catch {
      // No answer: no warning, as the native default.
    }
  }

  /** Shows tour stop [index]: outlined, and scrolled clear of the panel. */
  private goToStop(index: number): void {
    this.tourStep.set(index);
    // After the panel has measured this stop's text.
    requestAnimationFrame(() => void this.revealTourStop());
  }

  private async revealTourStop(): Promise<void> {
    const panel = this.tourPanel()?.nativeElement;
    const target = this.host.nativeElement.querySelector<HTMLElement>(
      `[data-tour="${TOUR_STOPS[this.tourStep()].key}"]`,
    );
    const content = this.content();
    if (!panel || !target || !content) return;
    this.tourPanelHeight.set(panel.offsetHeight + TOUR_PANEL_MARGIN_PX);
    const scroller = await content.getScrollElement();
    const view = scroller.getBoundingClientRect();
    const box = target.getBoundingClientRect();
    // The smallest scroll that shows the stop with the panel's height clear below it, its top first.
    const bottom = box.bottom + this.tourPanelHeight();
    let delta = 0;
    if (bottom > view.bottom) delta = bottom - view.bottom;
    if (box.top - delta < view.top) delta = box.top - view.top;
    if (delta !== 0) scroller.scrollBy({ top: delta, behavior: 'smooth' });
  }

  private async load(): Promise<void> {
    let savedKey: string | null = null;
    let tour = false;
    try {
      const [key, timbre, globalShift, shifts, offered, tourShown] = await Promise.all([
        this.prefs.savedModeKey(),
        this.prefs.savedTimbre(),
        this.prefs.globalShift(),
        Promise.all(EIGHT_MODES.map((row) => this.prefs.savedBaseShift(row.mode.key))),
        this.prefs.voiceTestOffered(),
        this.prefs.tourShown(),
      ]);
      savedKey = key;
      const show = nextFirstRun(offered, tourShown);
      // The voice test's offer waits for subtask 08 (see the class comment); its flag stays unset meanwhile.
      tour = show === 'TOUR' || (show === 'VOICE_TEST_OFFER' && !tourShown);
      this.timbre.set(timbre);
      this.globalShift.set(globalShift);
      this.shifts.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, shifts[i]])));
    } catch (error) {
      // Unreadable preferences: the page still opens, on its defaults.
      console.error('The 8 Ήχοι preferences could not be read.', error);
    }
    this.selected.set(eightModesIndexOf(this.mode()) ?? eightModesIndexOf(savedKey) ?? 0);
    void firstValueFrom(this.transloco.load(LANGUAGE_GREEK)).then(
      () => this.greekLoaded.set(true),
      () => undefined,
    );
    if (tour) {
      this.touring.set(true);
      this.goToStop(0);
    }
  }
}
