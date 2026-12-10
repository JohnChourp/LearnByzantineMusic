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
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HymnRecordings } from '../../anastasimatarion/hymn-recordings';
import { ComingSoon } from '../../coming-soon';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { type HymnCatalog, type HymnMode, catalogMode } from '../../logic/anastasimatarion/catalog';
import { MODE_ORDER, groupName, modeName, noteLabel, serviceName } from '../../logic/anastasimatarion/labels';
import {
  type CurrentMode,
  currentModeNow,
  openingModeKey,
  showsOtherMode,
} from '../../logic/anastasimatarion/week-mode';
import { registerMaterialIcons } from '../../theme/material-icons';

/** The mode now, or none when the cycle cannot say (the native `runCatching`). */
function currentWeekMode(): CurrentMode | null {
  try {
    return currentModeNow();
  } catch {
    return null;
  }
}

/**
 * «Αναστασιματάριο», ported from the native `AnastasimatarionActivity`, its view model and `AnastasimatarionScreen`
 * (ClickUp 1amndjntq9d): the eight modes → services → hymns, with how many recordings the user keeps for each hymn.
 *
 * It opens on the current mode: the tone of the week, the day's own tone in Bright Week, from Saturday noon the tone
 * of tonight's vespers, and the first mode in the weeks with no tone. The calendar names the selected week's mode in
 * `?mode=` (the native `EXTRA_OPEN_MODE_KEY`); the badge still names the current mode, and a line says which mode is
 * shown when the two differ. Coming back to the page or to the app counts the recordings again and moves the badge with
 * the clock; the mode on screen stays.
 *
 * A hymn opens its own page in the next PR of this subtask; until then it says «Σύντομα».
 */
@Component({
  selector: 'app-anastasimatarion',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './anastasimatarion.page.html',
  styleUrl: './anastasimatarion.page.scss',
})
export class AnastasimatarionPage implements OnInit, OnDestroy {
  private readonly catalogs = inject(AnastasimatarionCatalog);
  private readonly hymnRecordings = inject(HymnRecordings);
  private readonly comingSoon = inject(ComingSoon);
  private readonly injector = inject(Injector);
  private readonly resume: Promise<PluginListenerHandle | null>;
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
  readonly counts = signal<ReadonlyMap<string, number>>(new Map());
  /** The recordings folder: undefined until the app has looked, null with none, when the page says to choose one. */
  readonly recordingsFolder = signal<string | null | undefined>(undefined);
  /** Each read of the counts gets the next number; a slower, older one never writes over a newer one. */
  private countReads = 0;
  /** The same for each look at the folder. */
  private folderReads = 0;
  /** The page is on screen, not under another one. */
  private shown = false;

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
      if (this.shown) this.refresh();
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
    this.shown = true;
    this.refresh();
  }

  ionViewDidLeave(): void {
    this.shown = false;
  }

  ngOnDestroy(): void {
    void this.resume.then((handle) => handle?.remove());
  }

  selectMode(key: string): void {
    if (key === this.selectedModeKey()) return;
    this.selectedModeKey.set(key);
    this.counts.set(new Map());
  }

  openHymn(): void {
    void this.comingSoon.show();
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
    this.weekMode.set(currentWeekMode());
    void this.refreshRecordings();
  }

  /** Looks for the folder, then scans it; the counts follow both (the effect above). */
  private async refreshRecordings(): Promise<void> {
    const read = ++this.folderReads;
    const folder = await this.hymnRecordings.folder();
    // Not known: what the page shows stands.
    if (folder === undefined || read !== this.folderReads) return;
    this.showFolder(folder);
    if (folder === null) return;
    await this.hymnRecordings.scan(folder);
    if (read === this.folderReads) this.showFolder(folder);
  }

  /** A folder that could be looked up but not read is none, as in the native `rootFolder()`. */
  private showFolder(folder: string | null): void {
    this.recordingsFolder.set(folder !== null && this.hymnRecordings.readable(folder) ? folder : null);
  }

  private async readCounts(mode: HymnMode | null, folder: string | null | undefined): Promise<void> {
    const read = ++this.countReads;
    const counts = mode && folder ? await this.hymnRecordings.countsForMode(folder, mode) : new Map<string, number>();
    if (read === this.countReads) this.counts.set(counts);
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
