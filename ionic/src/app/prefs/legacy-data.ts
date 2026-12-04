import { registerPlugin } from '@capacitor/core';

/** A native SharedPreferences value with its type (`LegacyDataPlugin.typed`). */
export type LegacyEntry =
  | { key: string; type: 'INT'; value: number }
  | { key: string; type: 'LONG' | 'FLOAT' | 'STRING'; value: string }
  | { key: string; type: 'BOOLEAN'; value: boolean }
  | { key: string; type: 'STRING_SET'; value: string[] };

export interface LegacyTablePage {
  exists: boolean;
  columns?: string[];
  rows: unknown[][];
}

/**
 * What the native app left on this phone, read by `LegacyDataPlugin` (Android only; ClickUp 1amndjntq99). It reads
 * and never writes: the old files stay until the native app is retired.
 */
export interface LegacyDataPlugin {
  /** The files of [stores] that exist, each entry with its type. */
  readPreferences(options: { stores: string[] }): Promise<{ stores: { fileName: string; entries: LegacyEntry[] }[] }>;
  /** A page of [table] in the Room database [file], in the order of [orderBy]; `exists` is false without the file. */
  readTable(options: {
    file: string;
    table: string;
    orderBy: string;
    offset: number;
    limit: number;
  }): Promise<LegacyTablePage>;
  /** The URI permissions this app keeps across restarts. */
  persistedUriPermissions(): Promise<{ grants: { uri: string; read: boolean; write: boolean }[] }>;
}

export const LegacyData = registerPlugin<LegacyDataPlugin>('LegacyData');
