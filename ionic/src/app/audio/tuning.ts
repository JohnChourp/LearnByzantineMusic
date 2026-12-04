/**
 * The tuning every pitch in the app is built on, ported unchanged from the native `ByzantineTuning`:
 * Νη is 220 Hz and the octave has 72 μόρια, so `f = 220 · 2^(m/72)`.
 */
export const NI_BASE_HZ = 220;
export const MORIA_PER_OCTAVE = 72;
export const CENTS_PER_OCTAVE = 1200;

export function ratioForMoria(moria: number): number {
  return 2 ** (moria / MORIA_PER_OCTAVE);
}

export function frequencyHz(moriaFromNi: number): number {
  return NI_BASE_HZ * ratioForMoria(moriaFromNi);
}

/** Kotlin's `log2` is `ln(x) / ln 2`, not a correctly rounded `log2`: the same here, so a pitch on the edge of a tolerance falls the same side. */
export function moriaFromNi(frequency: number): number {
  return MORIA_PER_OCTAVE * (Math.log(frequency / NI_BASE_HZ) / Math.LN2);
}

export function moriaToCents(moria: number): number {
  return moria * (CENTS_PER_OCTAVE / MORIA_PER_OCTAVE);
}
