import { Component, type OnDestroy, computed, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import type { PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, NavController } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  body,
  book,
  calendar,
  chevronDown,
  chevronForward,
  create,
  ear,
  informationCircle,
  library,
  mic,
  musicalNote,
  play,
  pulse,
  reader,
  school,
  search,
  settings,
  sparkles,
  statsChart,
  time,
  timer,
  trendingDown,
  trendingUp,
} from 'ionicons/icons';

import { ComingSoon } from '../../coming-soon';
import { LearningProgress } from '../../learning/learning-progress';
import { EIGHT_MODES_ROUTE } from '../../learning/lesson-screens';
import { type ToneAnnouncement, toneAnnouncementNow } from '../../logic/calendar/tone-announcement';
import { isLearningPathStep } from '../../logic/learning/learning-path';
import type { PracticeSummary } from '../../logic/practice/practice-summary';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { PracticeLogStore } from '../../practice/practice-log-store';
import nativeApp from '../../theme/native-app.json';
import { QUANTITY_VOICES } from '../showcase/showcase.page';

import { learningPathCard, practiceStatus, weeklyToneCard } from './home-cards';
import { HOME_SECTIONS, type HomeTile } from './home-sections';

/**
 * The home, ported from the native `MainActivity` and `HomeScreen` (ClickUp 1amndjntq9b): the tone of the week, the
 * day's five minutes, the «Από το μηδέν» card, the search over the theory, the six sections in teaching order and the
 * footer. Opening a lesson counts it as done before it opens. What it shows is read again each time it is shown and
 * when the app comes back to the front, as `onResume`: a lesson just finished, a session just done, and the tone,
 * which moves at the vespers hour and at midnight.
 */
@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrl: 'home.page.scss',
  imports: [IonContent, IonIcon, TranslocoPipe],
})
export class HomePage implements OnDestroy {
  private readonly progress = inject(LearningProgress);
  private readonly practiceLog = inject(PracticeLogStore);
  private readonly navigation = inject(TheoryNavigation);
  private readonly nav = inject(NavController);
  private readonly comingSoon = inject(ComingSoon);

  readonly sections = HOME_SECTIONS;
  readonly voices = QUANTITY_VOICES;
  readonly version = nativeApp.versionName;

  readonly completed = signal<ReadonlySet<string>>(new Set());
  /** Null hides the card: the home never fails over a date it cannot resolve. */
  readonly tone = signal<ToneAnnouncement | null>(null);
  /** Null hides the card: the home never fails over the practice history. */
  readonly practice = signal<PracticeSummary | null>(null);
  readonly quantityInfoOpen = signal(true);

  readonly learningPath = computed(() => learningPathCard(this.sections, this.completed()));
  readonly weeklyTone = computed(() => {
    const tone = this.tone();
    return tone === null ? null : weeklyToneCard(tone);
  });
  readonly practiceLine = computed(() => {
    const practice = this.practice();
    return practice === null ? null : practiceStatus(practice);
  });

  private resume: Promise<PluginListenerHandle> | null = null;
  /** How many steps were marked done: a read of the steps started before one is out of date. */
  private marks = 0;

  constructor() {
    addIcons({
      body,
      book,
      calendar,
      chevronDown,
      chevronForward,
      create,
      ear,
      informationCircle,
      library,
      mic,
      musicalNote,
      play,
      pulse,
      reader,
      school,
      search,
      settings,
      sparkles,
      statsChart,
      time,
      timer,
      trendingDown,
      trendingUp,
    });
    this.resume = App.addListener('resume', () => void this.refresh()).catch(() => null as never);
  }

  /** Ionic's `onResume` of a page: shown again after back. */
  ionViewWillEnter(): void {
    void this.refresh();
  }

  ngOnDestroy(): void {
    void this.resume?.then((handle) => handle?.remove());
  }

  async refresh(): Promise<void> {
    const marksBefore = this.marks;
    try {
      this.tone.set(toneAnnouncementNow());
    } catch (error) {
      console.error('The tone of the week could not be resolved.', error);
      this.tone.set(null);
    }
    const [completed, practice] = await Promise.all([
      this.progress.completedSteps().catch(() => new Set<string>()),
      this.practiceLog.summary().catch((error: unknown) => {
        console.error('The practice history could not be read.', error);
        return null;
      }),
    ]);
    // A lesson opened while this read was queued has already set a newer set: this one is older.
    if (this.marks === marksBefore) this.completed.set(completed);
    this.practice.set(practice);
  }

  /** A tile: a path step counts as done once it opens; a screen of a later subtask says «σύντομα». */
  async open(tile: HomeTile): Promise<void> {
    if (tile.route === null) {
      await this.comingSoon.show();
      return;
    }
    if (isLearningPathStep(tile.id)) {
      this.marks += 1;
      this.completed.set(await this.progress.markCompleted(tile.id));
    }
    await this.nav.navigateForward(tile.route);
  }

  openSearch(): void {
    // From the home the «8 Ήχοι» row has to go there: inside that page it is where you already are.
    void this.navigation.showMenu(null, true);
  }

  /** «Άνοιξε στους 8 Ήχους»: the page on the tone of the week, for this opening only (it saves no mode). */
  openEightModes(modeKey: string): void {
    void this.nav.navigateForward(EIGHT_MODES_ROUTE, { queryParams: { mode: modeKey } });
  }

  /** The Anastasimatarion and the day's session: their screens come later in subtask 07 and after it. */
  later(): void {
    void this.comingSoon.show();
  }

  toggleQuantityInfo(): void {
    this.quantityInfoOpen.update((open) => !open);
  }
}
