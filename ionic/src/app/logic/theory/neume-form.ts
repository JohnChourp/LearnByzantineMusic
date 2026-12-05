import type { Neume } from './neume';

/**
 * How a theory page lays signs out, ported from the native `NeumeAlign`, `NeumeGlyph` and `NeumeForm`
 * (`summary_theory/ui/LeapingAscent.kt`, ClickUp 1amndjntq9b): each glyph is drawn at its size, anchored and nudged
 * exactly as the original ImageView's size, gravity and translation. Sizes and offsets are px (1 dp).
 */
export type NeumeAlign = 'CENTER' | 'TOP_CENTER' | 'TOP_START' | 'TOP_END' | 'BOTTOM_CENTER';

export interface NeumeGlyph {
  readonly neume: Neume;
  readonly w: number;
  readonly h: number;
  readonly align: NeumeAlign;
  readonly dx: number;
  readonly dy: number;
}

/** A stack of glyphs inside a box [frameHeight] px tall. */
export interface NeumeForm {
  readonly frameHeight: number;
  readonly glyphs: readonly NeumeGlyph[];
}

export function glyph(neume: Neume, w: number, h: number, align: NeumeAlign = 'CENTER', dx = 0, dy = 0): NeumeGlyph {
  return { neume, w, h, align, dx, dy };
}

export function form(frameHeight: number, ...glyphs: NeumeGlyph[]): NeumeForm {
  return { frameHeight, glyphs };
}
