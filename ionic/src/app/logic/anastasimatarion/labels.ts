import { MODES, modeFromKey } from '../music/mode';
import { modeNameKey } from '../music/mode-resources';
import { kotlinTrim } from '../text/kotlin-text';

/**
 * Catalog keys → string keys, ported from the native `AnastasimatarionLabels.kt` (ClickUp 1amndjntq9d). Every key in
 * the catalog has an entry here (`anastasimatarion-catalog.spec.ts`); an unknown one reads «Αναστασιματάριο».
 */

/** The mode keys in the order of the liturgical cycle, so the index is the calendar's tone index. */
export const MODE_ORDER: readonly string[] = MODES.map((mode) => mode.key);

const FALLBACK = 'anastasimatarion_title';

export const SERVICE_NAMES: Readonly<Record<string, string>> = {
  vespers: 'anastasimatarion_service_vespers',
  orthros: 'anastasimatarion_service_orthros',
  liturgy: 'anastasimatarion_service_liturgy',
};

export const GROUP_NAMES: Readonly<Record<string, string>> = {
  kekragarion: 'anastasimatarion_group_kekragarion',
  stichera_anastasima: 'anastasimatarion_group_stichera_anastasima',
  anatolika: 'anastasimatarion_group_anatolika',
  dogmatikon: 'anastasimatarion_group_dogmatikon',
  aposticha: 'anastasimatarion_group_aposticha',
  apolytikion: 'anastasimatarion_group_apolytikion',
  kathismata: 'anastasimatarion_group_kathismata',
  ypakoe: 'anastasimatarion_group_ypakoe',
  anavathmoi: 'anastasimatarion_group_anavathmoi',
  prokeimenon: 'anastasimatarion_group_prokeimenon',
  heirmoi: 'anastasimatarion_group_heirmoi',
  kontakion: 'anastasimatarion_group_kontakion',
  ainoi_anastasima: 'anastasimatarion_group_ainoi_anastasima',
  ainoi_anatolika: 'anastasimatarion_group_ainoi_anatolika',
  makarismoi: 'anastasimatarion_group_makarismoi',
};

export function modeName(key: string): string {
  const mode = modeFromKey(key);
  return mode === null ? FALLBACK : modeNameKey(mode);
}

export function serviceName(key: string): string {
  return Object.hasOwn(SERVICE_NAMES, key) ? SERVICE_NAMES[key] : FALLBACK;
}

export function groupName(key: string): string {
  return Object.hasOwn(GROUP_NAMES, key) ? GROUP_NAMES[key] : FALLBACK;
}

/** [key] formatted with [argument] when both exist; [argument] alone when there is no key. */
export interface NoteLabel {
  readonly key: string | null;
  readonly argument: string | null;
}

const ODE = 'Ωδή ';

/** The catalog's Greek notes («Θεοτοκίο», «Ψαλμός 140», «Ωδή α΄») as a string key and its argument. */
export function noteLabel(note: string): NoteLabel {
  if (note === 'Θεοτοκίο') return { key: 'anastasimatarion_note_theotokion', argument: null };
  if (note === 'Ψαλμός 140') return { key: 'anastasimatarion_note_psalm140', argument: null };
  if (note.startsWith(ODE)) return { key: 'anastasimatarion_note_ode', argument: kotlinTrim(note.slice(ODE.length)) };
  return { key: null, argument: note };
}
