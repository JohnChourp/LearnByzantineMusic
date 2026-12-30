import { Component, type OnDestroy, type OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  IonContent,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonInput,
  IonModal,
  IonPopover,
  IonProgressBar,
  IonRippleEffect,
  IonSpinner,
  Platform,
  type InfiniteScrollCustomEvent,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import type { Subscription } from 'rxjs';

import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import { injectPageBack } from '../../lessons/page-back';
import { sanitizeName } from '../../logic/recordings/recording-names';
import {
  MANAGER_FILTERS,
  MANAGER_SORTS,
  type ManagerFilter,
  type ManagerListItem,
  type ManagerSort,
  type MoveTargetFolder,
  displayPath,
  moveCandidates,
  parentPathOf,
} from '../../logic/recordings/recordings-index';
import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';
import { RecordingPlayerCardComponent } from '../../recordings/player-card/recording-player-card';
import { RecordingPlayerSession } from '../../recordings/player-session';
import { RecordingDialogs } from '../../recordings/recording-dialogs';
import { type RowMenuItem, RowMenuComponent } from '../../recordings/row-menu/row-menu.component';
import { placeDropdownMenu } from '../../theme/dropdown-menu';
import { registerMaterialIcons } from '../../theme/material-icons';

/** Rows read at a time, as Paging3's page in the native manager; more come as the list is scrolled. */
export const MANAGER_PAGE_SIZE = 60;
/** The native search's debounce. */
export const SEARCH_DEBOUNCE_MS = 250;
/** Above Ionic's own back navigation and below its overlays, as on «Ηχογραφήσεις». */
export const MANAGER_BACK_BUTTON_PRIORITY = 10;

/** A row's ⋮ menu, folders' too, as natively (`ManagerListItemRow`): open, rename, move, delete. */
export const MANAGER_MENU: readonly RowMenuItem[] = [
  { id: 'open', labelKey: 'recordings_action_open_short', icon: 'md-play-arrow' },
  { id: 'rename', labelKey: 'recordings_action_rename_short', icon: 'md-drive-file-rename-outline' },
  { id: 'move', labelKey: 'recordings_action_move_short', icon: 'md-drive-file-move' },
  { id: 'delete', labelKey: 'recordings_action_delete_short', icon: 'md-delete-outline', danger: true },
];

/**
 * «Διαχείριση ηχογραφήσεων», ported from the native `RecordingsManagerActivity` (ClickUp 1amndjntq9a, PR 3): the
 * picked folder's sub-folders and recordings from the index, with search, sort and filter, a new folder, and
 * rename, move and delete. A recording plays in the page's own player (PR 4a), whose card is above the list.
 *
 * Back goes up a folder first, and leaves the page from the top one, as the native back did.
 */
@Component({
  selector: 'app-recordings-manager',
  templateUrl: 'recordings-manager.page.html',
  styleUrl: 'recordings-manager.page.scss',
  imports: [
    IonContent,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonInput,
    IonModal,
    IonPopover,
    IonProgressBar,
    IonRippleEffect,
    IonSpinner,
    TranslocoPipe,
    LessonHeroComponent,
    RecordingPlayerCardComponent,
    RowMenuComponent,
  ],
  providers: [RecordingPlayerSession],
})
export class RecordingsManagerPage implements OnInit, OnDestroy {
  private readonly recordings = inject(AppRecordings);
  private readonly index = inject(AppRecordingsIndex);
  private readonly dialogs = inject(RecordingDialogs);
  private readonly transloco = inject(TranslocoService);
  private readonly platform = inject(Platform);
  readonly player = inject(RecordingPlayerSession);

  readonly available = this.recordings.available;
  readonly sorts = MANAGER_SORTS;
  readonly filters = MANAGER_FILTERS;

  /** The picked folder as stored, its own document, and its name; null root: no folder picked. */
  readonly rootUri = signal<string | null>(null);
  readonly rootDocUri = signal<string | null>(null);
  readonly rootName = signal<string | null>(null);
  readonly currentUri = signal<string | null>(null);
  readonly currentPath = signal('');
  readonly search = signal('');
  /** The search the list shows: [search] after the debounce, so a page read meanwhile matches the list it joins. */
  private readonly appliedSearch = signal('');
  readonly sort = signal<ManagerSort>('NAME');
  readonly sortKey = computed(() => MANAGER_SORTS.find((it) => it.value === this.sort())?.key ?? '');
  /** The order's menu, and the tap that opened it. */
  readonly sortOpen = signal(false);
  sortEvent?: Event;
  readonly filter = signal<ManagerFilter>('ALL');
  readonly items = signal<ManagerListItem[]>([]);
  readonly menu = MANAGER_MENU;
  readonly hasMore = signal(false);
  readonly loaded = signal(false);
  /** Pages being read from the index: the loading row under the list, as natively (`showLoading`). */
  readonly reading = signal(0);
  /** «Empty» stays up while an empty folder is read again: no blink to «loading» on every return. */
  readonly showEmpty = computed(() => this.loaded() && this.items().length === 0);
  /** The loading row: the first read, or a read of a list that has rows, as natively (`showLoading`). */
  readonly showLoading = computed(
    () =>
      (!this.loaded() && (this.reading() > 0 || this.indexing())) || (this.reading() > 0 && this.items().length > 0),
  );
  readonly indexing = this.index.indexing;
  /** The line under the title: no folder, or the folder cannot be read. */
  readonly problem = signal<string | null>(null);

  readonly moving = signal<ManagerListItem | null>(null);
  readonly moveSearch = signal('');
  readonly moveTargets = signal<MoveTargetFolder[]>([]);
  readonly moveChoices = computed(() => {
    const item = this.moving();
    return item === null ? [] : moveCandidates(this.moveTargets(), item, this.moveSearch());
  });

  readonly breadcrumb = computed(() => displayPath(this.currentPath()));

  /** The hero's back goes up a folder first, as the system's. */
  readonly backAction = (): void => void this.back();
  /** Out of the page, once: back from the top folder, or the page closing itself without a folder. */
  private readonly leave = injectPageBack('/recordings');

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** Each load gets the next number; a slower, older one never writes over a newer list. */
  private loadSerial = 0;
  /** The list on screen (folder, sort, filter): a scan of the same list keeps it up while it is read again. */
  private listKey: string | null = null;
  private systemBack: Subscription | undefined;
  private appResume: Subscription | undefined;
  private destroyed = false;
  /** No folder, but another page was over this one when it was to close: it looks again once it is shown again. */
  private stillToClose = false;

  constructor() {
    registerMaterialIcons();
    // A finished scan, or a change of folder, sort or filter, reads the list again from the top.
    effect(() => {
      this.index.version();
      const key = `${this.currentUri()}|${this.sort()}|${this.filter()}`;
      untracked(() => {
        // Another list (folder, sort, filter) is read as a first read: loading row, no «empty» left from before.
        if (key !== this.listKey) this.startNewList(key);
        void this.reload();
      });
    });
    // A recording saved meanwhile shows up: the scan is throttled, as on the native screen's resume.
    effect(() => {
      this.recordings.listVersion();
      untracked(() => this.rescan(false));
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.available) return;
    void this.player.start();
    await this.openRoot();
  }

  private async openRoot(): Promise<void> {
    const root = await this.recordings.folderUri();
    // No folder, or one no longer usable: say so and close, as natively (`RecordingsManagerActivity.onCreate`).
    if (root === null || !(await this.recordings.plugin.folderStatus()).usable) {
      if (this.destroyed) return;
      await this.dialogs.toast('recordings_select_folder_first');
      // Left while the toast came up: going back again would close the page under it too.
      if (!this.destroyed) this.stillToClose = !this.leave();
      return;
    }
    this.rootUri.set(root);
    this.rescan(true);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.searchTimer);
    this.releasePageSubscriptions();
  }

  ionViewDidEnter(): void {
    if (this.stillToClose) {
      this.stillToClose = false;
      void this.openRoot();
    }
    this.systemBack ??= this.platform.backButton.subscribeWithPriority(MANAGER_BACK_BUTTON_PRIORITY, () => {
      void this.back();
    });
    // Every return to the page, and to the app, reads the folder again (throttled), as natively (`onResume`).
    this.rescan(false);
    this.appResume ??= this.platform.resume.subscribe(() => this.rescan(false));
  }

  ionViewWillLeave(): void {
    this.releasePageSubscriptions();
    // Nothing plays on a page that is not shown.
    void this.player.suspend();
  }

  private releasePageSubscriptions(): void {
    this.systemBack?.unsubscribe();
    this.systemBack = undefined;
    this.appResume?.unsubscribe();
    this.appResume = undefined;
  }

  /** Scans the folder; the first scan also says where its top is. */
  private rescan(force: boolean): void {
    const root = this.rootUri();
    if (root === null) return;
    this.index.reindex(root, force).then(
      (outcome) => {
        if (outcome === null || this.destroyed) return;
        // The first scan says where the top is, and a readable one corrects it: on the iPhone a folder that could
        // not be opened answers with its stored uri, while its rows have the bookmark's own.
        const previous = this.rootDocUri();
        if (previous === null || (outcome.readable && outcome.rootDocUri !== previous)) {
          this.rootDocUri.set(outcome.rootDocUri);
          if (previous === null || this.currentPath() === '') this.currentUri.set(outcome.rootDocUri);
        }
        this.rootName.set(outcome.rootName);
        this.problem.set(outcome.readable ? null : 'recordings_folder_status_missing');
      },
      (error: unknown) => {
        console.error('The recordings folder could not be read.', error);
        if (!this.destroyed) this.problem.set('recordings_folder_status_missing');
      },
    );
  }

  private startNewList(key: string | null): void {
    this.listKey = key;
    this.items.set([]);
    this.hasMore.set(false);
    this.loaded.set(false);
  }

  private async reload(): Promise<void> {
    const serial = ++this.loadSerial;
    // As many rows as are shown, so a list read again (a rename, a delete, a return) leaves the user where they were.
    const limit = Math.max(MANAGER_PAGE_SIZE, this.items().length);
    const page = await this.readPage(0, limit);
    if (page === null || serial !== this.loadSerial) return;
    this.items.set(page);
    this.hasMore.set(page.length === limit);
    this.loaded.set(true);
  }

  async loadMore(event: InfiniteScrollCustomEvent): Promise<void> {
    const serial = this.loadSerial;
    const page = await this.readPage(this.items().length);
    if (page !== null && serial === this.loadSerial) {
      this.items.update((items) => [...items, ...page]);
      this.hasMore.set(page.length === MANAGER_PAGE_SIZE);
    }
    await event.target.complete();
  }

  private async readPage(offset: number, limit = MANAGER_PAGE_SIZE): Promise<ManagerListItem[] | null> {
    const root = this.rootUri();
    const parent = this.currentUri();
    if (root === null || parent === null) return null;
    this.reading.update((count) => count + 1);
    try {
      return await this.index.folderPage({
        rootUri: root,
        parentUri: parent,
        search: this.appliedSearch(),
        sort: this.sort(),
        filter: this.filter(),
        limit,
        offset,
      });
    } catch (error) {
      console.error('The recordings index could not be read.', error);
      return null;
    } finally {
      this.reading.update((count) => count - 1);
    }
  }

  onSearch(value: string | null | undefined): void {
    this.search.set(value ?? '');
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.appliedSearch.set(this.search());
      this.startNewList(this.listKey);
      void this.reload();
    }, SEARCH_DEBOUNCE_MS);
  }

  openSort(event: Event): void {
    this.sortEvent = event;
    this.sortOpen.set(true);
  }

  placeSort(event: Event, field: HTMLElement): void {
    placeDropdownMenu(event.target as HTMLElement, field);
  }

  setSort(value: ManagerSort): void {
    this.sortOpen.set(false);
    this.sort.set(value);
  }

  setFilter(value: ManagerFilter): void {
    this.filter.set(value);
  }

  /** A folder opens in the list; a recording, in the player. */
  open(item: ManagerListItem): void {
    if (item.type !== 'FOLDER') {
      void this.play(item);
      return;
    }
    this.currentPath.set(item.relativePath);
    this.currentUri.set(item.uri);
  }

  /** A recording deleted outside the app is dropped, the folder read again and a toast says so, as natively. */
  private async play(item: ManagerListItem): Promise<void> {
    const root = this.rootUri();
    if (root === null) return;
    if (!(await this.index.exists(root, item.uri))) {
      await this.index.forgetRemoved(item);
      this.rescan(true);
      if (!this.destroyed) await this.dialogs.toast('recordings_manage_error_entry_removed');
      return;
    }
    if (this.destroyed) return;
    this.player.open({
      rootUri: root,
      uri: item.uri,
      name: item.name,
      mimeType: item.mimeType,
      relativePath: item.relativePath,
    });
  }

  /**
   * Up a folder; false at the top. A parent the index no longer has (renamed or deleted outside the app) leads to the
   * top instead, so back never leaves the page from inside a folder.
   */
  async up(): Promise<boolean> {
    const root = this.rootUri();
    const rootDoc = this.rootDocUri();
    const path = this.currentPath();
    if (root === null || rootDoc === null || path === '') return false;
    const parentPath = parentPathOf(path);
    const uri = await this.index.folderUri(root, rootDoc, parentPath).catch(() => null);
    this.currentPath.set(uri === null ? '' : parentPath);
    this.currentUri.set(uri ?? rootDoc);
    return true;
  }

  async back(): Promise<void> {
    if (!(await this.up())) this.leave();
  }

  text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }

  /** What a row's menu chose (`MANAGER_MENU`): a folder's «Open» goes into it, as tapping its row does. */
  async action(item: ManagerListItem, data: string): Promise<void> {
    if (data === 'open') this.open(item);
    else if (data === 'rename') await this.rename(item);
    else if (data === 'move') await this.chooseMoveTarget(item);
    else if (data === 'delete') await this.delete(item);
  }

  async createFolder(): Promise<void> {
    const root = this.rootUri();
    const parent = this.currentUri();
    if (root === null || parent === null) return;
    const typed = await this.dialogs.askText(
      this.text('recordings_manage_create_folder_title'),
      null,
      '',
      this.text('recordings_manage_create_folder_hint'),
      this.text('recordings_manage_create_folder_confirm'),
    );
    if (typed === null) return;
    const name = sanitizeName(typed);
    if (name === '') {
      await this.toast('recordings_rename_invalid_name');
      return;
    }
    const created = await this.index.createFolder(root, parent, name).catch(() => false);
    await (created
      ? this.toast('recordings_manage_folder_created_template', name)
      : this.toast('recordings_manage_error_create_folder'));
  }

  async rename(item: ManagerListItem): Promise<void> {
    const root = this.rootUri();
    if (root === null) return;
    // The player lets go of a recording that is no longer where it was (`AppRecordingsIndex.gone`).
    await this.dialogs.rename(root, item, () => !this.destroyed);
  }

  async delete(item: ManagerListItem): Promise<void> {
    const root = this.rootUri();
    if (root === null) return;
    await this.dialogs.delete(root, item, () => !this.destroyed);
  }

  async chooseMoveTarget(item: ManagerListItem): Promise<void> {
    const root = this.rootUri();
    const rootDoc = this.rootDocUri();
    if (root === null || rootDoc === null) return;
    this.moveTargets.set(await this.index.moveTargets(root, rootDoc).catch(() => []));
    this.moveSearch.set('');
    this.moving.set(item);
  }

  closeMove(): void {
    this.moving.set(null);
  }

  async moveTo(target: MoveTargetFolder): Promise<void> {
    const item = this.moving();
    const root = this.rootUri();
    this.moving.set(null);
    if (item === null || root === null) return;
    const confirmed = await this.dialogs.ask(
      this.text('recordings_manage_move_confirm_title'),
      this.text('recordings_manage_move_confirm_message', displayPath(item.relativePath), target.displayPath),
      this.text('recordings_manage_move_confirm_button'),
    );
    if (!confirmed) return;
    const outcome = await this.index.move(root, item, target).catch(() => 'FAILED' as const);
    await this.toast(
      {
        SUCCESS: 'recordings_manage_move_success',
        SAME_PARENT: 'recordings_manage_move_same_parent',
        BLOCKED_SELF_OR_DESCENDANT: 'recordings_manage_move_invalid_target',
        FAILED: 'recordings_manage_error_move',
      }[outcome],
    );
  }

  private async toast(key: string, ...args: unknown[]): Promise<void> {
    if (this.destroyed) return;
    await this.dialogs.toast(key, ...args);
  }
}
