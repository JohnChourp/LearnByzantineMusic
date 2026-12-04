import { Component, inject, signal } from '@angular/core';
import {
  IonBackButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  book,
  chevronDown,
  chevronForward,
  informationCircle,
  library,
  musicalNote,
  search,
  sparkles,
  time,
  timer,
  trendingDown,
  trendingUp,
} from 'ionicons/icons';

import { AppFontScale, DEFAULT_FONT_STEP, FONT_STEPS } from '../../settings/app-font-scale';
import { AppTheme, type AppThemeMode, THEME_MODES } from '../../settings/app-theme';
import drawables from '../../theme/drawables.json';
import nativeApp from '../../theme/native-app.json';

/** The accents of the native `TileAccent` that the home's first sections use. */
type TileAccent = 'gold' | 'blue' | 'purple' | 'brown';

interface ShowcaseTile {
  title: string;
  subtitle: string;
  icon: string;
  accent: TileAccent;
}

interface ShowcaseSection {
  title: string;
  subtitle?: string;
  /** The quantity characters' explainer card, under the header (`HomeInfo.QuantityVoices`). */
  quantityInfo?: boolean;
  tiles: ShowcaseTile[];
}

/** The first four sections of the native home (`MainActivity.buildHomeSections`), with their icons in ionicons. */
export const SHOWCASE_SECTIONS: readonly ShowcaseSection[] = [
  {
    title: 'home_section_phthongs',
    subtitle: 'home_section_phthongs_sub',
    tiles: [
      { title: 'phthongs_names', subtitle: 'home_tile_phthongs_names_sub', icon: 'musical-note', accent: 'gold' },
      { title: 'duotrioquatro', subtitle: 'home_tile_duotrioquatro_sub', icon: 'timer', accent: 'gold' },
    ],
  },
  {
    title: 'quantity_characters',
    quantityInfo: true,
    tiles: [
      { title: 'ascents', subtitle: 'home_tile_ascents_sub', icon: 'trending-up', accent: 'blue' },
      { title: 'descents', subtitle: 'home_tile_descents_sub', icon: 'trending-down', accent: 'blue' },
      { title: 'climbing_compositions', subtitle: 'home_tile_climbing_sub', icon: 'trending-up', accent: 'blue' },
    ],
  },
  {
    title: 'characters',
    subtitle: 'home_section_characters_sub',
    tiles: [
      { title: 'quality', subtitle: 'home_tile_quality_sub', icon: 'sparkles', accent: 'purple' },
      { title: 'time', subtitle: 'home_tile_time_sub', icon: 'time', accent: 'purple' },
    ],
  },
  {
    title: 'home_section_testimonies_modes',
    tiles: [
      { title: 'testimonies', subtitle: 'home_tile_testimonies_sub', icon: 'book', accent: 'brown' },
      { title: 'eight_modes_open', subtitle: 'home_tile_eight_modes_sub', icon: 'library', accent: 'brown' },
    ],
  },
];

/** The quantity characters' three voices (`VoiceRow`): the label, then what it means. */
export const QUANTITY_VOICES: readonly [string, string][] = [
  ['zero_voice', 'zero_voice_definition'],
  ['add_one_voice', 'one_voice_definition'],
  ['minus_one_voice', 'minus_one_voice_definition'],
];

/**
 * Neumes of the native `Neume` table, at its own size in dp (not the PNG's), each named for a screen reader as
 * the native `contentDescription` names it: «Νεύμα: Ίσον».
 */
export const SHOWCASE_NEUMES = (
  [
    ['ison', 'ison', 62, 18],
    ['oligon', 'oligon', 70, 18],
    ['high', 'high', 42, 36],
    ['apostrophe', 'apostrophe', 30, 18],
    ['simple_dot', 'dot_simple', 22, 18],
    ['gorgo', 'gorgo', 18, 9],
  ] as const
).map(([drawable, name, width, height]) => ({ name, width, height, file: drawables[drawable].file }));

export const THEME_LABELS: Readonly<Record<AppThemeMode, string>> = {
  light: 'settings_theme_option_light',
  dark: 'settings_theme_option_dark',
  high_contrast: 'settings_theme_option_high_contrast',
};

/**
 * The look of PR 3 of ClickUp 1amndjntq98 in one page, to set beside the native app: the home's own parts (hero,
 * search row, sections, tiles, the quantity characters' card, footer) in the chosen theme, language and size of
 * the letters, with the theme and the size to switch here. The real home comes in subtask 07.
 */
@Component({
  selector: 'app-showcase',
  templateUrl: 'showcase.page.html',
  styleUrl: 'showcase.page.scss',
  imports: [
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    TranslocoPipe,
  ],
})
export class ShowcasePage {
  private readonly theme = inject(AppTheme);
  private readonly fonts = inject(AppFontScale);

  readonly sections = SHOWCASE_SECTIONS;
  readonly voices = QUANTITY_VOICES;
  readonly neumes = SHOWCASE_NEUMES;
  readonly themeModes = THEME_MODES;
  readonly themeLabels = THEME_LABELS;
  readonly fontSteps = FONT_STEPS;
  /** The native app this page is set beside, from its Gradle script (`scripts/native-theme.mjs`). */
  readonly nativeVersion = nativeApp.versionName;

  readonly quantityInfoOpen = signal(true);
  readonly themeMode = signal<AppThemeMode>('light');
  readonly fontStep = signal(DEFAULT_FONT_STEP);
  private themeChosen = false;
  private fontStepChosen = false;

  constructor() {
    addIcons({
      book,
      chevronDown,
      chevronForward,
      informationCircle,
      library,
      musicalNote,
      search,
      sparkles,
      time,
      timer,
      trendingDown,
      trendingUp,
    });
    // What is saved, unless the user has already chosen here before the read finished.
    void this.theme.savedMode().then((mode) => {
      if (!this.themeChosen) this.themeMode.set(mode);
    });
    void this.fonts.savedStep().then((step) => {
      if (!this.fontStepChosen) this.fontStep.set(step);
    });
  }

  toggleQuantityInfo(): void {
    this.quantityInfoOpen.update((open) => !open);
  }

  async chooseTheme(value: unknown): Promise<void> {
    const mode = THEME_MODES.find((m) => m === value);
    if (!mode) return;
    this.themeChosen = true;
    this.themeMode.set(mode);
    this.theme.apply(mode);
    await this.theme.save(mode);
  }

  async chooseFontStep(value: unknown): Promise<void> {
    const step = FONT_STEPS.find((s) => String(s) === String(value));
    if (step === undefined) return;
    this.fontStepChosen = true;
    this.fontStep.set(step);
    this.fonts.apply(step);
    await this.fonts.save(step);
  }
}
