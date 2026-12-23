import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, type OnDestroy, computed, inject, signal } from '@angular/core';
import { IonContent, IonIcon, IonModal, IonRange, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { BackgroundIson } from '../../audio/background-ison';
import { PitchMirror } from '../../audio/pitch-mirror';
import { LanguageFlow } from '../../i18n/language-flow';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { BASE_SHIFT_DEFAULT_MORIA, clampBaseShift } from '../../logic/music/base-shift';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import {
  AppFontScale,
  DEFAULT_FONT_STEP,
  FONT_STEPS,
  fontStepToScale,
  normalizeFontStep,
  spToPx,
  usesNonLinearFontScaling,
} from '../../settings/app-font-scale';
import {
  AppLanguage,
  LANGUAGE_ENGLISH,
  LANGUAGE_GREEK,
  type LanguageCode,
  nativeLanguageName,
} from '../../settings/app-language';
import { AppTheme, type AppThemeMode, DEFAULT_THEME_MODE } from '../../settings/app-theme';
import { registerMaterialIcons } from '../../theme/material-icons';
import { VoiceRangeDialogComponent } from '../../voice/voice-range-dialog.component';
import { RangeValueTextDirective } from '../eight-modes/range-value-text.directive';

import { LearningDataCardComponent } from './learning-data-card.component';
import { PrivacyCardComponent } from './privacy-card.component';
import { TheorySourceCardComponent } from './theory-source-card.component';

/** One option per theme, and nothing that follows the device (native `THEME_OPTIONS`, operator decision 2026-09-26). */
export const THEME_OPTIONS: readonly { mode: AppThemeMode; label: string }[] = [
  { mode: 'light', label: 'settings_theme_option_light' },
  { mode: 'dark', label: 'settings_theme_option_dark' },
  { mode: 'high_contrast', label: 'settings_theme_option_high_contrast' },
];

/** The native `LanguageOptions`: each language with its badge. */
export const LANGUAGE_OPTIONS: readonly { code: LanguageCode; name: string; badge: string }[] = [
  { code: LANGUAGE_GREEK, name: 'settings_language_option_greek', badge: 'ΕΛ' },
  { code: LANGUAGE_ENGLISH, name: 'settings_language_option_english', badge: 'EN' },
];

/**
 * «Ρυθμίσεις Εφαρμογής», ported from the native `SettingsActivity` and `SettingsScreen` (ClickUp 1amndjntq9f): the
 * font size, the theme, the language, the voice, «Δεδομένα μάθησης» ([LearningDataCardComponent]) and the privacy
 * policy ([PrivacyCardComponent]), in the native order; before the last, Ionic's own «Πηγή της θεωρίας»
 * ([TheorySourceCardComponent]).
 *
 * Natively a new font size or theme recreates the screen; here both apply in place, as the rest of the port does.
 * A language still asks first, in that language, and starts the app again from the home ([LanguageFlow]).
 *
 * «Φωνή»: «Βρες τη φωνή σου» is always here. This page owns the microphone it listens with, asked for only on
 * «Ξεκίνα» and released when the test closes or the page goes, and while the app is out of sight (native onStop), to be
 * taken again when it is back (onStart). A background ison stops when the test starts
 * listening, so it measures only the singer, and the test then counts as offered: «8 Ήχοι» does not offer it again.
 */
@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonModal,
    IonRange,
    IonRippleEffect,
    TranslocoPipe,
    LessonHeroComponent,
    RangeValueTextDirective,
    VoiceRangeDialogComponent,
    LearningDataCardComponent,
    TheorySourceCardComponent,
    PrivacyCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
})
export class SettingsPage implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly fonts = inject(AppFontScale);
  private readonly theme = inject(AppTheme);
  private readonly language = inject(AppLanguage);
  private readonly languageFlow = inject(LanguageFlow);
  private readonly prefs = inject(EightModesPrefs);
  private readonly mirror = inject(PitchMirror);
  private readonly background = inject(BackgroundIson);

  readonly fontSteps = FONT_STEPS;
  readonly themeOptions = THEME_OPTIONS;
  readonly languageOptions = LANGUAGE_OPTIONS;

  /** The font step in force, and the one the slider shows until «Εφαρμογή». */
  readonly appliedStep = signal(DEFAULT_FONT_STEP);
  readonly selectedStep = signal(DEFAULT_FONT_STEP);
  readonly isApplied = computed(() => this.selectedStep() === this.appliedStep());
  /** The sample at the size it will have once applied: 22 sp on 30 sp lines, as natively. */
  readonly preview = computed(() => {
    const scale = fontStepToScale(this.selectedStep());
    const nonLinear = usesNonLinearFontScaling(this.document.defaultView?.navigator.userAgent ?? '');
    return { size: spToPx(22, scale, nonLinear), line: spToPx(30, scale, nonLinear) };
  });

  readonly themeMode = signal<AppThemeMode>(DEFAULT_THEME_MODE);
  readonly languageCode = signal<LanguageCode>(LANGUAGE_GREEK);
  readonly languageName = computed(() => nativeLanguageName(this.languageCode()));

  /** «Φωνή»: the voice's global shift in force, 0 for none. */
  readonly globalShift = signal(BASE_SHIFT_DEFAULT_MORIA);
  readonly noVoice = computed(() => this.globalShift() === BASE_SHIFT_DEFAULT_MORIA);
  readonly voiceOpen = signal(false);
  readonly heardHz = this.mirror.heard;
  readonly micDenied = this.mirror.denied;
  readonly isonWillStop = computed(() => this.background.playing() !== null);
  private voiceListening = false;
  /** A language question on its way: a second tap must not stack another. */
  private askingLanguage = false;
  /** What the user changed before the saved values were read: the read must not undo it. */
  private readonly changedBeforeLoad = new Set<'selected' | 'applied' | 'theme' | 'shift'>();

  /** Out of sight the capture stops, as natively on onStop; back in sight it starts again if the test still listens. */
  private readonly visibilityChanged = (): void => {
    if (this.voiceListening) this.applyMicrophone();
  };

  constructor() {
    registerMaterialIcons();
    this.document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.load();
  }

  ngOnDestroy(): void {
    this.document.removeEventListener('visibilitychange', this.visibilityChanged);
  }

  private async load(): Promise<void> {
    const [step, mode, code, shift] = await Promise.all([
      this.fonts.savedStep(),
      this.theme.savedMode(),
      this.language.savedLanguageCode(),
      this.prefs.globalShift(),
    ]);
    if (!this.changedBeforeLoad.has('applied')) this.appliedStep.set(step);
    if (!this.changedBeforeLoad.has('selected')) this.selectedStep.set(step);
    if (!this.changedBeforeLoad.has('theme')) this.themeMode.set(mode);
    this.languageCode.set(code);
    if (!this.changedBeforeLoad.has('shift')) this.globalShift.set(shift);
  }

  /** The slider moves the preview only; the app changes on «Εφαρμογή». */
  selectStep(index: unknown): void {
    if (typeof index !== 'number') return;
    this.changedBeforeLoad.add('selected');
    this.selectedStep.set(normalizeFontStep(FONT_STEPS[Math.round(index)] ?? this.selectedStep()));
  }

  stepIndex(step: number): number {
    return FONT_STEPS.indexOf(normalizeFontStep(step));
  }

  async applyStep(): Promise<void> {
    const step = this.selectedStep();
    if (step === this.appliedStep()) return;
    this.changedBeforeLoad.add('applied');
    this.fonts.apply(step);
    this.appliedStep.set(step);
    await this.fonts.save(step);
  }

  async selectTheme(mode: AppThemeMode): Promise<void> {
    if (mode === this.themeMode()) return;
    this.changedBeforeLoad.add('theme');
    this.theme.apply(mode);
    this.themeMode.set(mode);
    await this.theme.save(mode);
  }

  /** The current language is a no-op, as natively; another asks first, in its own words. */
  async selectLanguage(code: LanguageCode): Promise<void> {
    if (code === this.languageCode() || this.askingLanguage) return;
    this.askingLanguage = true;
    try {
      await this.languageFlow.confirm(code, false);
    } finally {
      this.askingLanguage = false;
    }
  }

  findVoice(): void {
    this.voiceOpen.set(true);
  }

  /** «Μηδενισμός»: no global shift. */
  resetVoice(): void {
    this.applyGlobalShift(BASE_SHIFT_DEFAULT_MORIA);
  }

  /** The test listens, or stops; a background ison would be heard with the singer, so it stops. */
  listen(on: boolean): void {
    if (on === this.voiceListening) return;
    this.voiceListening = on;
    if (on) {
      this.background.stop();
      this.mirror.denied.set(false);
    }
    this.applyMicrophone();
  }

  private applyMicrophone(): void {
    if (this.voiceListening && this.document.visibilityState !== 'hidden') void this.mirror.start();
    else this.mirror.stop();
  }

  applyGlobalShift(moria: number): void {
    const bounded = clampBaseShift(moria);
    this.changedBeforeLoad.add('shift');
    this.globalShift.set(bounded);
    void this.prefs.saveGlobalShift(bounded);
  }

  /** However it ended, the test was seen: «8 Ήχοι» need not offer it again. */
  closeVoice(): void {
    if (!this.voiceOpen()) return;
    this.voiceOpen.set(false);
    this.listen(false);
    void this.prefs.markVoiceTestOffered();
  }

  /** Released, not paused: a capture left running would hold the microphone from every other app. */
  ionViewWillLeave(): void {
    this.closeVoice();
    this.listen(false);
  }
}
