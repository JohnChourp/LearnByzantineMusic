import type { OnDestroy, OnInit } from '@angular/core';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonRippleEffect, NavController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { AnastasimatarionCatalog } from '../../anastasimatarion/anastasimatarion-catalog';
import { HymnFolderWatch } from '../../anastasimatarion/hymn-folder-watch';
import { HymnRecordings } from '../../anastasimatarion/hymn-recordings';
import { recordingDates } from '../../anastasimatarion/recording-date';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { type HymnCatalog, type HymnRef, catalogMode, findHymn } from '../../logic/anastasimatarion/catalog';
import {
  type HymnFolderContents,
  NO_CONTENTS,
  displaySegments,
  hymnFolderPrefix,
  pathSegments,
} from '../../logic/anastasimatarion/hymn-folders';
import { groupName, modeName, noteLabel, serviceName } from '../../logic/anastasimatarion/labels';
import { hymnContextKey } from '../../logic/recordings/analysis/analysis-settings';
import type { IndexedItem } from '../../logic/recordings/recordings-index';
import { PracticeReminders } from '../../practice/practice-reminders';
import { RecordingPlayerCardComponent } from '../../recordings/player-card/recording-player-card';
import { RecordingPlayerSession } from '../../recordings/player-session';
import { registerMaterialIcons } from '../../theme/material-icons';

/** What was last read of a hymn's folders, and in which recordings folder. */
interface ContentsRead {
  readonly ref: HymnRef;
  readonly folder: string | null;
  readonly contents: HymnFolderContents;
}

/**
 * One hymn of the Anastasimatarion, ported from the native `HymnActivity`, its view model and `HymnScreen` (ClickUp
 * 1amndjntq9d): where its recordings are saved, «Νέα ηχογράφηση», and the recordings there are, each one to analyse or
 * to play on the page's own player. `?mode=` and `?code=` name the hymn, as the native extras do.
 *
 * «Νέα ηχογράφηση» opens «Ηχογραφήσεις» for this hymn's folder, which the first recording saved makes. The analysis
 * opens on the hymn's mode and keeps one set of settings for all the hymn's recordings. Coming back to the page or to
 * the app reads the folder again.
 */
@Component({
  selector: 'app-hymn',
  standalone: true,
  imports: [IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent, RecordingPlayerCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hymn.page.html',
  styleUrl: './hymn.page.scss',
  providers: [HymnFolderWatch, RecordingPlayerSession],
})
export class HymnPage implements OnInit, OnDestroy {
  private readonly catalogs = inject(AnastasimatarionCatalog);
  private readonly hymnRecordings = inject(HymnRecordings);
  private readonly folderWatch = inject(HymnFolderWatch);
  private readonly reminders = inject(PracticeReminders);
  private readonly nav = inject(NavController);
  private readonly transloco = inject(TranslocoService);
  private readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  private readonly resume: Promise<PluginListenerHandle | null>;
  readonly player = inject(RecordingPlayerSession);

  /** The query's `?mode=` and `?code=`. */
  readonly mode = input<string>();
  readonly code = input<string>();

  /** Undefined until it is read; null when it cannot be. */
  private readonly catalog = signal<HymnCatalog | null | undefined>(undefined);
  /** The hymn with where it sits in the catalog; null until the catalog is read, or when it has no such hymn. */
  readonly ref = computed<HymnRef | null>(() => {
    const catalog = this.catalog();
    const mode = catalog ? catalogMode(catalog, this.mode() ?? '') : null;
    return mode && findHymn(mode, this.code() ?? '');
  });
  readonly missing = computed(() => this.catalog() !== undefined && this.ref() === null);

  readonly heading = computed(() => this.ref()?.hymn.incipit ?? this.text('anastasimatarion_title'));
  /** Its mode, service, group and note, as «Α’ Ήχος · Εσπερινός · Κύριε ἐκέκραξα · Ψαλμός 140». */
  readonly subheading = computed(() => {
    const ref = this.ref();
    if (ref === null) return '';
    const parts = [modeName(ref.modeKey), serviceName(ref.serviceKey), groupName(ref.groupKey)].map((key) =>
      this.text(key),
    );
    if (ref.hymn.note !== null) {
      const { key, argument } = noteLabel(ref.hymn.note);
      parts.push(key === null ? (argument ?? '') : this.text(key, ...(argument === null ? [] : [argument])));
    }
    return parts.join(' · ');
  });

  private readonly lastRead = signal<ContentsRead | null>(null);
  /**
   * The hymn's recordings and the folder of the next one; null until they are known of the folder there is now, as
   * the native `loading`: an index with nothing at all of it may never have seen it, and waits for a scan.
   */
  readonly contents = computed(() => {
    const read = this.lastRead();
    return read !== null && read.ref === this.ref() && read.folder === this.folderWatch.folder() ? read.contents : null;
  });
  /** False when there is no recordings folder, or it cannot be read now. */
  readonly hasFolder = computed(() => this.folderWatch.folder() !== null);
  readonly folderPath = computed(() => {
    const ref = this.ref();
    const contents = this.contents();
    return ref && contents && displaySegments(ref.modeKey, ref.hymn, contents.savingFolder).join(' › ');
  });
  /** Each read of the recordings gets the next number; a slower, older one never writes over a newer one. */
  private reads = 0;

  private readonly is24Hour = signal<boolean | undefined>(undefined);
  readonly date = computed(() => recordingDates(this.language(), this.is24Hour()));

  constructor() {
    registerMaterialIcons();
    void this.load();
    this.resume = App.addListener('resume', () => {
      // Under another page it waits: it looks again when it is shown.
      if (this.folderWatch.shown()) void this.folderWatch.look();
    }).catch(() => null);
    // The recordings follow the hymn, the folder, and each scan that ends while the page is shown.
    effect(() => {
      if (this.folderWatch.covered()) return;
      const ref = this.ref();
      const folder = this.folderWatch.folder();
      const settled = this.folderWatch.settled();
      this.hymnRecordings.version();
      untracked(() => void this.read(ref, folder, settled));
    });
  }

  ngOnInit(): void {
    void this.player.start();
  }

  /** Ionic's `onResume` of a page: shown, or shown again after back. */
  ionViewWillEnter(): void {
    this.folderWatch.willEnter();
  }

  ionViewDidEnter(): void {
    this.folderWatch.didEnter();
  }

  ionViewWillLeave(): void {
    // Nothing plays on a page that is not shown.
    void this.player.suspend();
  }

  ionViewDidLeave(): void {
    this.folderWatch.didLeave();
  }

  ngOnDestroy(): void {
    void this.resume.then((handle) => handle?.remove());
  }

  /** «Νέα ηχογράφηση»: the recordings page, for this hymn's folder. */
  record(ref: HymnRef): void {
    void this.nav.navigateForward('/recordings', {
      queryParams: {
        folder: pathSegments(ref.modeKey, ref.hymn).join('/'),
        matchPrefix: hymnFolderPrefix(ref.hymn),
        label: this.text(
          'anastasimatarion_recording_target_template',
          this.text(modeName(ref.modeKey)),
          ref.hymn.incipit,
        ),
      },
    });
  }

  /** «Ανάλυση φθόγγων»: the hymn's mode preselects the scale, and all its recordings share the expected melody. */
  analyze(ref: HymnRef, recording: IndexedItem): void {
    // Nothing plays behind the analysis.
    void this.player.pause();
    void this.nav.navigateForward('/recordings/analysis', {
      queryParams: {
        uri: recording.uri,
        rootUri: this.folderWatch.folder(),
        name: recording.name,
        context: hymnContextKey(ref.modeKey, ref.hymn.code),
        mode: ref.modeKey,
      },
    });
  }

  /** The recording on the page's player, as the native page plays it. */
  open(recording: IndexedItem): void {
    const rootUri = this.folderWatch.folder();
    if (rootUri == null) return;
    const { uri, name, mimeType, relativePath } = recording;
    this.player.open({ rootUri, uri, name, mimeType, relativePath });
  }

  private async load(): Promise<void> {
    try {
      this.catalog.set(await this.catalogs.load());
    } catch (error) {
      console.error('The hymn catalog could not be read.', error);
      this.catalog.set(null);
    }
  }

  private async read(ref: HymnRef | null, folder: string | null | undefined, settled: boolean): Promise<void> {
    const read = ++this.reads;
    if (ref === null || folder === undefined) return;
    const [contents, is24Hour] = await Promise.all([
      folder === null ? NO_CONTENTS : this.hymnRecordings.recordingsFor(folder, ref.modeKey, ref.hymn),
      this.reminders.is24Hour(),
    ]);
    if (read !== this.reads) return;
    this.is24Hour.set(is24Hour);
    // It could not be read: what the page shows stands.
    if (contents === undefined && this.contents() !== null) return;
    if (contents || settled) this.lastRead.set({ ref, folder, contents: contents ?? NO_CONTENTS });
  }

  private text(key: string, ...args: string[]): string {
    this.language();
    return this.transloco.translate(key, { args });
  }
}
