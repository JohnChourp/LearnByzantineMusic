/**
 * What the «8 Ήχοι» page shows by itself when it opens, ported from the native `modes/EightModesFirstRun` (ClickUp
 * 1amndjntq9b): first the offer of «Βρες τη φωνή σου», then a four-step tour, each once, ever. Both flags are set
 * however they end. A page that opens already busy (sounding the ison or listening) shows neither and marks nothing.
 */
export type FirstRunShow = 'VOICE_TEST_OFFER' | 'TOUR' | 'NOTHING';

export function nextFirstRun(voiceTestOffered: boolean, tourShown: boolean, startsBusy = false): FirstRunShow {
  if (startsBusy) return 'NOTHING';
  if (!voiceTestOffered) return 'VOICE_TEST_OFFER';
  if (!tourShown) return 'TOUR';
  return 'NOTHING';
}

/** The places the tour points at, in order, each with its title and text; «Χρόα» is the Ionic app's (1amndjnu38p). */
export const TOUR_STOPS = [
  { key: 'mode', title: 'eight_modes_tour_mode_title', text: 'eight_modes_tour_mode_text' },
  { key: 'diagram', title: 'eight_modes_tour_diagram_title', text: 'eight_modes_tour_diagram_text' },
  { key: 'chroa', title: 'eight_modes_tour_chroa_title', text: 'eight_modes_tour_chroa_text' },
  { key: 'ison', title: 'eight_modes_tour_ison_title', text: 'eight_modes_tour_ison_text' },
  { key: 'mirror', title: 'eight_modes_tour_mirror_title', text: 'eight_modes_tour_mirror_text' },
] as const;

export type TourStopKey = (typeof TOUR_STOPS)[number]['key'];
