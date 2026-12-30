import type { ElementRef, OnDestroy, OnInit } from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonRippleEffect, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HYMN_ROUTE } from '../../anastasimatarion/anastasimatarion-route';
import { HymnFolderWatch } from '../../anastasimatarion/hymn-folder-watch';
import { HymnRecordings } from '../../anastasimatarion/hymn-recordings';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { type Hymn, type HymnCatalog, type HymnMode, catalogMode } from '../../logic/anastasimatarion/catalog';
import { MODE_ORDER, groupName, modeName, noteLabel, serviceName } from '../../logic/anastasimatarion/labels';
import {
  type CurrentMode,
  currentModeNow,
  openingModeKey,
  showsOtherMode,
} from '../../logic/anastasimatarion/week-mode';
import { millisUntilToneChange } from '../../logic/calendar/tone-announcement';
import { registerMaterialIcons } from '../../theme/material-icons';

/** The mode now, or none when the cycle cannot say (the native `runCatching`). */
function currentWeekMode(now?: Date): CurrentMode | null {
  try {
    return currentModeNow(now);
  } catch {
    return null;
  }
}

/** What was last counted, of which mode and in which recordings folder. */
interface CountsRead {
  readonly mode: HymnMode;
  readonly folder: string;
  readonly counts: ReadonlyMap<string, number>;
}

const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/**
 * «Αναστασιματάριο», ported from the native `AnastasimatarionActivity`, its view model and `AnastasimatarionScreen`
 * (ClickUp 1amndjntq9d): the eight modes → services → hymns, with how many recordings the user keeps for each hymn.
 *
 * It opens on the current mode: the tone of the week, the day's own tone in Bright Week, from Saturday noon the tone
 * of tonight's vespers, and the first mode in the weeks with no tone. The calendar names the selected week's mode in
 * `?mode=` (the native `EXTRA_OPEN_MODE_KEY`); the badge still names the current mode, and a line says which mode is
 * shown when the two differ. Coming back to the page or to the app counts the recordings again and moves the badge with
 * the clock; the mode on screen stays. On a page left open, the badge alone moves, at the vespers hour and at midnight
 * (ClickUp 1amndjnx99e).
 */
@Component({
  selector: 'app-anastasimatarion',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './anastasimatarion.page.html',
  styleUrl: './anastasimatarion.page.scss',
  providers: [HymnFolderWatch],
})
export class AnastasimatarionPage implements OnInit, OnDestroy {
  private readonly catalogs = inject(AnastasimatarionCatalog);
  private readonly hymnRecordings = inject(HymnRecordings);
  private readonly folderWatch = inject(HymnFolderWatch);
  private readonly nav = inject(NavController);
  private readonly injector = inject(Injector);
  private readonly resume: Promise<PluginListenerHandle | null>;
  private toneChange: ReturnType<typeof setTimeout> | undefined;
  private readonly modeRow = viewChild<ElementRef<HTMLElement>>('modeRow');

  /** The query's `?mode=`: the mode the calendar asks for. */
  readonly mode = input<string>();

  readonly modeOrder = MODE_ORDER;
  readonly modeName = modeName;
  readonly serviceName = serviceName;
  readonly groupName = groupName;
  readonly noteLabel = noteLabel;

  readonly catalog = signal<HymnCatalog | null>(null);
  readonly loadFailed = signal(false);
  /** The current mode and the badge that names it; null in a week with no tone, and then there is no badge. */
  readonly weekMode = signal<CurrentMode | null>(currentWeekMode());
  readonly selectedModeKey = signal(this.weekMode()?.modeKey ?? MODE_ORDER[0]);
  /** The recordings folder: undefined until the app has looked, null with none, when the page says to choose one. */
  readonly recordingsFolder = this.folderWatch.folder.asReadonly();
  private readonly lastCounts = signal<CountsRead | null>(null);
  /** Recordings per hymn code; none until they are known of the mode and the folder there are now. */
  readonly counts = computed(() => {
    const read = this.lastCounts();
    const known = read !== null && read.mode === this.shownMode() && read.folder === this.recordingsFolder();
    return known ? read.counts : NO_COUNTS;
  });
  /** Each read of the counts gets the next number; a slower, older one never writes over a newer one. */
  private countReads = 0;

  readonly shownMode = computed(() => {
    const catalog = this.catalog();
    return catalog && catalogMode(catalog, this.selectedModeKey());
  });
  readonly showsOtherMode = computed(() => showsOtherMode(this.selectedModeKey(), this.weekMode()));

  constructor() {
    registerMaterialIcons();
    void this.load();
    this.resume = App.addListener('resume', () => {
      // Under another page it waits: it refreshes when it is shown again.
      if (this.folderWatch.shown()) this.refresh();
    }).catch(() => null);
    // The counts follow the mode on screen, the folder, and each scan that ends while the page is shown.
    effect(() => {
      const mode = this.shownMode();
      const folder = this.recordingsFolder();
      this.hymnRecordings.version();
      untracked(() => void this.readCounts(mode, folder));
    });
    // A mode opened from the calendar may sit off the row: it scrolls into view, the row only, once per selection.
    effect(() => {
      const key = this.selectedModeKey();
      untracked(() => afterNextRender(() => this.reveal(key), { injector: this.injector }));
    });
  }

  ngOnInit(): void {
    const opening = openingModeKey(null, this.mode());
    if (opening !== null) this.selectMode(opening);
  }

  /** Ionic's `onResume` of a page: shown, or shown again after back. */
  ionViewWillEnter(): void {
    this.refresh();
  }

  ionViewDidEnter(): void {
    this.folderWatch.shown.set(true);
  }

  ionViewDidLeave(): void {
    this.folderWatch.shown.set(false);
  }

  ngOnDestroy(): void {
    clearTimeout(this.toneChange);
    void this.resume.then((handle) => handle?.remove());
  }

  selectMode(key: string): void {
    if (key === this.selectedModeKey()) return;
    this.selectedModeKey.set(key);
  }

  openHymn(mode: HymnMode, hymn: Hymn): void {
    void this.nav.navigateForward(HYMN_ROUTE, { queryParams: { mode: mode.key, code: hymn.code } });
  }

  private async load(): Promise<void> {
    try {
      this.catalog.set(await this.catalogs.load());
    } catch (error) {
      console.error('The hymn catalog could not be read.', error);
      this.loadFailed.set(true);
    }
  }

  /** The native `onResume`: the recordings may have changed, and the clock may have passed the vespers hour. */
  private refresh(): void {
    this.followClock();
    void this.folderWatch.look();
  }

  /** The badge as the clock is now, and again at the next hour that can move it. */
  private followClock(): void {
    // One reading of the clock for both: with two, an hour that passes in between would leave the old badge.
    const now = new Date();
    this.weekMode.set(currentWeekMode(now));
    clearTimeout(this.toneChange);
    this.toneChange = setTimeout(() => this.followClock(), millisUntilToneChange(now));
  }

  private async readCounts(mode: HymnMode | null, folder: string | null | undefined): Promise<void> {
    const read = ++this.countReads;
    if (!mode || !folder) return;
    const counts = await this.hymnRecordings.countsForMode(folder, mode);
    // They could not be read: what the page shows stands.
    if (read === this.countReads && counts !== undefined) this.lastCounts.set({ mode, folder, counts });
  }

  /** Scrolls the row to the chip of [key] when the chip is not wholly in view, as the native `animateScrollTo`. */
  private reveal(key: string): void {
    const row = this.modeRow()?.nativeElement;
    const chip = row?.querySelector<HTMLElement>(`[data-mode="${key}"]`);
    if (!row || !chip) return;
    // The row is the chips' offset parent (`position: relative`), so this is the chip's place on the row.
    const start = chip.offsetLeft;
    const end = start + chip.offsetWidth;
    if (start < row.scrollLeft || end > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: start, behavior: 'smooth' });
    }
  }
}
