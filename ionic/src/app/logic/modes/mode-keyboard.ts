/**
 * The «Πληκτρολόγιο» view of the «8 Ήχοι» ladder (ClickUp 869f4tqcn): one octave of the same three-octave ladder at a
 * time, as full-width keys whose spacing is the μόρια of each interval. Pure geometry, everything top → bottom like
 * the ladder; the page plays the keys with the ladder's own frequencies, so both views sound the same.
 */

/** px per μόριο between the centres of two keys: an octave of 72 μόρια is about 430 px, which a phone holds. */
export const KEY_PX_PER_MORIA = 6;
/** The least distance between two key centres, so every key stays big enough to hit without aiming. */
export const KEY_MIN_GAP_PX = 44;
/** The room above the top key's centre and below the bottom one's: half a key's height. */
export const KEY_END_PX = 30;

/** The column beside the keys that holds the μόρια: a touch there plays nothing, as no key is drawn under it. */
export const KEY_GAP_COLUMN_PX = 56;

/** One octave of the ladder: the indices of its top and bottom φθόγγος, both included. */
export interface KeyboardOctave {
  readonly from: number;
  readonly to: number;
}

/**
 * The ladder's octaves, top → bottom, between each two of [ends] that follow each other; none with fewer than two. The
 * ends are the φθόγγος the scale is built from, where the ladder itself starts and ends, not the base the keys mark:
 * between two of those the lowest and the highest φθόγγοι of the ladder would have no key.
 */
export function keyboardOctaves(ends: ReadonlySet<number>): KeyboardOctave[] {
  const sorted = [...ends].sort((a, b) => a - b);
  return sorted.slice(1).map((to, i) => ({ from: sorted[i], to }));
}

/** The octave shown first: the middle one, which holds Νη of the voice's own range. */
export function defaultOctave(count: number): number {
  return Math.max(0, Math.floor((count - 1) / 2));
}

/** The centre of each key, top → bottom, from the μόρια of the intervals between them. */
export function keyCentres(intervalsTopToBottom: readonly number[]): number[] {
  let y = KEY_END_PX;
  return [y, ...intervalsTopToBottom.map((moria) => (y += Math.max(KEY_MIN_GAP_PX, moria * KEY_PX_PER_MORIA)))];
}

/** The keyboard's height: the last centre and the room below it. */
export function keyboardHeight(centres: readonly number[]): number {
  return centres.length === 0 ? 0 : centres[centres.length - 1] + KEY_END_PX;
}

/**
 * Each key's band, top → bottom: from halfway to the key above to halfway to the key below, the end keys out to the
 * edges. The bands touch, so the key drawn under a finger is the one [indexForY] reports there.
 */
export function keyBands(centres: readonly number[]): { top: number; height: number }[] {
  const height = keyboardHeight(centres);
  return centres.map((centre, i) => {
    const top = i === 0 ? 0 : (centres[i - 1] + centre) / 2;
    const bottom = i === centres.length - 1 ? height : (centre + centres[i + 1]) / 2;
    return { top, height: bottom - top };
  });
}

/** Where each interval's μόρια are written: on the line between its two keys. */
/** Whether a touch [x] px from the keyboard's left edge, of [width], is on the keys rather than beside them. */
export function onKeys(x: number, width: number): boolean {
  return x >= 0 && x <= width - KEY_GAP_COLUMN_PX;
}

export function gapLabelTops(centres: readonly number[]): number[] {
  return centres.slice(1).map((centre, i) => (centres[i] + centre) / 2);
}

/** The two views of the «8 Ήχοι» ladder the scale card offers, in its order. */
export type ScaleView = 'ladder' | 'keyboard';

export const SCALE_VIEW_OPTIONS: readonly { readonly view: ScaleView; readonly label: string }[] = [
  { view: 'ladder', label: 'eight_modes_view_ladder' },
  { view: 'keyboard', label: 'eight_modes_view_keyboard' },
];
