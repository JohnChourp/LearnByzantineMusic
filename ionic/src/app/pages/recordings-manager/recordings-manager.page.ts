import { Component, type OnDestroy, type OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  ActionSheetController,
  AlertController,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  NavController,
  Platform,
  ToastController,
  type InfiniteScrollCustomEvent,
} from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { arrowBack, arrowUp, ellipsisVertical, folder, folderOpen, musicalNotes } from 'ionicons/icons';
import type { Subscription } from 'rxjs';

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
  renameStartText,
  renameTarget,
} from '../../logic/recordings/recordings-index';
import { AppRecordings } from '../../recordings/app-recordings';
import { AppRecordingsIndex } from '../../recordings/app-recordings-index';

/** Rows read at a time, as Paging3's page in the native manager; more come as the list is scrolled. */
export const MANAGER_PAGE_SIZE = 60;
/** The native search's debounce. */
export const SEARCH_DEBOUNCE_MS = 250;
/** Above Ionic's own back navigation and below its overlays, as on «Ηχογραφήσεις». */
export const MANAGER_BACK_BUTTON_PRIORITY = 10;

/**
 * «Διαχείριση ηχογραφήσεων», ported from the native `RecordingsManagerActivity` (ClickUp 1amndjntq9a, PR 3): the
 * picked folder's sub-folders and recordings from the index, with search, sort and filter, a new folder, and
 * rename, move and delete. Playing a recording comes in PR 4 with the player.
 *
 * Back goes up a folder first, and leaves the page from the top one, as the native back did.
 */
@Component({
  selector: 'app-recordings-manager',
  templateUrl: 'recordings-manager.page.html',
  styleUrl: 'recordings-manager.page.scss',
  imports: [
    IonHeader,
    IonToolbar,
    IonButtons,
    IonButton,
    IonTitle,
    IonContent,
    IonIcon,
    IonSearchbar,
    IonSelect,
    IonSelectOption,
    IonSegment,
    IonSegmentButton,
    IonList,
    IonItem,
    IonLabel,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonModal,
    TranslocoPipe,
  ],
})
export class RecordingsManagerPage implements OnInit, OnDestroy {
  private readonly recordings = inject(AppRecordings);
  private readonly index = inject(AppRecordingsIndex);
  private readonly alerts = inject(AlertController);
  private readonly sheets = inject(ActionSheetController);
  private readonly toasts = inject(ToastController);
  private readonly transloco = inject(TranslocoService);
  private readonly nav = inject(NavController);
  private readonly platform = inject(Platform);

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
  readonly filter = signal<ManagerFilter>('ALL');
  readonly items = signal<ManagerListItem[]>([]);
  readonly hasMore = signal(false);
  readonly loaded = signal(false);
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

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  /** Each load gets the next number; a slower, older one never writes over a newer list. */
  private loadSerial = 0;
  private systemBack: Subscription | undefined;
  private destroyed = false;

  constructor() {
    addIcons({ arrowBack, arrowUp, ellipsisVertical, folder, folderOpen, musicalNotes });
    // A finished scan, or a change of folder, sort or filter, reads the list again from the top.
    effect(() => {
      this.index.version();
      this.currentUri();
      this.sort();
      this.filter();
      untracked(() => void this.reload());
    });
    // A recording saved meanwhile shows up: the scan is throttled, as on the native screen's resume.
    effect(() => {
      this.recordings.listVersion();
      untracked(() => this.rescan(false));
    });
  }

  async ngOnInit(): Promise<void> {
    if (!this.available) return;
    const root = await this.recordings.folderUri();
    if (root === null) {
      this.problem.set('recordings_select_folder_first');
      return;
    }
    this.rootUri.set(root);
    this.rescan(true);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.searchTimer);
    this.releaseSystemBack();
  }

  ionViewDidEnter(): void {
    this.systemBack ??= this.platform.backButton.subscribeWithPriority(MANAGER_BACK_BUTTON_PRIORITY, () => {
      void this.back();
    });
  }

  ionViewWillLeave(): void {
    this.releaseSystemBack();
  }

  private releaseSystemBack(): void {
    this.systemBack?.unsubscribe();
    this.systemBack = undefined;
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

  private async reload(): Promise<void> {
    const serial = ++this.loadSerial;
    const page = await this.readPage(0);
    if (page === null || serial !== this.loadSerial) return;
    this.items.set(page);
    this.hasMore.set(page.length === MANAGER_PAGE_SIZE);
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

  private async readPage(offset: number): Promise<ManagerListItem[] | null> {
    const root = this.rootUri();
    const parent = this.currentUri();
    if (root === null || parent === null) return null;
    try {
      return await this.index.folderPage({
        rootUri: root,
        parentUri: parent,
        search: this.appliedSearch(),
        sort: this.sort(),
        filter: this.filter(),
        limit: MANAGER_PAGE_SIZE,
        offset,
      });
    } catch (error) {
      console.error('The recordings index could not be read.', error);
      return null;
    }
  }

  onSearch(value: string | null | undefined): void {
    this.search.set(value ?? '');
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.appliedSearch.set(this.search());
      void this.reload();
    }, SEARCH_DEBOUNCE_MS);
  }

  setSort(value: ManagerSort): void {
    this.sort.set(value);
  }

  setFilter(value: ManagerFilter): void {
    this.filter.set(value);
  }

  open(item: ManagerListItem): void {
    if (item.type !== 'FOLDER') return;
    this.currentPath.set(item.relativePath);
    this.currentUri.set(item.uri);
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
    if (!(await this.up())) void this.nav.back();
  }

  text(key: string, ...args: unknown[]): string {
    return this.transloco.translate(key, { args });
  }

  async actions(item: ManagerListItem): Promise<void> {
    const sheet = await this.sheets.create({
      header: item.name,
      buttons: [
        { text: this.text('recordings_action_rename_short'), data: 'rename' },
        { text: this.text('recordings_action_move_short'), data: 'move' },
        { text: this.text('recordings_action_delete_short'), role: 'destructive', data: 'delete' },
        { text: this.text('recordings_delete_cancel_button'), role: 'cancel' },
      ],
    });
    await sheet.present();
    const { data } = await sheet.onDidDismiss<string>();
    if (data === 'rename') await this.rename(item);
    else if (data === 'move') await this.chooseMoveTarget(item);
    else if (data === 'delete') await this.delete(item);
  }

  async createFolder(): Promise<void> {
    const root = this.rootUri();
    const parent = this.currentUri();
    if (root === null || parent === null) return;
    const typed = await this.askText(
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
    const typed = await this.askText(
      this.text('recordings_rename_confirm_title'),
      this.text('recordings_rename_confirm_message', item.name),
      renameStartText(item),
      this.text('recordings_rename_input_hint'),
      this.text('recordings_rename_confirm_button'),
    );
    if (typed === null) return;
    const target = renameTarget(item, typed);
    if (target === null) {
      await this.toast('recordings_rename_invalid_name');
      return;
    }
    if (target === item.name) return;
    const outcome = await this.index.rename(root, item, target).catch(() => 'FAILED' as const);
    await this.toast(
      {
        SUCCESS: 'recordings_renamed_ok',
        NAME_EXISTS: 'recordings_error_rename_name_exists',
        REMOVED: 'recordings_manage_error_entry_removed',
        FAILED: 'recordings_error_rename',
      }[outcome],
    );
  }

  async delete(item: ManagerListItem): Promise<void> {
    const root = this.rootUri();
    if (root === null) return;
    const folder = item.type === 'FOLDER';
    const confirmed = await this.ask(
      this.text(folder ? 'recordings_manage_delete_folder_confirm_title' : 'recordings_delete_confirm_title'),
      this.text(
        folder ? 'recordings_manage_delete_folder_confirm_message' : 'recordings_delete_confirm_message',
        item.name,
      ),
      this.text('recordings_delete_confirm_button'),
    );
    if (!confirmed) return;
    const outcome = await this.index.delete(root, item).catch(() => 'FAILED' as const);
    await this.toast(
      {
        SUCCESS: 'recordings_deleted_ok',
        REMOVED: 'recordings_manage_error_entry_removed',
        FAILED: 'recordings_error_delete',
      }[outcome],
    );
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
    const confirmed = await this.ask(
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
    const toast = await this.toasts.create({ message: this.text(key, ...args), duration: 2000, position: 'bottom' });
    await toast.present();
  }

  private async ask(header: string, message: string, ok: string): Promise<boolean> {
    const alert = await this.alerts.create({
      header,
      message,
      buttons: [
        { text: this.text('recordings_delete_cancel_button'), role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    await alert.present();
    return (await alert.onDidDismiss()).role === 'confirm';
  }

  /** A text box in an Ionic alert; null when cancelled. */
  private async askText(
    header: string,
    message: string | null,
    value: string,
    placeholder: string,
    ok: string,
  ): Promise<string | null> {
    const alert = await this.alerts.create({
      header,
      ...(message === null ? {} : { message }),
      inputs: [{ name: 'name', type: 'text', value, placeholder }],
      buttons: [
        { text: this.text('recordings_rename_cancel_button'), role: 'cancel' },
        { text: ok, role: 'confirm' },
      ],
    });
    await alert.present();
    const { role, data } = await alert.onDidDismiss<{ values: { name?: string } }>();
    return role === 'confirm' ? (data?.values.name ?? '') : null;
  }
}
