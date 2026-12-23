import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

/** One shortcut of the app icon: its id, its labels in the language shown, and its iOS symbol. */
export interface AppShortcutItem {
  readonly id: string;
  readonly shortLabel: string;
  readonly longLabel: string;
  /** An SF Symbol name, for the iPhone's quick action. */
  readonly symbol: string;
}

/**
 * The app icon's shortcuts (ClickUp 1amndjntq9b, PR 7), ported from the native `res/xml/shortcuts.xml`: Android's
 * launcher shortcuts (`AppShortcutsPlugin.kt`) and the iPhone's quick actions (`AppShortcutsPlugin.swift`). `open`
 * reports the one chosen, a cold start's included.
 */
export interface AppShortcutsPlugin {
  /** iOS only: Android declares its shortcuts in `res/xml/shortcuts.xml`. */
  publish(options: { items: readonly AppShortcutItem[] }): Promise<{ published: boolean }>;
  /** iOS only: the device's languages in its order, as WKWebView's `navigator.languages` has only the first. */
  languages(): Promise<{ languages: string[] }>;
  addListener(event: 'open', listener: (event: { id: string }) => void): Promise<PluginListenerHandle>;
}

export const AppShortcutsNative = registerPlugin<AppShortcutsPlugin>('AppShortcuts');
