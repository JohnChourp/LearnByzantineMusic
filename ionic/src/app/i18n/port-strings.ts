import type { Translation } from '@jsverse/transloco';

/**
 * Texts the port needs and the native app has no resource for, by language. Every key starts with `port_`, so it
 * can never be a native one (`strings.spec.ts`). They go once the port is done.
 */
export const PORT_STRINGS: Readonly<Record<'el' | 'en', Translation>> = {
  el: {
    // A screen of a later subtask of ClickUp 1amndjntq93: its tile is shown, and says so (subtask 07).
    port_coming_soon: 'Σύντομα',
  },
  en: {
    port_coming_soon: 'Coming soon',
  },
};
