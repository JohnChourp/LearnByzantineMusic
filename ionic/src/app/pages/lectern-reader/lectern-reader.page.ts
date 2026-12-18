import type { AfterViewInit, OnDestroy, OnInit } from '@angular/core';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonRippleEffect, IonSpinner, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack } from 'ionicons/icons';

import { LecternIson } from '../../lectern/lectern-ison';
import { type LecternOpenFailure, LecternPdfs, type OpenedPdf } from '../../lectern/lectern-pdf-plugin';
import { LecternShelf } from '../../lectern/lectern-shelf';
import { LecternWindow } from '../../lectern/lectern-window-plugin';
import { injectPageBack } from '../../lessons/page-back';
import { NIGHT_MATRIX } from '../../logic/lectern/night-tint';
import { type PageTurn, TAP_SLOP, turnForSwipe, turnForTap, turnedPage } from '../../logic/lectern/page-turns';
import { AppTheme, isDarkMode } from '../../settings/app-theme';
import { registerMaterialIcons } from '../../theme/material-icons';

import { GoToPageDialogComponent } from './go-to-page-dialog.component';
import { IsonBarComponent } from './ison-bar.component';
import { PageSettingDialogComponent } from './page-setting-dialog.component';

const FAILURE_TEXT: Readonly<Record<LecternOpenFailure, string>> = {
  NO_ACCESS: 'lectern_failure_no_access',
  NOT_FOUND: 'lectern_failure_not_found',
  PASSWORD_PROTECTED: 'lectern_failure_password',
  DAMAGED: 'lectern_failure_damaged',
  UNREADABLE: 'lectern_failure_unreadable',
};

/** A page as it is asked for: which one, and how wide in device pixels. */
interface Wanted {
  readonly pageIndex: number;
  readonly width: number;
}

/**
 * The lectern's reader, ported from the native `LecternReaderActivity` and `LecternReaderScreen`: one PDF, a page as
 * wide as the screen, opened where it was left, and why a PDF does not open (ClickUp 1amndjntq9e, PR 3).
 *
 * The sides of the page turn it, as do a swipe, a keyboard, a pedal and Android's volume keys; a tap in the middle hides
 * the bar and shows it again (PR 4). While the page is in front the screen stays on and turns to landscape.
 * Under the page, the ison bar ([LecternIson], PR 5) holds the ήχος set for it.
 *
 * The query's `uri` and `title` say which PDF, as the native intent does.
 */
@Component({
  selector: 'app-lectern-reader',
  standalone: true,
  imports: [
    IonContent,
    IonIcon,
    IonRippleEffect,
    IonSpinner,
    TranslocoPipe,
    GoToPageDialogComponent,
    IsonBarComponent,
    PageSettingDialogComponent,
  ],
  providers: [LecternIson],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lectern-reader.page.html',
  styleUrl: './lectern-reader.page.scss',
  host: { '[class.bare]': '!barVisible()' },
})
export class LecternReaderPage implements OnInit, AfterViewInit, OnDestroy {
  readonly uri = input<string>();
  readonly title = input<string>();

  private readonly shelf = inject(LecternShelf);
  private readonly ison = inject(LecternIson);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly theme = inject(AppTheme);
  private readonly content = viewChild.required(IonContent);
  private readonly paper = viewChild.required<string, ElementRef<HTMLElement>>('paper', { read: ElementRef });
  /** The app going to the background, and the page-turn keys, which the phone takes before the page. */
  private readonly listeners: Promise<PluginListenerHandle | null>[] = [];
  private readonly resized = new ResizeObserver(([entry]) =>
    this.width.set(Math.round(entry.contentRect.width * devicePixelRatio)),
  );

  readonly back = injectPageBack('/lectern');
  readonly nightMatrix = NIGHT_MATRIX.flat().join(' ');

  readonly pdf = signal<OpenedPdf | null>(null);
  readonly failure = signal<LecternOpenFailure | null>(null);
  readonly failureText = computed(() => FAILURE_TEXT[this.failure() ?? 'UNREADABLE']);
  /** Only a PDF that is gone, or that the app may not read any more, is taken off the list from here. */
  readonly removable = computed(() => this.failure() === 'NO_ACCESS' || this.failure() === 'NOT_FOUND');
  readonly pageIndex = signal(0);
  /** The page on the screen: it stays until the next one is drawn, so a turn never flashes empty. */
  readonly shown = signal<(Wanted & { src: string }) | null>(null);
  /** The page could not be drawn. */
  readonly failedPage = signal<number | null>(null);
  /** It starts as the app's theme, a dark page on a dark one, and is then the user's. */
  readonly night = signal(isDarkMode(this.theme.mode()));
  readonly barVisible = signal(true);
  /** «Μετάβαση σε σελίδα» is open. */
  readonly pickingPage = signal(false);
  /** The page's ήχος is being set. */
  readonly settingMode = signal(false);

  /** This page is the one in front. */
  private readonly inFront = signal(false);
  private readonly keysTurn = computed(
    () => this.inFront() && this.pdf() !== null && !this.pickingPage() && !this.settingMode(),
  );
  /** Where the finger went down, while it may still become a swipe. */
  private press: { id: number; x: number; y: number } | null = null;
  /** The click that follows a drag of the mouse is no tap. */
  private dragged = false;

  /** The page's width in device pixels; 0 until the screen is laid out. */
  private readonly width = signal(0);
  private readonly wanted = computed<Wanted | null>(() =>
    this.pdf() === null || this.width() === 0 ? null : { pageIndex: this.pageIndex(), width: this.width() },
  );
  private drawing = false;
  /** The last one that [draw] took up. */
  private taken: Wanted | null = null;
  private destroyed = false;
  /** «Η αλλαγή δεν αποθηκεύτηκε» is on the screen: a slider that cannot save says it once, not at every step. */
  private sayingNotKept = false;

  constructor() {
    registerMaterialIcons();
    addIcons({ arrowBack });
    this.listeners.push(App.addListener('pause', () => this.keepPage()).catch(() => null));
    if (Capacitor.isPluginAvailable('LecternWindow')) {
      this.listeners.push(LecternWindow.addListener('turn', ({ by }) => this.turn(by)).catch(() => null));
    }
    effect(() => {
      if (this.wanted() !== null) untracked(() => void this.draw());
    });
    effect(() => this.dress());
    this.ison.notKept.pipe(takeUntilDestroyed()).subscribe(() => void this.sayNotKept());
    effect(() => {
      const page = this.pageIndex();
      untracked(() => this.ison.turnedTo(page));
    });
  }

  ngOnInit(): void {
    void this.open(this.uri());
  }

  ngAfterViewInit(): void {
    this.resized.observe(this.paper().nativeElement);
  }

  ionViewWillEnter(): void {
    this.inFront.set(true);
    this.ison.enter();
  }

  ionViewWillLeave(): void {
    this.inFront.set(false);
    // The background ison's notification opens the 8 Ήχοι over the reader: an open dialog would stay on top of it.
    this.pickingPage.set(false);
    this.settingMode.set(false);
    // Ionic has already detached the page that leaves, so nothing else would tell the dialogs to close.
    this.changes.detectChanges();
    // Now: a page that leaves may be gone before its effects run.
    this.dress();
    this.ison.leave();
    this.keepPage();
  }

  /** The night tint and the phone's window, for as long as this page is in front. */
  private dress(): void {
    const [reading, keys] = [this.inFront(), this.keysTurn()];
    this.theme.applyNight(reading && this.night());
    if (!Capacitor.isPluginAvailable('LecternWindow')) return;
    LecternWindow.set({ reading, keys }).catch((error: unknown) => console.error('The window did not change.', error));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.resized.disconnect();
    for (const listener of this.listeners) void listener.then((handle) => handle?.remove());
    const pdf = this.pdf();
    if (pdf !== null) this.close(pdf);
  }

  /** One page on or back; the first and the last stay where they are. */
  turn(by: PageTurn): void {
    this.pageIndex.update((page) => turnedPage(page, by, this.pdf()?.pageCount ?? 1));
  }

  goTo(pageIndex: number): void {
    this.pickingPage.set(false);
    this.pageIndex.set(pageIndex);
  }

  onPointerDown(event: PointerEvent): void {
    this.dragged = false;
    // A second finger is no swipe.
    this.press = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  }

  onPointerUp(event: PointerEvent): void {
    const { press } = this;
    this.press = null;
    if (press?.id !== event.pointerId) return;
    const [x, y] = [event.clientX - press.x, event.clientY - press.y];
    this.dragged = Math.hypot(x, y) > TAP_SLOP;
    const turn = turnForSwipe(x, y);
    if (turn !== null && this.pdf() !== null) this.turn(turn);
  }

  /** The finger scrolls the page: the browser took it over. */
  onPointerCancel(): void {
    this.press = null;
  }

  onTap(event: MouseEvent): void {
    if (this.dragged || this.pdf() === null) return;
    const { left, width } = this.paper().nativeElement.getBoundingClientRect();
    const zone = turnForTap(event.clientX - left, width);
    if (zone === 'bars') this.barVisible.update((visible) => !visible);
    else this.turn(zone);
  }

  async removeFromLibrary(): Promise<void> {
    try {
      await this.shelf.remove(this.uri() ?? '');
    } catch (error) {
      console.error('The PDF was not taken off the list.', error);
      await this.sayNotKept();
    }
    this.back();
  }

  private async sayNotKept(): Promise<void> {
    if (this.sayingNotKept) return;
    this.sayingNotKept = true;
    const message = this.transloco.translate<string>('port_notes_change_failed');
    const toast = await this.toasts.create({ message, duration: 3500, position: 'bottom' });
    void toast.onDidDismiss().then(() => (this.sayingNotKept = false));
    await toast.present();
  }

  private async open(uri = ''): Promise<void> {
    try {
      const [opened, library] = await Promise.all([LecternPdfs.open({ uri }), this.shelf.load().catch(() => [])]);
      if ('failure' in opened) {
        this.failure.set(opened.failure);
        return;
      }
      const leftAt = library.find((entry) => entry.uri === uri)?.lastPageIndex ?? 0;
      this.pageIndex.set(Math.min(leftAt, opened.pageCount - 1));
      if (!this.destroyed) await this.ison.open(opened.sha256, this.pageIndex());
      if (this.destroyed) {
        this.close(opened);
        return;
      }
      this.pdf.set(opened);
    } catch (error) {
      console.error('The PDF did not open.', error);
      this.failure.set('UNREADABLE');
    }
  }

  private close({ document }: OpenedPdf): void {
    LecternPdfs.close({ document }).catch((error: unknown) => console.error('The PDF was not closed.', error));
  }

  /** The PDF reopens on the page it was left on. */
  private keepPage(): void {
    const uri = this.uri();
    if (this.pdf() === null || uri === undefined) return;
    this.shelf.leftAt(uri, this.pageIndex()).catch((error: unknown) => console.error('The page was not kept.', error));
  }

  /**
   * Draws the page wanted, then its neighbours ahead, so turning to them shows them at once. One page is drawn at a
   * time, and always the latest wanted: pages turned past quickly are never drawn.
   */
  private async draw(): Promise<void> {
    if (this.drawing) return;
    this.drawing = true;
    for (
      let wanted = this.wanted();
      wanted !== this.taken && wanted !== null && !this.destroyed;
      wanted = this.wanted()
    ) {
      this.taken = wanted;
      await this.show(wanted);
      for (const by of [1, -1]) {
        const pageIndex = wanted.pageIndex + by;
        if (this.wanted() !== wanted || pageIndex < 0 || pageIndex >= this.pdf()!.pageCount) continue;
        await this.image({ ...wanted, pageIndex });
      }
    }
    this.drawing = false;
  }

  private async show(wanted: Wanted): Promise<void> {
    const src = await this.image(wanted);
    if (this.wanted() !== wanted) return;
    if (src === null) {
      this.failedPage.set(wanted.pageIndex);
      return;
    }
    const turned = this.shown()?.pageIndex !== wanted.pageIndex;
    this.failedPage.set(null);
    this.shown.set({ ...wanted, src });
    // A page taller than the screen starts at its top.
    if (turned) void this.content().scrollToTop();
  }

  /** The page's image, ready to show, or null when it cannot be drawn. */
  private async image({ pageIndex, width }: Wanted): Promise<string | null> {
    try {
      const { path } = await LecternPdfs.render({ document: this.pdf()!.document, pageIndex, width });
      if (path === null) return null;
      const image = new Image();
      image.src = Capacitor.convertFileSrc(path);
      await image.decode();
      return image.src;
    } catch (error) {
      console.error(`Page ${pageIndex + 1} was not drawn.`, error);
      return null;
    }
  }
}
