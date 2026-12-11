import type { AfterViewInit, OnDestroy, OnInit } from '@angular/core';
import {
  ChangeDetectionStrategy,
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
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { IonContent, IonIcon, IonRouterOutlet, IonSpinner, NavController, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack } from 'ionicons/icons';

import { type LecternOpenFailure, LecternPdfs, type OpenedPdf } from '../../lectern/lectern-pdf-plugin';
import { LecternShelf } from '../../lectern/lectern-shelf';
import { registerMaterialIcons } from '../../theme/material-icons';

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
 * wide as the screen, opened where it was left. This is its first part (ClickUp 1amndjntq9e, PR 3): the page, ‹ and ›,
 * and why a PDF does not open. The taps, the swipe, the keys, the night tint and the turn of the screen come with PR 4,
 * the ison bar with PR 5.
 *
 * The query's `uri` and `title` say which PDF, as the native intent does.
 */
@Component({
  selector: 'app-lectern-reader',
  standalone: true,
  imports: [IonContent, IonIcon, IonSpinner, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lectern-reader.page.html',
  styleUrl: './lectern-reader.page.scss',
})
export class LecternReaderPage implements OnInit, AfterViewInit, OnDestroy {
  readonly uri = input<string>();
  readonly title = input<string>();

  private readonly shelf = inject(LecternShelf);
  private readonly nav = inject(NavController);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly outlet = inject(IonRouterOutlet, { optional: true });
  private readonly content = viewChild.required(IonContent);
  private readonly paper = viewChild.required<string, ElementRef<HTMLElement>>('paper', { read: ElementRef });
  private readonly pause: Promise<PluginListenerHandle | null>;
  private readonly resized = new ResizeObserver(([entry]) =>
    this.width.set(Math.round(entry.contentRect.width * devicePixelRatio)),
  );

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

  /** The page's width in device pixels; 0 until the screen is laid out. */
  private readonly width = signal(0);
  private readonly wanted = computed<Wanted | null>(() =>
    this.pdf() === null || this.width() === 0 ? null : { pageIndex: this.pageIndex(), width: this.width() },
  );
  private drawing = false;
  /** The last one that [draw] took up. */
  private taken: Wanted | null = null;
  private destroyed = false;

  constructor() {
    registerMaterialIcons();
    addIcons({ arrowBack });
    this.pause = App.addListener('pause', () => this.keepPage()).catch(() => null);
    effect(() => {
      if (this.wanted() !== null) untracked(() => void this.draw());
    });
  }

  ngOnInit(): void {
    void this.open(this.uri());
  }

  ngAfterViewInit(): void {
    this.resized.observe(this.paper().nativeElement);
  }

  ionViewWillLeave(): void {
    this.keepPage();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.resized.disconnect();
    void this.pause.then((handle) => handle?.remove());
    const pdf = this.pdf();
    if (pdf !== null) this.close(pdf);
  }

  /** The page [by] pages on; the first and the last stay where they are. */
  turn(by: 1 | -1): void {
    const last = (this.pdf()?.pageCount ?? 1) - 1;
    this.pageIndex.update((page) => Math.min(Math.max(page + by, 0), last));
  }

  back(): void {
    if (this.outlet?.canGoBack()) void this.nav.back();
    else void this.nav.navigateRoot('/lectern', { animationDirection: 'back' });
  }

  async removeFromLibrary(): Promise<void> {
    try {
      await this.shelf.remove(this.uri() ?? '');
    } catch (error) {
      console.error('The PDF was not taken off the list.', error);
      const message = this.transloco.translate<string>('port_notes_change_failed');
      const toast = await this.toasts.create({ message, duration: 3500, position: 'bottom' });
      await toast.present();
    }
    this.back();
  }

  private async open(uri = ''): Promise<void> {
    try {
      const [opened, library] = await Promise.all([LecternPdfs.open({ uri }), this.shelf.load().catch(() => [])]);
      if ('failure' in opened) {
        this.failure.set(opened.failure);
        return;
      }
      if (this.destroyed) {
        this.close(opened);
        return;
      }
      const leftAt = library.find((entry) => entry.uri === uri)?.lastPageIndex ?? 0;
      this.pageIndex.set(Math.min(leftAt, opened.pageCount - 1));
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
