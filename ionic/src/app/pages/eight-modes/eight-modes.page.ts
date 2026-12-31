import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  type OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonModal, IonPopover, IonRange, IonRippleEffect, IonToggle } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { BackgroundIson } from '../../audio/background-ison';
import { backgroundIsonCall } from '../../audio/background-ison-call';
import { AudioRoute } from '../../audio/native/audio-route';
import type { BackgroundIsonRequest } from '../../audio/native/background-ison';
import { PageIson } from '../../audio/page-ison';
import { PitchMirror } from '../../audio/pitch-mirror';
import type { ToneTimbreName } from '../../audio/tone-voice';
import { TouchTones } from '../../audio/touch-tones';
import { ISON_AT_BASE } from '../../learning/lesson-screens';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { TheorySourceLineComponent } from '../../lessons/theory-source-line.component';
import { APICHIMA_SPEED_MS, apichimaFrequencies, playableApichima } from '../../logic/modes/apichima';
import { choiceAt, isonChoicesByPitch } from '../../logic/modes/background-ison';
import {
  type ChroaDiagram,
  chroaDiagram,
  chroaMovesText,
  phthoraDiagram,
  phthoraMovesText,
} from '../../logic/modes/chroa-diagram';
import { CHROAI, type ChroaName, applyChroa, chroaByName, chroaFits, chroaLadder } from '../../logic/modes/chroai';
import {
  EIGHT_MODES,
  type EightMode,
  GENUS_ORDER,
  MODE_THEORY,
  TIMBRE_OPTIONS,
  baseIndices,
  eightModeName,
  eightModeScale,
  eightModesIndexOf,
  genusAccent,
  rungsOf,
} from '../../logic/modes/eight-modes';
import { TOUR_STOPS, type TourStopKey, nextFirstRun } from '../../logic/modes/eight-modes-first-run';
import { isonChoices } from '../../logic/modes/ison-drone';
import { readLadderPitch, readingInTune, readingLabel } from '../../logic/modes/ladder-pitch-mirror';
import { SCALE_VIEW_OPTIONS, type ScaleView } from '../../logic/modes/mode-keyboard';
import {
  type PhthoraName,
  type PhthoraPlacement,
  applyPhthora,
  phthoraByName,
  phthoraNameArgs,
  phthoraSign,
  samePhthora,
  takenAs,
} from '../../logic/modes/phthorai';
import { LADDER_OCTAVES, modeLadder } from '../../logic/modes/scales';
import { type ModeOnScale, modeOfScaleKey, modeScale, secondScaleOf } from '../../logic/modes/second-scales';
import {
  BASE_SHIFT_DEFAULT_MORIA,
  BASE_SHIFT_MAX_MORIA,
  BASE_SHIFT_MIN_MORIA,
  clampBaseShift,
  combinedBaseShift,
} from '../../logic/music/base-shift';
import { PHTHONG_DISPLAY, type Phthong, type PhthongName } from '../../logic/music/phthong';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import { LinkedTheoryTextComponent } from '../../modes/linked-theory-text.component';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { LANGUAGE_GREEK } from '../../settings/app-language';
import { placeDropdownMenu } from '../../theme/dropdown-menu';
import { registerMaterialIcons } from '../../theme/material-icons';
import { VoiceRangeDialogComponent } from '../../voice/voice-range-dialog.component';

import { ApichimaPlayerComponent } from './apichima-player.component';
import { ChroaCardComponent, type ChroaOption, type ChroaSummary } from './chroa-card.component';
import { ChroaSheetComponent } from './chroa-sheet.component';
import { IsonCardComponent } from './ison-card.component';
import type { IsonState } from './ison-selector.component';
import { ModeKeyboardComponent } from './mode-keyboard.component';
import { PhthoraCardComponent } from './phthora-card.component';
import { PhthoraSheetComponent } from './phthora-sheet.component';
import { PhthoresComponent } from './phthores.component';
import { RangeValueTextDirective } from './range-value-text.directive';
import { ScaleChoiceComponent } from './scale-choice.component';
import { type LadderChroaMarks, ScaleLadderComponent } from './scale-ladder.component';
import { TourPanelComponent } from './tour-panel.component';

/** How long a screen reader's activation of a pill sounds its tone. */
const PULSE_MS = 650;

/** «Άκου τη διαφορά»: each φθόγγος of the χρόα, and the pause between the scale without it and with it. */
const CHROA_DEMO_STEP_MS = 520;
const CHROA_DEMO_PAUSE_MS = 700;

/**
 * The tour panel's gap from the screen's edge. Each stop is kept clear of the panel and of the same gap above it, as
 * the native panel's measured height includes its 12 dp padding on both sides.
 */
const TOUR_PANEL_MARGIN_PX = 12;

/**
 * «Κλίμακες των 8 Ήχων», first part, ported from the native `EightModesActivity` and `EightModesScreen` (ClickUp
 * 1amndjntq9b): the ☰ pages menu, the γένος legend, the mode picker coloured by γένος, the three-octave ladder to
 * press and hold (native touch tones, gate 02), the timbre, the mode's own «Μεταφορά βάσης», and the numbered details
 * of the mode; and (PR 6a) the ison with «Ίσον σε…», «Πού είμαι», the απήχημα's playback and the first-run tour.
 *
 * **The ison** is this page's own, in the worklet ([PageIson]): it is silenced when the page is left or hidden and
 * comes back on return, as the native page's drone does in onStop/onStart. **«Πού είμαι»** releases the microphone
 * the same way and takes it again on return.
 *
 * **«Συνέχισε στο παρασκήνιο»** (PR 6b, a phone only). With it on, the background service ([BackgroundIson]) plays the
 * ison from the first moment and this page only sends it requests, so leaving the page hands nothing over. The page
 * follows what the notification does (−/+, «Στάση»), and sends only what the service does not already hold, so a
 * change taken from it is never echoed back. A page opened over it shows it; one opened by «Αναπαραγωγή» ([ison])
 * sounds it again. If the platform refuses the service, this page plays the ison itself.
 *
 * **The first run** (ClickUp 1amndjntq9c, 08). As the native page, it offers «Βρες τη φωνή σου» first, then the tour,
 * each marked however it ends. The voice test shares the microphone with «Πού είμαι»: it is open while either wants
 * it and the page is shown.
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
    IonModal,
    IonPopover,
    IonRange,
    IonRippleEffect,
    IonToggle,
    NgTemplateOutlet,
    TranslocoPipe,
    LessonHeroComponent,
    LinkedTheoryTextComponent,
    PhthoraCardComponent,
    PhthoraSheetComponent,
    PhthoresComponent,
    ApichimaPlayerComponent,
    ChroaCardComponent,
    ChroaSheetComponent,
    IsonCardComponent,
    RangeValueTextDirective,
    ModeKeyboardComponent,
    ScaleChoiceComponent,
    ScaleLadderComponent,
    TheorySourceLineComponent,
    TourPanelComponent,
    VoiceRangeDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './eight-modes.page.html',
  styleUrl: './eight-modes.page.scss',
})
export class EightModesPage implements OnDestroy {
  readonly mode = input<string>();
  /**
   * The ison to sound on opening: the notification's «Αναπαραγωγή» gives the index of its φθόγγος in [isonByPitch],
   * and the launcher shortcut «Ίσο» gives [ISON_AT_BASE], the base of the mode shown.
   */
  readonly ison = input<string>();
  /**
   * Present: «Πού είμαι» listens from the start, for this opening only, as the native `EXTRA_LISTEN` that the voice
   * step of «Πεντάλεπτο της ημέρας» sends; the microphone is asked for then, as a tap would.
   */
  readonly listen = input<string>();
  /** When the notification or a shortcut opened the page: a new value is a new opening of a page already there. */
  readonly opened = input<string>();

  private readonly changes = inject(ChangeDetectorRef);
  private readonly prefs = inject(EightModesPrefs);
  private readonly tones = inject(TouchTones);
  private readonly navigation = inject(TheoryNavigation);
  private readonly pageIson = inject(PageIson);
  private readonly mirror = inject(PitchMirror);
  private readonly background = inject(BackgroundIson);
  private readonly transloco = inject(TranslocoService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly content = viewChild(IonContent);
  private readonly tourPanel = viewChild('tourPanel', { read: ElementRef<HTMLElement> });

  readonly modes = EIGHT_MODES;
  readonly genera = GENUS_ORDER;
  readonly timbres = TIMBRE_OPTIONS;
  /** «Σκάλα» or «Πληκτρολόγιο» (ClickUp 869f4tqcn): two views of the same ladder, the same tones. */
  readonly views = SCALE_VIEW_OPTIONS;
  readonly minShift = BASE_SHIFT_MIN_MORIA;
  readonly maxShift = BASE_SHIFT_MAX_MORIA;
  readonly genusAccent = genusAccent;
  readonly modeName = eightModeName;
  /** A style's rows, each with its label. */
  readonly styleFields = [
    { label: 'mode_theory_field_base', value: 'base' },
    { label: 'mode_theory_field_system', value: 'system' },
    { label: 'mode_theory_field_dominant_phthongs', value: 'dominants' },
    { label: 'mode_theory_field_range', value: 'range' },
    { label: 'mode_theory_field_cadences', value: 'cadences' },
    { label: 'mode_theory_field_final_cadences', value: 'finalCadences' },
  ] as const;

  /** Null until the saved state is read: the page shows nothing it would then have to take back. */
  readonly selected = signal<number | null>(null);
  readonly timbre = signal<ToneTimbreName>('CLEAN');
  readonly shifts = signal<Record<string, number>>({});
  readonly globalShift = signal(BASE_SHIFT_DEFAULT_MORIA);
  readonly activeIndex = signal(-1);
  /** The view of the ladder; the ladder on every opening, never saved. */
  readonly view = signal<ScaleView>('ladder');
  /** The keyboard's octave, kept while the page is open so a switch to the ladder and back keeps it; null: the middle. */
  readonly keyboardOctave = signal<number | null>(null);
  readonly pickerOpen = signal(false);
  /** The tap that opened the picker; the menu hangs under the field as Material's `DropdownMenu` places it. */
  pickerEvent?: Event;

  /** The ison is wanted; it sounds only while the page is shown ([shown]). */
  readonly droneOn = signal(false);
  /** Where «Ίσον σε…» moved the ison; null is the mode's base. A new ήχος starts on its base; never saved. */
  readonly isonChoice = signal<Phthong | null>(null);
  /** «Πού είμαι» is on; the microphone is open only while the page is shown. */
  readonly listening = signal(false);
  readonly micDenied = this.mirror.denied;
  /** What the microphone hears, for the voice test. */
  readonly heardHz = this.mirror.heard;
  /** «Βρες τη φωνή σου» is offered, the first time the page opens. */
  readonly voiceOffer = signal(false);
  /** The voice test wants the microphone. */
  private readonly voiceListening = signal(false);
  /** The tour follows the offer: it has not been shown either. */
  private tourAfterOffer = false;
  /** The offer, set aside while another page is over this one: it comes back with the page. */
  private voiceOfferAside = false;
  /** Media plays from the phone's own speaker; off until the device says so, as the native default. */
  readonly onPhoneSpeaker = signal(false);
  /** The page is on screen: not left for another page, not hidden behind another app. */
  private readonly shown = signal(true);
  /** The page is the one in front of the app's stack: a page left for another one stays hidden on the app's return. */
  private active = true;
  /** «Συνέχισε στο παρασκήνιο» can be offered: only a phone has a background. */
  readonly backgroundAvailable = this.background.available;
  /** «Συνέχισε στο παρασκήνιο»: the background service plays the ison, not this page. */
  readonly inBackground = signal(false);
  /** The platform refused the service its last request: this page plays the ison until the next change. */
  private readonly backgroundRefused = signal(false);
  /**
   * What the background ison is known to hold ([backgroundKey]): what the page last sent, or took over from it. The
   * page sends only a request that differs, so a change it has just taken from the notification is never echoed
   * back, which would undo the next −/+ tapped there.
   */
  private backgroundHolds = backgroundKey(null);
  /** The background ison the page last followed, so only a later change counts. */
  private backgroundSeen: BackgroundIsonRequest | null | undefined;
  /** The page's saved state is read: an opening from the notification can be applied. */
  private loaded = false;
  /** The απήχημα's sounding step, or -1. */
  readonly apichimaIndex = signal(-1);
  readonly touring = signal(false);
  readonly tourStep = signal(0);
  readonly tourStops = TOUR_STOPS;
  readonly tourPanelHeight = signal(0);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  /** The Greek strings are loaded: the απήχημα's φθόγγοι are read from them whatever the language shown. */
  private readonly greekLoaded = signal(false);

  /** Each mode's χρόα (ClickUp 1amndjnu38p), kept per mode (decision 02.4); a mode not here has none. */
  readonly chroas = signal<Record<string, ChroaName | null>>({});
  /** The theory sheet of the «Χρόα» card is open. */
  readonly chroaSheetOpen = signal(false);

  /**
   * Each mode's φθορά and where it sits (ClickUp 1amndjnwyan), kept per mode as the χρόα is. A mode has one or the other,
   * as the book does not say what the two do together: choosing one takes the other off (owner's decision, 2026-12-28).
   */
  readonly phthoras = signal<Record<string, PhthoraPlacement | null>>({});
  /** The theory sheet of the «Φθορά» card is open. */
  readonly phthoraSheetOpen = signal(false);

  /** The modes shown on their second scale (ClickUp 1amndjnwyb3, 8, 55, 56), kept per mode as the χρόα is. */
  private readonly secondScales = signal<Record<string, boolean>>({});

  readonly row = computed(() => EIGHT_MODES[this.selected() ?? 0]);
  /** The mode's second scale, or null for a mode of one: only then is «Κλίμακα» offered. */
  readonly secondScale = computed(() => secondScaleOf(this.row().mode));
  /** The page is on the mode's second scale. */
  readonly onSecondScale = computed(
    () => this.secondScale() !== null && (this.secondScales()[this.row().mode.key] ?? false),
  );
  /** The γένος under the mode's name in the picker, of the scale chosen. */
  readonly pickerGenus = computed(
    () => (this.onSecondScale() ? this.secondScale()?.selectorGenus : undefined) ?? this.row().selectorGenus,
  );
  /** The scale chosen for the mode, its own or its second, without its χρόα or its φθορά. */
  readonly plainScale = computed(() => modeScale(this.row().mode, this.onSecondScale()));
  readonly phthora = computed(() => this.phthoras()[this.row().mode.key] ?? null);
  /** The χρόα shown, if it fits the mode's scale; a stored one that does not reads as none, and so under a φθορά. */
  readonly chroa = computed(() => {
    const chroa = chroaByName(this.chroas()[this.row().mode.key]);
    return chroa && !this.phthora() && chroaFits(this.plainScale(), chroa) ? chroa : null;
  });
  private readonly chroaScale = computed(() => {
    const phthora = this.phthora();
    return phthora ? applyPhthora(this.plainScale(), phthora) : applyChroa(this.plainScale(), this.chroa())!;
  });
  /** The scale every view, tone, ison and mirror of the page uses: the one chosen, with its χρόα or its φθορά. */
  readonly scale = computed(() => this.chroaScale().scale);
  readonly accent = computed(() => genusAccent(this.scale().genus));
  /** The γένος of the scale chosen for the mode: a φθορά can bring another one to the ladder. */
  readonly modeAccent = computed(() => genusAccent(this.plainScale().genus));
  readonly ownShift = computed(() => this.shifts()[this.row().mode.key] ?? BASE_SHIFT_DEFAULT_MORIA);
  private readonly combinedShift = computed(() => combinedBaseShift(this.ownShift(), this.globalShift()));
  readonly ladder = computed(() => chroaLadder(this.chroaScale(), this.combinedShift()));
  /** The ladder of the scale chosen, without its χρόα or its φθορά. */
  private readonly plainLadder = computed(() => modeLadder(this.plainScale(), this.combinedShift()));
  readonly intervals = computed(() => this.scale().repeatedIntervals(LADDER_OCTAVES).reverse());
  /** The rungs marked as the base: the φθόγγος of the ison. */
  readonly tonics = computed(() => baseIndices(this.row().mode, this.ladder(), this.onSecondScale()));
  /** The rungs the keyboard's octaves run between: the φθόγγος the scale is built from. */
  readonly octaveEnds = computed(() => rungsOf(this.ladder(), this.scale().base));
  /** The rungs' names; under a φθορά with what each is taken as, «Γα ως Νη», unless it changes no name. */
  readonly labels = computed((): readonly string[] => {
    this.language();
    const { labels, steps } = this.ladder();
    const phthora = this.phthora();
    if (!phthora || takenAs(phthora, phthora.on) === phthora.on) return labels;
    return steps.map(({ phthong }) => {
      const as = PHTHONG_DISPLAY[takenAs(phthora, phthong.name)].displayName;
      return this.transloco.translate<string>('phthora_taken_as', { args: [phthong.label, as] });
    });
  });
  readonly nowPlaying = computed(() => this.labels()[this.activeIndex()] ?? null);
  readonly theory = computed(() => MODE_THEORY[this.row().mode.key]);

  /** The «Χρόα» card's chips: a χρόα that does not fit the scale is offered disabled. */
  readonly chroaOptions = computed((): ChroaOption[] =>
    CHROAI.map((chroa) => ({ chroa, fits: chroaFits(this.plainScale(), chroa) })),
  );

  /** «Κλιτόν στον Δι: Βου +4, Γα +8 μόρια», or no χρόα. */
  readonly chroaSummary = computed((): ChroaSummary => {
    this.language();
    const chroa = this.chroa();
    if (chroa) {
      const name = this.transloco.translate<string>(chroa.label);
      const centre = PHTHONG_DISPLAY[chroa.centre].displayName;
      return { key: 'chroa_summary', args: [name, centre, chroaMovesText(this.plainScale(), chroa) ?? ''] };
    }
    return { key: this.phthora() ? 'chroa_summary_none_phthora' : 'chroa_summary_none', args: [] };
  });

  /** «Διατονική φθορά (Νη) στον Γα: Κε −2, Ζω −4 μόρια», or no φθορά. */
  readonly phthoraSummary = computed((): ChroaSummary => {
    this.language();
    const placement = this.phthora();
    const phthora = phthoraByName(placement?.phthora);
    if (!placement || !phthora) {
      return { key: this.chroa() ? 'phthora_summary_none_chroa' : 'phthora_summary_none', args: [] };
    }
    const name = this.transloco.translate<string>(`phthora_name_${phthora.group}`, { args: phthoraNameArgs(phthora) });
    const on = PHTHONG_DISPLAY[placement.on].displayName;
    const moves = phthoraMovesText(this.plainScale(), placement);
    return moves
      ? { key: 'phthora_summary', args: [name, on, moves] }
      : { key: 'phthora_summary_same', args: [name, on] };
  });

  /** What the ladder marks of the χρόα or the φθορά: the rungs and intervals that differ from the mode's own ladder. */
  readonly chroaMarks = computed((): LadderChroaMarks | null => {
    const chroa = this.chroa();
    const phthora = this.phthora();
    const centre = phthora?.on ?? chroa?.centre;
    if (!centre) return null;
    const plain = this.plainLadder();
    const plainIntervals = this.plainScale().repeatedIntervals(LADDER_OCTAVES).reverse();
    const intervals = this.intervals();
    const steps = this.ladder().steps;
    return {
      changed: new Set(intervals.flatMap((moria, i) => (moria === plainIntervals[i] ? [] : [i]))),
      centres: new Set(steps.flatMap((step, i) => (step.phthong.name === centre ? [i] : []))),
      sign: phthora ? phthoraSign(phthora.phthora) : chroa!.sign,
      name: chroa?.name ?? null,
      moved: steps.map((step, i) => step.moriaFromNi - plain.steps[i].moriaFromNi),
    };
  });

  /** What the ison can hold on this ladder, and the rung it holds; null when the base is not on it. */
  readonly isonState = computed((): IsonState | null => {
    const ladder = this.ladder();
    const choices = isonChoices(this.row().mode, this.plainLadder(), this.onSecondScale());
    if (!choices) return null;
    const held = ladder.stepFor(this.isonChoice() ?? choices.base);
    return held ? { choices, held, onBase: held.phthong.equals(choices.base) } : null;
  });

  /** «Ίσον σε…»'s choices by pitch, which the notification's −/+ walk. */
  readonly isonByPitch = computed(() => {
    const state = this.isonState();
    return state ? isonChoicesByPitch(state.choices, this.ladder()) : [];
  });

  /** The service owns the ison: the option is on, on a phone. */
  readonly backgroundOwns = computed(() => this.backgroundAvailable && this.inBackground());

  /** What the background ison is asked to hold; null when the ison is off. */
  readonly backgroundRequest = computed((): BackgroundIsonRequest | null => {
    if (!this.droneOn() || !this.isonState()) return null;
    this.language();
    const ison = {
      mode: this.row().mode,
      baseShiftMoria: combinedBaseShift(this.ownShift(), this.globalShift()),
      choice: this.isonChoice(),
      chroa: this.chroa()?.name ?? null,
      phthora: this.phthora(),
      second: this.onSecondScale(),
    };
    return backgroundIsonCall(ison, this.timbre(), (key) => this.transloco.translate<string>(key));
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
    // As the ladder names it: «Γα ως Νη» under a φθορά.
    const rung = this.ladder().labels.indexOf(readingLabel(reading));
    const label = this.labels()[rung];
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

  /**
   * On the mode's own ladder, whatever its χρόα, its φθορά and its scale: the απήχημα intones the ήχος. Null when a φθόγγος of it
   * is not on the ladder: better silent than a wrong pitch.
   */
  readonly apichimaTones = computed(() =>
    apichimaFrequencies(this.apichimaSteps(), modeLadder(this.row().mode, this.combinedShift())),
  );

  private pulseTimer?: ReturnType<typeof setTimeout>;
  private chroaDemoTimer?: ReturnType<typeof setTimeout>;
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
    registerMaterialIcons();
    document.addEventListener('visibilitychange', this.visibilityChanged);
    // The ison's pitch is derived, never stored: a new mode, shift, choice or timbre moves it in place, so it can
    // never keep sounding the previous mode's note.
    // With «Συνέχισε στο παρασκήνιο» the service plays it instead, unless the platform refused it.
    effect(() => {
      const own = !this.backgroundOwns() || this.backgroundRefused();
      const held = own && this.droneOn() && this.shown() ? this.isonState()?.held : undefined;
      this.pageIson.hold(held ? held.frequencyHz : null, this.timbre());
    });
    // Every change goes to the background ison from the first moment, so leaving the page hands nothing over.
    effect(() => {
      if (!this.backgroundOwns()) return;
      const request = this.backgroundRequest();
      untracked(() => this.sendToBackground(request));
    });
    // The notification can move or stop it while the page waits: the page follows it rather than overwrite it.
    effect(() => {
      const playing = this.background.playing();
      untracked(() => this.followBackground(playing));
    });
    this.background.refusals.pipe(takeUntilDestroyed()).subscribe(() => this.backgroundRefused.set(true));
    // A page already open, opened again from the notification.
    effect(() => {
      const at = this.opened();
      const index = this.ison();
      untracked(() => {
        if (!this.loaded || at === undefined) return;
        // Natively a new screen opens over the offer; here this page sounds the ison itself, so the offer closes
        // unanswered and comes again on the next visit.
        this.voiceOfferAside = false;
        this.closeVoiceOffer();
        this.applyOpening(this.mode(), index);
      });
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
    this.pageIson.hold(null, this.timbre());
  }

  /** Leaving the page: nothing keeps sounding, the native stream closes, and the microphone is released. */
  ionViewWillLeave(): void {
    this.active = false;
    this.setVoiceOfferAside();
    this.leave();
    // Ionic has already detached the page that leaves: nothing else would tell the offer to close, and it would stay
    // on top of the page that comes.
    this.changes.detectChanges();
  }

  /** Back on the page: Settings may have found the voice, or reset it, while this page waited behind it. */
  ionViewWillEnter(): void {
    if (this.selected() !== null) void this.prefs.globalShift().then((moria) => this.globalShift.set(moria));
    this.active = true;
    this.show();
    if (this.voiceOfferAside) {
      this.voiceOfferAside = false;
      this.voiceOffer.set(true);
    }
  }

  openMenu(): void {
    void this.navigation.showMenu(null, false);
  }

  openPicker(event: Event): void {
    this.pickerEvent = event;
    this.pickerOpen.set(true);
  }

  /** The picker's menu, under its [field] (`placeDropdownMenu`). */
  placeMenu(event: Event, field: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, field);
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

  /** «Συνέχισε στο παρασκήνιο»: hands a sounding ison to its new owner, the service or this page. */
  setInBackground(on: boolean): void {
    if (on === this.inBackground()) return;
    this.backgroundHolds = backgroundKey(null);
    this.backgroundRefused.set(false);
    this.inBackground.set(on);
    void this.prefs.saveIsonInBackground(on);
    if (on) void this.background.askNotificationsOnce();
    else this.background.forget();
  }

  setListening(on: boolean): void {
    this.listening.set(on);
    if (on) this.mirror.denied.set(false);
    this.applyMicrophone();
  }

  /** The voice test asks for the microphone from «Ξεκίνα» on, as a tap on «Πού είμαι» does; only a change counts. */
  setVoiceListening(on: boolean): void {
    if (on === this.voiceListening()) return;
    this.voiceListening.set(on);
    if (on) this.mirror.denied.set(false);
    this.applyMicrophone();
  }

  /** «Εφαρμογή» on the voice test's suggestion: the global shift, for every ladder in the app. */
  applyGlobalShift(moria: number): void {
    const bounded = clampBaseShift(moria);
    this.globalShift.set(bounded);
    void this.prefs.saveGlobalShift(bounded);
  }

  /**
   * Another page opens over this one while the offer shows: the native dialog stays with its screen, so the offer is
   * not answered, only closed until the page is back (from «Ξεκίνα» again). Left open, the modal would stay presented
   * inside the hidden page, and the next back would close it there instead of going back.
   */
  private setVoiceOfferAside(): void {
    if (this.closeVoiceOffer()) this.voiceOfferAside = true;
  }

  /** The offer answered, however: never shown by itself again, the microphone released, and the tour next. */
  endVoiceOffer(): void {
    if (!this.closeVoiceOffer()) return;
    void this.prefs.markVoiceTestOffered();
    if (this.tourAfterOffer) {
      this.touring.set(true);
      this.goToStop(0);
    }
  }

  /** Closes the offer, unanswered so far, and releases its microphone; false when it was not showing. */
  private closeVoiceOffer(): boolean {
    if (!this.voiceOffer()) return false;
    this.voiceOffer.set(false);
    this.setVoiceListening(false);
    return true;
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
      this.tones.start(tones[index], this.timbre(), this.pageIson.sounds);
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

  /** «Επαναφορά»: the mode's own shift back to 0, no χρόα (decision 02.4) and no φθορά, and its own scale. */
  resetShift(): void {
    this.moveShift(BASE_SHIFT_DEFAULT_MORIA);
    // The φθορά first: it hides a χρόα that was stored with it, which would come back.
    this.setPhthora(null);
    this.chooseChroa(null);
    this.chooseScale(false);
  }

  /** «Κλίμακα»: the mode's own scale or its [second]; the ladder, tones, ison and mirror follow. Kept for this mode. */
  chooseScale(second: boolean): void {
    if (!this.secondScale()) return;
    const key = this.row().mode.key;
    // Kept even when it is the one shown: an opening may have put the page on it without saving it.
    void this.prefs.saveSecondScale(key, second);
    if (this.onSecondScale() === second) return;
    // The held tone was the old ladder's, and the ison may have another base there.
    this.silence();
    this.stopApichima();
    this.isonChoice.set(null);
    this.secondScales.update((scales) => ({ ...scales, [key]: second }));
  }

  /**
   * The scale [on] says, if it does, for this opening only: the ison that sounds, or sounds again, is on it. The φθόγγος
   * chosen on the other scale may not be offered on this one: a caller that knows the one held sets it after.
   */
  private showScale({ mode, second }: ModeOnScale): void {
    if (second === undefined || (this.secondScales()[mode.key] ?? false) === second) return;
    this.silence();
    this.stopApichima();
    this.isonChoice.set(null);
    this.secondScales.update((scales) => ({ ...scales, [mode.key]: second }));
  }

  /** A χρόα, or none, for the mode shown: its ladder, tones, ison and mirror follow; kept for this mode only. */
  chooseChroa(name: ChroaName | null): void {
    const key = this.row().mode.key;
    if ((this.chroa()?.name ?? null) === name) return;
    // The held tone was the old ladder's, and the απήχημα sounds on the same voice.
    this.silence();
    this.stopApichima();
    if (name) this.setPhthora(null);
    this.chroas.update((chroas) => ({ ...chroas, [key]: name }));
    void this.prefs.saveChroa(key, name);
  }

  /** A φθορά, or none, for the mode shown: on its own φθόγγος until another is chosen ([placePhthora]). */
  choosePhthora(name: PhthoraName | null): void {
    if ((this.phthora()?.phthora ?? null) === name) return;
    const phthora = phthoraByName(name);
    this.setPhthora(phthora && { phthora: phthora.name, on: phthora.becomes });
  }

  /** The φθόγγος the φθορά sits on. */
  placePhthora(on: PhthongName): void {
    const phthora = this.phthora();
    if (phthora) this.setPhthora({ ...phthora, on });
  }

  /** The ladder, tones, ison and mirror follow, as with a χρόα, which it takes off; kept for this mode only. */
  private setPhthora(placement: PhthoraPlacement | null): void {
    const key = this.row().mode.key;
    if (samePhthora(this.phthora(), placement)) return;
    this.silence();
    this.stopApichima();
    if (placement && this.chroas()[key]) {
      this.chroas.update((chroas) => ({ ...chroas, [key]: null }));
      void this.prefs.saveChroa(key, null);
    }
    this.phthoras.update((phthoras) => ({ ...phthoras, [key]: placement }));
    void this.prefs.savePhthora(key, placement);
  }

  /** «Άκου τη διαφορά» of a χρόα: its φθόγγοι from the top down. */
  playChroaDemo(name: ChroaName): void {
    const chroa = chroaByName(name);
    this.playDemo(chroa && chroaDiagram(this.plainScale(), chroa, this.combinedShift()));
  }

  /** «Άκου τη διαφορά» of the φθορά shown: an octave from its φθόγγος. */
  playPhthoraDemo(): void {
    const phthora = this.phthora();
    this.playDemo(phthora && phthoraDiagram(this.plainScale(), phthora, this.combinedShift()));
  }

  /** The φθόγγοι of [diagram] without the change, a pause, then with it. */
  private playDemo(diagram: ChroaDiagram | null): void {
    if (!diagram) return;
    this.silence();
    this.stopApichima();
    const tones = [...diagram.demoBefore, null, ...diagram.demoAfter];
    const step = (index: number): void => {
      if (index >= tones.length) {
        this.stopChroaDemo();
        return;
      }
      const frequency = tones[index];
      if (frequency === null) this.tones.stop();
      else this.tones.start(frequency, this.timbre());
      this.chroaDemoTimer = setTimeout(
        () => step(index + 1),
        frequency === null ? CHROA_DEMO_PAUSE_MS : CHROA_DEMO_STEP_MS,
      );
    };
    step(0);
  }

  /** The sheet closes, by its button or a swipe: its «Άκου τη διαφορά» does not play on over the page. */
  closeChroaSheet(): void {
    this.stopChroaDemo();
    this.chroaSheetOpen.set(false);
  }

  /** So does the sheet of the «Φθορά» card. */
  closePhthoraSheet(): void {
    this.stopChroaDemo();
    this.phthoraSheetOpen.set(false);
  }

  private stopChroaDemo(): void {
    if (this.chroaDemoTimer === undefined) return;
    clearTimeout(this.chroaDemoTimer);
    this.chroaDemoTimer = undefined;
    this.tones.stop();
  }

  /** A finger on the ladder: the φθόγγος under it sounds, and -1 lets it go. */
  touch(index: number): void {
    clearTimeout(this.pulseTimer);
    this.activeIndex.set(index);
    const frequency = this.ladder().frequencies[index];
    if (frequency === undefined) this.tones.stop();
    else this.tones.start(frequency, this.timbre());
  }

  /** A change of view stops the tone held on the other one. */
  chooseView(view: ScaleView): void {
    if (view === this.view()) return;
    this.silence();
    this.view.set(view);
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
    this.stopChroaDemo();
    clearTimeout(this.pulseTimer);
    this.activeIndex.set(-1);
    this.tones.stop();
  }

  private leave(): void {
    this.closeChroaSheet();
    this.closePhthoraSheet();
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
    if ((this.listening() || this.voiceListening()) && this.shown()) void this.mirror.start();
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

  /** One request to the service, unless it already holds it. */
  private sendToBackground(request: BackgroundIsonRequest | null): void {
    const key = backgroundKey(request);
    if (key === this.backgroundHolds) return;
    this.backgroundHolds = key;
    this.backgroundRefused.set(false);
    if (!request) {
      this.background.stop();
      return;
    }
    void this.background.play(request).then((started) => {
      if (!started) this.backgroundRefused.set(true);
    });
  }

  /**
   * What the background ison sounds after a change the page did not make (−/+, «Στάση», the hour, the headphones):
   * the page shows it, on its own mode only, and does not send it back.
   */
  private followBackground(playing: BackgroundIsonRequest | null): void {
    if (playing === this.backgroundSeen || !this.loaded) return;
    this.backgroundSeen = playing;
    // A refused service reports silence as it goes: the page plays the ison itself, so that is not a «Στάση».
    if (!playing && this.backgroundRefused()) return;
    // The service sounds a later request after all: the page falls silent again, so it never doubles it.
    if (playing) this.backgroundRefused.set(false);
    this.backgroundHolds = backgroundKey(playing);
    if (!this.backgroundOwns()) return;
    if (!playing) {
      this.droneOn.set(false);
      return;
    }
    this.holdChoiceOf(playing);
  }

  /** The page shows the φθόγγος [playing] holds, on the scale it holds it, on its own mode only. */
  private holdChoiceOf(playing: BackgroundIsonRequest): void {
    const on = modeOfScaleKey(playing.modeKey);
    if (on?.mode !== this.row().mode) return;
    this.showScale(on);
    const base = this.isonState()?.choices.base;
    const choice = base ? choiceAt(this.isonByPitch(), base, playing.index) : undefined;
    if (choice === undefined) return;
    this.isonChoice.set(choice);
    this.droneOn.set(true);
  }

  /**
   * The notification's or the shortcut's way in: the page on [modeKey], and on the scale it says if it does, and with
   * [isonIndex], that φθόγγος sounding again, or the base for [ISON_AT_BASE].
   */
  private applyOpening(modeKey: string | undefined, isonIndex: string | undefined): void {
    const on = modeOfScaleKey(modeKey);
    const index = eightModesIndexOf(on?.mode.key);
    if (index !== null && index !== this.selected()) {
      this.stopApichima();
      this.silence();
      this.selected.set(index);
      // As a mode picked here: the φθόγγος chosen on the last one may not be offered on this.
      this.isonChoice.set(null);
    }
    if (on) this.showScale(on);
    if (isonIndex === undefined) return;
    const base = this.isonState()?.choices.base;
    const choice =
      isonIndex !== ISON_AT_BASE && base ? choiceAt(this.isonByPitch(), base, Number(isonIndex)) : undefined;
    this.isonChoice.set(choice ?? null);
    this.droneOn.set(true);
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
    this.tourPanelHeight.set(panel.offsetHeight + 2 * TOUR_PANEL_MARGIN_PX);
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
    let offer = false;
    let tour = false;
    let over: BackgroundIsonRequest | null = null;
    try {
      const [key, timbre, globalShift, shifts, chroas, phthoras, seconds, offered, tourShown, inBackground, sounding] =
        await Promise.all([
          this.prefs.savedModeKey(),
          this.prefs.savedTimbre(),
          this.prefs.globalShift(),
          Promise.all(EIGHT_MODES.map((row) => this.prefs.savedBaseShift(row.mode.key))),
          Promise.all(EIGHT_MODES.map((row) => this.prefs.savedChroa(row.mode.key))),
          Promise.all(EIGHT_MODES.map((row) => this.prefs.savedPhthora(row.mode.key))),
          Promise.all(EIGHT_MODES.map((row) => this.prefs.onSecondScale(row.mode.key))),
          this.prefs.voiceTestOffered(),
          this.prefs.tourShown(),
          this.prefs.isonInBackground(),
          this.background.current(),
        ]);
      savedKey = key;
      this.inBackground.set(inBackground);
      over = inBackground && this.backgroundAvailable ? sounding : null;
      // Opened to sound the ison, by a notification or a shortcut (silent during a recording), to listen, or over a
      // background ison: nothing shows by itself over it, and nothing is marked.
      const busy =
        this.ison() !== undefined || this.listen() !== undefined || this.opened() !== undefined || over !== null;
      const show = nextFirstRun(offered, tourShown, busy);
      offer = show === 'VOICE_TEST_OFFER';
      tour = show === 'TOUR';
      this.tourAfterOffer = !tourShown;
      this.timbre.set(timbre);
      this.globalShift.set(globalShift);
      this.shifts.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, shifts[i]])));
      this.chroas.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, chroas[i]])));
      this.phthoras.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, phthoras[i]])));
      this.secondScales.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, seconds[i]])));
    } catch (error) {
      // Unreadable preferences: the page still opens, on its defaults.
      console.error('The 8 Ήχοι preferences could not be read.', error);
    }
    // The mode this opening asked for; else the one the background ison plays; else the last one picked here.
    const asked = modeOfScaleKey(this.mode());
    this.selected.set(
      eightModesIndexOf(asked?.mode.key) ??
        eightModesIndexOf(modeOfScaleKey(over?.modeKey)?.mode.key) ??
        eightModesIndexOf(savedKey) ??
        0,
    );
    if (asked) this.showScale(asked);
    // Over a background ison the page shows it sounding; on another mode asked for, the ison moves there.
    this.backgroundSeen = this.background.playing();
    this.backgroundHolds = backgroundKey(over);
    if (over) {
      this.droneOn.set(true);
      this.holdChoiceOf(over);
    }
    if (this.ison() !== undefined) this.applyOpening(undefined, this.ison());
    if (this.listen() !== undefined) this.setListening(true);
    this.loaded = true;
    void firstValueFrom(this.transloco.load(LANGUAGE_GREEK)).then(
      () => this.greekLoaded.set(true),
      () => undefined,
    );
    if (offer) {
      // A page opened over this one before the preferences were read: the offer waits for it to close.
      if (this.active) this.voiceOffer.set(true);
      else this.voiceOfferAside = true;
    } else if (tour) {
      this.touring.set(true);
      this.goToStop(0);
    }
  }
}

/**
 * What tells two background requests apart: the mode, the φθόγγος held, the pitch of every choice, the timbre, and the
 * words of the notification, so a new language reaches it too. Every choice, as a χρόα or a φθορά can move the ones that
 * −/+ goes to and leave the one held.
 */
function backgroundKey(request: BackgroundIsonRequest | null): string {
  if (!request) return 'off';
  const pitches = request.choices.map((choice) => choice.frequencyHz.toFixed(3)).join(' ');
  const words = `${request.modeName}|${request.texts.playing}`;
  return `${request.modeKey}|${request.index}|${pitches}|${request.timbre}|${words}`;
}
