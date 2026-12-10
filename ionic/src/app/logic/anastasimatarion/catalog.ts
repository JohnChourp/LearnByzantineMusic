import { type JsonObject, isJsonObject, optString, parseOrgJson } from '../json/org-json';
import { kotlinTrim } from '../text/kotlin-text';

/**
 * «Αναστασιματάριο»: the Sunday resurrection hymns of the eight modes, ported from the native
 * `AnastasimatarionCatalog.kt` (ClickUp 1amndjntq9d). The catalog is the asset `anastasimatarion_v1.json`: each hymn's
 * incipit, grouped mode → service (Εσπερινός, Όρθρος, Θεία Λειτουργία) → group (Στιχηρά Αναστάσιμα, Απόστιχα …).
 *
 * The asset carries no source or URL, and neither does the page: the confidential policy of the εορτολόγιο
 * (`anastasimatarion-asset-schema.spec.ts` keeps it so).
 *
 * Every hymn has a two-digit `code`, unique in its mode and a permanent key on the user's device: its recordings
 * folder is `<code> <incipit>`, found again by its `"<code> "` prefix (`hymn-folders.ts`). Codes come from the lock
 * `scripts/anastasimatarion-codes.lock.json` (`anastasimatarion-code-lock.spec.ts`), so they need not follow the
 * display order.
 */
export interface Hymn {
  readonly code: string;
  readonly incipit: string;
  /** «Θεοτοκίο», «Ψαλμός 140», «Ωδή α΄» …; null when the catalog gives none or a blank one. */
  readonly note: string | null;
}

export interface HymnGroup {
  readonly key: string;
  readonly hymns: readonly Hymn[];
}

export interface HymnService {
  readonly key: string;
  readonly groups: readonly HymnGroup[];
}

export interface HymnMode {
  readonly key: string;
  readonly services: readonly HymnService[];
}

export interface HymnCatalog {
  readonly modes: readonly HymnMode[];
}

/** A hymn together with where it sits in the catalog. */
export interface HymnRef {
  readonly modeKey: string;
  readonly serviceKey: string;
  readonly groupKey: string;
  readonly hymn: Hymn;
}

/** The asset's file name: the Ionic build copies it from the native app's assets (`scripts/copy-datasets.mjs`). */
export const ANASTASIMATARION_ASSET_NAME = 'anastasimatarion_v1.json';

/** The mode of [catalog] with [key], or null. */
export function catalogMode(catalog: HymnCatalog, key: string): HymnMode | null {
  return catalog.modes.find((mode) => mode.key === key) ?? null;
}

/** Every hymn of [mode], in display order. */
export function modeHymns(mode: HymnMode): Hymn[] {
  return mode.services.flatMap((service) => service.groups.flatMap((group) => group.hymns));
}

/** The hymn with [code] together with its service and group, or null. */
export function findHymn(mode: HymnMode, code: string): HymnRef | null {
  for (const service of mode.services) {
    for (const group of service.groups) {
      const hymn = group.hymns.find((candidate) => candidate.code === code);
      if (hymn !== undefined) return { modeKey: mode.key, serviceKey: service.key, groupKey: group.key, hymn };
    }
  }
  return null;
}

/**
 * `AnastasimatarionCatalogParser.parse`: throws where the native `getJSONArray` / `getString` throw, so the page says
 * the catalog could not be loaded. One difference: a code, incipit or key that is a number or a boolean throws here,
 * where Android's `org.json` would read it as text; the asset's tests keep every one of them text.
 */
export function parseAnastasimatarionCatalog(json: string): HymnCatalog {
  const root = parseOrgJson(json);
  if (!isJsonObject(root)) throw new Error('the catalog is not a JSON object');
  return {
    modes: array(root, 'modes').map((modeJson) => ({
      key: string(modeJson, 'key'),
      services: array(modeJson, 'services').map((serviceJson) => ({
        key: string(serviceJson, 'key'),
        groups: array(serviceJson, 'groups').map((groupJson) => ({
          key: string(groupJson, 'key'),
          hymns: array(groupJson, 'hymns').map((hymnJson) => {
            const note = optString(hymnJson, 'note', '');
            return {
              code: string(hymnJson, 'code'),
              incipit: string(hymnJson, 'incipit'),
              note: kotlinTrim(note) === '' ? null : note,
            };
          }),
        })),
      })),
    })),
  };
}

/** `getJSONArray(key)` with each element as `getJSONObject`: anything else throws. */
function array(source: JsonObject, key: string): JsonObject[] {
  const value = source[key];
  if (!Array.isArray(value)) throw new Error(`${key} is not a JSON array`);
  return value.map((element, index) => {
    if (!isJsonObject(element)) throw new Error(`${key}[${index}] is not a JSON object`);
    return element;
  });
}

/** `getString(key)`, for the text the asset always has there. */
function string(source: JsonObject, key: string): string {
  const value = source[key];
  if (typeof value !== 'string') throw new Error(`${key} is not text`);
  return value;
}
