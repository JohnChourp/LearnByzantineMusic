import registry from './native-prefs.json';

/**
 * The native preferences registry (`prefs/AppPrefs.kt`), generated into `native-prefs.json` by
 * `scripts/native-prefs.mjs` (ClickUp 1amndjntq99). **The stored names are frozen**: they are on users' phones, and
 * the move of a user's data from the native app keeps every one of them as it is.
 */
export type NativeStoreName = (typeof registry.stores)[number]['name'];
export type NativePrefType = 'INT' | 'LONG' | 'BOOLEAN' | 'STRING' | 'STRING_SET';

export interface NativeStore {
  name: string;
  fileName: string;
}

export interface NativePrefKey {
  id: string;
  /** The stored name; a family keeps its placeholder, as `mode_base_shift_moria_<modeKey>`. */
  name: string;
  store: string;
  type: string;
  export: string;
}

export const NATIVE_STORES: readonly NativeStore[] = registry.stores;
export const NATIVE_PREF_KEYS: readonly NativePrefKey[] = registry.keys;

/**
 * The two Capacitor Preferences files the native stores become. On Android each is a SharedPreferences file of its
 * own (the group is its name), so the backup rules can leave one out, as they leave out the native files:
 *
 * - `CapacitorStorage`, Capacitor's own default: everything that Google backup and a new phone keep.
 * - `lbm_device`: this phone only, as the native backup rules have it. Folder and recording URIs, whose permission
 *   stays on the phone that granted it, the lectern's library of PDF URIs, and the once-per-install answers.
 */
export const SETTINGS_GROUP = 'CapacitorStorage';
export const DEVICE_GROUP = 'lbm_device';

/** The native stores that `backup_rules.xml` and `data_extraction_rules.xml` leave out. */
export const DEVICE_STORES: ReadonlySet<string> = new Set([
  'RECORDINGS',
  'NOTES',
  'OWNED_RECORDINGS',
  'LECTERN_LIBRARY',
  'DEVICE',
]);

/** The Preferences file a native store's keys live in. */
export function groupOfStore(store: string): string {
  return DEVICE_STORES.has(store) ? DEVICE_GROUP : SETTINGS_GROUP;
}

/** The registered key [name] is, itself or as a member of a family (`lectern_pages_<sha256>`), or undefined. */
export function registeredKey(name: string): NativePrefKey | undefined {
  return NATIVE_PREF_KEYS.find((key) => {
    const placeholder = /<\w+>/.exec(key.name);
    if (!placeholder) return key.name === name;
    const prefix = key.name.slice(0, placeholder.index);
    const suffix = key.name.slice(placeholder.index + placeholder[0].length);
    return name.length > prefix.length + suffix.length && name.startsWith(prefix) && name.endsWith(suffix);
  });
}
