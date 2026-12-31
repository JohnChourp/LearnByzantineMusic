import { Injectable, type OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { Subject, firstValueFrom } from 'rxjs';

import { BackgroundIson } from '../audio/background-ison';
import { backgroundIsonCall, isonOfCall } from '../audio/background-ison-call';
import { PageIson } from '../audio/page-ison';
import type { ToneTimbreName } from '../audio/tone-voice';
import { TouchTones } from '../audio/touch-tones';
import { type Heard, LecternBackgroundSync, movedAfterTurn, sameIson } from '../logic/lectern/background-sync';
import {
  type PageAssignments,
  chooseIson,
  chooseMode,
  chooseShift,
  clearPage,
  holdingOn,
  isSetOn,
  isonOfPage,
} from '../logic/lectern/page-assignments';
import { encodePages } from '../logic/lectern/pages-codec';
import { APICHIMA_SPEED_MS, apichimaFrequencies, playableApichima } from '../logic/modes/apichima';
import { EIGHT_MODES } from '../logic/modes/eight-modes';
import { type IsonRequest, heldIson } from '../logic/modes/ison-drone';
import { modeLadder } from '../logic/modes/scales';
import { BASE_SHIFT_DEFAULT_MORIA } from '../logic/music/base-shift';
import { MODES, type Mode } from '../logic/music/mode';
import type { Phthong } from '../logic/music/phthong';
import { EightModesPrefs } from '../modes/eight-modes-prefs';
import { LANGUAGE_GREEK } from '../settings/app-language';

import { LecternPages } from './lectern-pages';

/** The reader's own ison, in a voice apart from the 8 Ήχοι page's: one page leaving never silences the other. */
@Injectable({ providedIn: 'root' })
export class LecternDrone extends PageIson {
  protected override readonly voice = 'lectern-ison';
}

/**
 * The lectern's ison bar, one per reader; ported from the sound and the map of the native `LecternReaderViewModel`
 * (ClickUp 1amndjntq9e, PR 5). It sounds the setting that holds on the page, or a move of the background ison made
 * from outside, at the 8 Ήχοι page's own pitches and timbre, on the page's shift plus the voice's global one.
 *
 * **Who plays it.** With «Συνέχισε στο παρασκήνιο» off, the reader does, and leaving it, or the app, silences it. With
 * it on, the background service plays it from the first moment and the reader only sends it requests, so it plays on
 * after the reader; [LecternBackgroundSync] keeps the two in step. A refused service leaves it to the reader. Only a
 * reader in front sounds or sends anything.
 */
@Injectable()
export class LecternIson implements OnDestroy {
  private readonly prefs = inject(EightModesPrefs);
  private readonly pages = inject(LecternPages);
  private readonly background = inject(BackgroundIson);
  private readonly drone = inject(LecternDrone);
  private readonly tones = inject(TouchTones);
  private readonly transloco = inject(TranslocoService);
  private readonly sync = new LecternBackgroundSync();

  private readonly assignments = signal<PageAssignments>([]);
  private readonly page = signal(0);
  /** The map was written by a newer app: nothing is shown for it, and nothing is saved over it. */
  readonly readOnly = signal(false);
  /** A change of the user's was not stored. */
  readonly notKept = new Subject<void>();
  readonly on = signal(false);
  /** The background ison as it was put from outside, until a page with a setting of its own. */
  readonly moved = signal<IsonRequest | null>(null);
  /** The voice's global shift, added to the page's own. */
  readonly globalShift = signal(BASE_SHIFT_DEFAULT_MORIA);
  /** The απήχημα's sounding step, or -1. */
  readonly apichimaIndex = signal(-1);
  /** The Greek strings are loaded: the απήχημα's φθόγγοι are read from them whatever the language shown. */
  private readonly greekLoaded = signal(false);

  /** The setting that holds on this page: its own, or the latest one before it. */
  readonly holding = computed(() => holdingOn(this.assignments(), this.page()));
  readonly setOnPage = computed(() => isSetOn(this.assignments(), this.page()));
  readonly pageIson = computed(() => {
    const holding = this.holding();
    return holding && isonOfPage(holding, this.globalShift());
  });
  /** What the ison sounds while it is on. */
  readonly sounding = computed(() => this.moved() ?? this.pageIson());

  readonly apichimaSteps = computed(() => {
    const key = EIGHT_MODES.find((row) => row.mode === this.sounding()?.mode)?.apichimaSyllables;
    if (!key || !this.greekLoaded()) return [];
    return playableApichima(this.transloco.translate(key, {}, LANGUAGE_GREEK), this.transloco.translate(key));
  });
  /** Null when a φθόγγος of it is not on the ladder: better silent than a wrong pitch. */
  readonly apichimaTones = computed(() => {
    const sounding = this.sounding();
    return sounding && apichimaFrequencies(this.apichimaSteps(), modeLadder(sounding.mode, sounding.baseShiftMoria));
  });

  /** The open PDF's name for its map; null until it is open. */
  private sha256: string | null = null;
  /** The stored map was read: until it is, nothing is saved over it. */
  private mapRead = false;
  /** The reader is in front and its preferences are read. */
  private started = false;
  /** The reader is the page in front of the app's stack, though the app itself may be hidden. */
  private active = false;
  /** Each start and stop moves it, so a start still reading is dropped by a later stop. */
  private visit = 0;
  private inBackground = false;
  private following = false;
  /** What the service refused, played here until the next change. */
  private playingInstead: IsonRequest | null = null;
  private timbre: ToneTimbreName = 'CLEAN';
  /** Each ήχος's shift on the 8 Ήχοι page, which it starts with when it is first set on a page. */
  private modeShifts: readonly number[] = [];
  private apichimaTimer?: ReturnType<typeof setTimeout>;

  private readonly visibilityChanged = (): void => {
    if (document.visibilityState === 'hidden') this.stop();
    else if (this.active) void this.start();
  };

  constructor() {
    document.addEventListener('visibilitychange', this.visibilityChanged);
    effect(() => {
      const playing = this.background.playing();
      untracked(() => this.followBackground(isonOfCall(playing)));
    });
    this.background.refusals.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.following) this.refused(this.wanted());
    });
    firstValueFrom(this.transloco.load(LANGUAGE_GREEK)).then(
      () => this.greekLoaded.set(true),
      () => undefined,
    );
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.leave();
  }

  /** The PDF is open on [pageIndex]: its map is read, and the bar is ready. */
  async open(sha256: string, pageIndex: number): Promise<void> {
    await this.readMap(sha256);
    this.page.set(pageIndex);
    this.sha256 = sha256;
    if (this.inBackground) this.startFollowing();
    this.apply();
  }

  private async readMap(sha256: string): Promise<void> {
    try {
      const map = await this.pages.load(sha256);
      if (this.mapRead) return;
      this.mapRead = true;
      this.readOnly.set(map === 'newer');
      this.assignments.set(typeof map === 'string' ? [] : map);
    } catch (error) {
      console.error('The ήχοι of the PDF could not be read.', error);
    }
  }

  turnedTo(pageIndex: number): void {
    if (pageIndex === this.page()) return;
    this.stopApichima();
    this.page.set(pageIndex);
    this.moved.update((moved) => movedAfterTurn(moved, this.holding()));
    this.apply();
  }

  /** The reader comes in front. */
  enter(): void {
    this.active = true;
    if (document.visibilityState !== 'hidden') void this.start();
  }

  /** The reader is left: its own sound stops, and the background service's plays on. */
  leave(): void {
    this.active = false;
    this.stop();
    this.tones.close();
  }

  setOn(on: boolean): void {
    if (on && this.sounding() === null) return;
    this.on.set(on);
    if (!on) this.moved.set(null);
    this.apply();
  }

  chooseMode(mode: Mode): void {
    const shift = this.modeShifts[MODES.indexOf(mode)] ?? BASE_SHIFT_DEFAULT_MORIA;
    this.edit((assignments, page) => chooseMode(assignments, page, mode, shift));
  }

  chooseShift(moria: number): void {
    this.edit((assignments, page) => chooseShift(assignments, page, moria));
  }

  chooseIson(choice: Phthong | null): void {
    this.edit((assignments, page) => chooseIson(assignments, page, choice));
  }

  /** The page drops its own setting and follows the pages before it again. */
  clear(): void {
    this.edit(clearPage);
  }

  /** Back to the page's own ison from one put there from outside. */
  usePageSetting(): void {
    this.moved.set(null);
    this.apply();
  }

  /** «Απήχημα» of the ήχος that sounds, at its shift; a stop while it sounds. */
  toggleApichima(): void {
    const tones = this.apichimaTones();
    if (this.apichimaIndex() >= 0 || !tones) {
      this.stopApichima();
      return;
    }
    const step = (index: number): void => {
      if (index >= tones.length) {
        this.stopApichima();
        return;
      }
      this.apichimaIndex.set(index);
      this.tones.start(tones[index], this.timbre, this.drone.sounds);
      this.apichimaTimer = setTimeout(() => step(index + 1), APICHIMA_SPEED_MS.SHORT);
    };
    step(0);
  }

  private stopApichima(): void {
    if (this.apichimaIndex() < 0) return;
    clearTimeout(this.apichimaTimer);
    this.apichimaIndex.set(-1);
    this.tones.stop();
  }

  private edit(change: (assignments: PageAssignments, page: number) => PageAssignments): void {
    if (this.sha256 === null || this.readOnly()) return;
    if (!this.mapRead) {
      // Saved now, it would erase the ήχοι that could not be read: they are read again, for the user's next try.
      this.notKept.next();
      void this.readMap(this.sha256).then(() => this.apply());
      return;
    }
    const next = change(this.assignments(), this.page());
    const changed = encodePages(next) !== encodePages(this.assignments());
    if (!changed && this.moved() === null) return;
    // A new ήχος must not go on with the old one's απήχημα.
    this.stopApichima();
    this.assignments.set(next);
    this.moved.set(null);
    if (changed) {
      this.pages.save(this.sha256, next).catch((error: unknown) => {
        console.error('The ήχος of the page was not kept.', error);
        this.notKept.next();
      });
    }
    this.apply();
  }

  /** The 8 Ήχοι page's choices, and the voice's global shift, may have changed meanwhile. */
  private async start(): Promise<void> {
    const visit = ++this.visit;
    let inBackground = this.inBackground;
    try {
      const [timbre, globalShift, background, ...shifts] = await Promise.all([
        this.prefs.savedTimbre(),
        this.prefs.globalShift(),
        this.prefs.isonInBackground(),
        ...MODES.map((mode) => this.prefs.savedBaseShift(mode.key)),
      ]);
      if (visit !== this.visit) return;
      this.timbre = timbre;
      this.globalShift.set(globalShift);
      this.modeShifts = shifts;
      inBackground = background && this.background.available;
    } catch (error) {
      console.error('The 8 Ήχοι preferences could not be read.', error);
      if (visit !== this.visit) return;
    }
    this.started = true;
    const before = this.inBackground;
    this.inBackground = inBackground;
    if (!inBackground) {
      this.following = false;
    } else if (!before || !this.following) {
      this.playLocally(null);
      if (this.sha256 !== null) this.startFollowing();
    }
    this.apply();
  }

  private stop(): void {
    this.visit++;
    this.started = false;
    this.stopApichima();
    // Played here in the service's place, it stops with the reader, and the service is asked again on return.
    this.playingInstead = null;
    this.playLocally(null);
  }

  private wanted(): IsonRequest | null {
    return this.on() && this.sha256 !== null ? this.sounding() : null;
  }

  /** Brings the sound in line with the state: the service or this reader, never both. */
  private apply(): void {
    const wanted = this.wanted();
    if (!this.inBackground) {
      this.playLocally(this.started ? wanted : null);
      return;
    }
    if (this.playingInstead !== null) {
      if (sameIson(this.playingInstead, wanted)) return;
      this.playingInstead = null;
      this.playLocally(null);
    }
    if (!this.started || !this.sync.send(wanted)) return;
    const call = wanted && backgroundIsonCall(wanted, this.timbre, (key) => this.transloco.translate<string>(key));
    if (!call) {
      this.background.stop();
      return;
    }
    void this.background.play(call).then((started) => {
      if (!started) this.refused(wanted);
    });
  }

  private startFollowing(): void {
    this.following = true;
    this.heard(this.sync.start(isonOfCall(this.background.playing())));
  }

  private followBackground(now: IsonRequest | null): void {
    if (!this.following) return;
    // The service sounds a later request after all: the reader falls silent, so it never doubles it.
    if (now !== null && this.playingInstead !== null) {
      this.playingInstead = null;
      this.playLocally(null);
    }
    this.heard(this.sync.onPublished(now));
  }

  private heard(heard: Heard): void {
    if (heard === 'nothing') return;
    this.on.set(heard !== 'stopped');
    this.moved.set(heard === 'stopped' || sameIson(heard, this.pageIson()) ? null : heard);
  }

  /** The service would not play [request]: the reader plays it, while it is in front and still wants it. */
  private refused(request: IsonRequest | null): void {
    this.sync.onRefused();
    if (request === null || !this.started || !sameIson(request, this.wanted())) return;
    this.playingInstead = request;
    this.playLocally(request);
  }

  private playLocally(ison: IsonRequest | null): void {
    this.drone.hold(ison && (heldIson(ison)?.frequencyHz ?? null), this.timbre);
  }
}
