import type { KeyValueStore } from '../settings/app-language';

/** The last change of each set, by store and key: the next one starts after it. */
const pending = new WeakMap<KeyValueStore, Map<string, Promise<unknown>>>();

/**
 * A native `STRING_SET` preference, kept as the move of the native data writes it (`legacy-migration.ts`): a JSON
 * array, sorted. Anything unreadable is the empty set, as `getStringSet` gives for a missing key. A read waits for the
 * changes of the set asked for before it.
 */
export async function readStringSet(store: KeyValueStore, key: string): Promise<Set<string>> {
  await pending.get(store)?.get(key);
  return readStoredSet(store, key);
}

async function readStoredSet(store: KeyValueStore, key: string): Promise<Set<string>> {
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

/**
 * Reads the set, lets [change] alter it and writes it back, after every change of the same set asked for before:
 * two quick taps never both read the old set (review of PR 210). The native SharedPreferences calls cannot interleave.
 * [change] returns what the caller gets, and false to write nothing.
 */
export function updateStringSet<T>(
  store: KeyValueStore,
  key: string,
  change: (values: Set<string>) => { write: boolean; result: T },
): Promise<T> {
  const byKey = pending.get(store) ?? new Map<string, Promise<unknown>>();
  pending.set(store, byKey);
  const run = (byKey.get(key) ?? Promise.resolve()).then(async () => {
    const values = await readStoredSet(store, key);
    const { write, result } = change(values);
    if (write) await writeStringSet(store, key, values);
    return result;
  });
  byKey.set(
    key,
    run.catch(() => undefined),
  );
  return run;
}
