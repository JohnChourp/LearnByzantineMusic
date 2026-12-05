import type { KeyValueStore } from '../settings/app-language';

/**
 * A native `STRING_SET` preference, kept as the move of the native data writes it (`legacy-migration.ts`): a JSON
 * array, sorted. Anything unreadable is the empty set, as `getStringSet` gives for a missing key.
 */
export async function readStringSet(store: KeyValueStore, key: string): Promise<Set<string>> {
  const { value } = await store.get({ key });
  if (value === null) return new Set();
  try {
    const parsed: unknown = JSON.parse(value);
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

export async function writeStringSet(store: KeyValueStore, key: string, values: ReadonlySet<string>): Promise<void> {
  await store.set({ key, value: JSON.stringify([...values].sort()) });
}
