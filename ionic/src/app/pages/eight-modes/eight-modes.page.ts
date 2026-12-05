import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type OnDestroy, computed, inject, input, signal } from '@angular/core';
import { IonContent, IonIcon, IonPopover, IonRange } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { caretDown, handLeft, library, refresh } from 'ionicons/icons';

import type { ToneTimbreName } from '../../audio/tone-voice';
import { TouchTones } from '../../audio/touch-tones';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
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
import { LADDER_OCTAVES, modeLadder } from '../../logic/modes/scales';
import {
  BASE_SHIFT_DEFAULT_MORIA,
  BASE_SHIFT_MAX_MORIA,
  BASE_SHIFT_MIN_MORIA,
  clampBaseShift,
  combinedBaseShift,
} from '../../logic/music/base-shift';
import { EightModesPrefs } from '../../modes/eight-modes-prefs';
import { LinkedTheoryTextComponent } from '../../modes/linked-theory-text.component';
import { TheoryNavigation } from '../../modes/theory-navigation';

import { RangeValueTextDirective } from './range-value-text.directive';
import { ScaleLadderComponent } from './scale-ladder.component';

/** How long a screen reader's activation of a pill sounds its tone. */
const PULSE_MS = 650;

/**
 * «Κλίμακες των 8 Ήχων», first part, ported from the native `EightModesActivity` and `EightModesScreen` (ClickUp
 * 1amndjntq9b): the ☰ pages menu, the γένος legend, the mode picker coloured by γένος, the three-octave ladder to
 * press and hold (native touch tones, gate 02), the timbre, the mode's own «Μεταφορά βάσης», and the numbered details
 * of the mode. The ison, the απήχημα's playback, «Πού είμαι» and the first run come in PR 6.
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
    NgTemplateOutlet,
    TranslocoPipe,
    LessonHeroComponent,
    LinkedTheoryTextComponent,
    RangeValueTextDirective,
    ScaleLadderComponent,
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

  readonly row = computed(() => EIGHT_MODES[this.selected() ?? 0]);
  readonly scale = computed(() => eightModeScale(this.row()));
  readonly accent = computed(() => genusAccent(this.scale().genus));
  readonly ownShift = computed(() => this.shifts()[this.row().mode.key] ?? BASE_SHIFT_DEFAULT_MORIA);
  readonly ladder = computed(() => modeLadder(this.scale(), combinedBaseShift(this.ownShift(), this.globalShift())));
  readonly intervals = computed(() => this.scale().repeatedIntervals(LADDER_OCTAVES).reverse());
  readonly tonics = computed(() => tonicIndices(this.ladder(), this.scale()));
  readonly nowPlaying = computed(() => this.ladder().labels[this.activeIndex()] ?? null);
  readonly theory = computed(() => MODE_THEORY[this.row().mode.key]);

  private pulseTimer?: ReturnType<typeof setTimeout>;

  private readonly visibilityChanged = (): void => {
    if (document.visibilityState === 'hidden') this.silence();
  };

  constructor() {
    addIcons({ caretDown, handLeft, library, refresh });
    document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.load();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.leave();
  }

  /** Leaving the page: nothing keeps sounding, and the native stream closes. */
  ionViewWillLeave(): void {
    this.leave();
  }

  /** Back on the page: Settings may have found the voice, or reset it, while this page waited behind it. */
  ionViewWillEnter(): void {
    if (this.selected() !== null) void this.prefs.globalShift().then((moria) => this.globalShift.set(moria));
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
    // Switching modes never carries a held tone over.
    this.silence();
    this.selected.set(index);
    void this.prefs.saveModeKey(EIGHT_MODES[index].mode.key);
  }

  chooseTimbre(timbre: ToneTimbreName): void {
    if (timbre === this.timbre()) return;
    this.silence();
    this.timbre.set(timbre);
    void this.prefs.saveTimbre(timbre);
  }

  moveShift(value: unknown): void {
    const moria = clampBaseShift(Math.round(Number(value)));
    if (!Number.isFinite(moria)) return;
    const key = this.row().mode.key;
    if (this.shifts()[key] === moria) return;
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
    this.activeIndex.set(-1);
    this.tones.close();
  }

  private async load(): Promise<void> {
    let savedKey: string | null = null;
    try {
      const [key, timbre, globalShift, shifts] = await Promise.all([
        this.prefs.savedModeKey(),
        this.prefs.savedTimbre(),
        this.prefs.globalShift(),
        Promise.all(EIGHT_MODES.map((row) => this.prefs.savedBaseShift(row.mode.key))),
      ]);
      savedKey = key;
      this.timbre.set(timbre);
      this.globalShift.set(globalShift);
      this.shifts.set(Object.fromEntries(EIGHT_MODES.map((row, i) => [row.mode.key, shifts[i]])));
    } catch (error) {
      // Unreadable preferences: the page still opens, on its defaults.
      console.error('The 8 Ήχοι preferences could not be read.', error);
    }
    this.selected.set(eightModesIndexOf(this.mode()) ?? eightModesIndexOf(savedKey) ?? 0);
  }
}
