import type { Translation } from '@jsverse/transloco';

/**
 * Texts the port needs and the native app has no resource for, by language. Every key starts with `port_`, so it
 * can never be a native one (`strings.spec.ts`). They go once the port is done.
 */
export const PORT_STRINGS: Readonly<Record<'el' | 'en', Translation>> = {
  el: {
    // A screen of a later subtask of ClickUp 1amndjntq93: its tile is shown, and says so (subtask 07).
    port_coming_soon: 'Σύντομα',
    // «Σημειώσεις»: the native app crashes where the database cannot be read or written (ClickUp 1amndjntq9e).
    port_notes_load_failed: 'Οι σημειώσεις δεν διαβάστηκαν. Κλείσε τη σελίδα και άνοιξέ την ξανά.',
    port_notes_change_failed: 'Η αλλαγή δεν αποθηκεύτηκε. Δοκίμασε ξανά.',
  },
  en: {
    port_coming_soon: 'Coming soon',
    port_notes_load_failed: 'The notes could not be read. Close the page and open it again.',
    port_notes_change_failed: 'The change was not saved. Try again.',
  },
};
