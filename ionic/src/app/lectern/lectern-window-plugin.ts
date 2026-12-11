import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

import type { PageTurn } from '../logic/lectern/page-turns';

/**
 * What the lectern's reader asks of the phone's window (ClickUp 1amndjntq9e, PR 4), as the native
 * `LecternReaderActivity`: `android/.../lectern/LecternWindowPlugin.kt` and `ios/App/App/LecternWindowPlugin.swift`.
 */
export interface LecternWindowPlugin {
  /**
   * - `reading`: the screen stays on and turns to landscape, the only page of the app that does.
   * - `keys`: the keys of a pedal or a keyboard turn pages, and so do Android's volume keys. The phone takes them before
   *   the system and tells them by the event `turn`.
   */
  set(options: { reading: boolean; keys: boolean }): Promise<void>;
  addListener(event: 'turn', listener: (event: { by: PageTurn }) => void): Promise<PluginListenerHandle>;
}

export const LecternWindow = registerPlugin<LecternWindowPlugin>('LecternWindow');
