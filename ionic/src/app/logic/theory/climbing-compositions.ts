import { type RhythmNote, rhythmNote } from '../music/rhythm-mapper';
import { timeSign } from '../music/time-sign';

import type { Neume } from './neume';
import { type NeumeAlign, type NeumeForm, type NeumeGlyph, form, glyph } from './neume-form';

/**
 * «Συνθέσεις ανάβασης», ported from the native `ClimbingCompositions` (`lessons/ui/ClimbingComposition.kt`, ClickUp
 * 1amndjntq9b): how one written character is read as simpler neumes, and how the γοργόν and δίγοργον change its speed.
 * As in the leaps, where a glyph sits is part of what it means (κεντήματα above or below the Ολίγον are two
 * characters), so sizes, anchors and offsets are kept exactly as `climbing_compositions.xml`. Only the δίγοργον has its
 * own: its picture is taller here, with the 3 of the 1881 Committee under the sign (§ 23, p. 39; ClickUp 1amndjnwyca).
 */
export type Emphasis = 'NONE' | 'GORGON' | 'DIGORGON';

export interface ClimbingLegendItem {
  readonly neume: Neume;
  /** The string key of what it does here. */
  readonly meaning: string;
}

/** The written character(s), the simpler neumes they are read as, and the reading. */
export interface Composition {
  readonly combined: readonly NeumeForm[];
  readonly parts: readonly NeumeForm[];
  readonly reading: string;
  readonly emphasis: Emphasis;
}

type At = { align?: NeumeAlign; dx?: number; dy?: number };
const at = (neume: Neume, w: number, h: number, fallback: NeumeAlign, o: At): NeumeGlyph =>
  glyph(neume, w, h, o.align ?? fallback, o.dx ?? 0, o.dy ?? 0);

const oligon = (o: At = {}): NeumeGlyph => at('OLIGON', 70, 18, 'CENTER', o);
const ison = (o: At & { w?: number; h?: number } = {}): NeumeGlyph => at('ISON', o.w ?? 62, o.h ?? 18, 'CENTER', o);
const apostrophe = (o: At = {}): NeumeGlyph => at('APOSTROPHOS', 30, 18, 'CENTER', o);
const embroideries = (o: At & { w?: number } = {}): NeumeGlyph => at('KENTIMATA', o.w ?? 30, 18, 'CENTER', o);
const underflow = (o: At = {}): NeumeGlyph => at('YPORROI', 19, 18, 'CENTER', o);
const gorgo = (o: At = {}): NeumeGlyph => at('GORGON', 18, 9, 'TOP_CENTER', o);
const digorgo = (o: At = {}): NeumeGlyph => at('DIGORGON', 19, 22, 'TOP_CENTER', o);
const dot = (o: At = {}): NeumeGlyph => at('APLI', 9, 6, 'BOTTOM_CENTER', o);
const fraction = (o: At = {}): NeumeGlyph => at('KLASMA', 23, 18, 'TOP_CENTER', o);

const composition = (
  combined: NeumeForm[],
  parts: NeumeForm[],
  reading: string,
  emphasis: Emphasis = 'NONE',
): Composition => ({ combined, parts, reading, emphasis });

/** «Τα σύμβολα με μια ματιά», in the legend's order. */
export const CLIMBING_LEGEND: readonly ClimbingLegendItem[] = [
  { neume: 'OLIGON', meaning: 'climbing_legend_oligon' },
  { neume: 'ISON', meaning: 'climbing_legend_ison' },
  { neume: 'APOSTROPHOS', meaning: 'climbing_legend_apostrophe' },
  { neume: 'KENTIMATA', meaning: 'climbing_legend_embroideries' },
  { neume: 'YPORROI', meaning: 'climbing_legend_underflow' },
  { neume: 'GORGON', meaning: 'climbing_legend_gorgo' },
  { neume: 'DIGORGON', meaning: 'climbing_legend_digorgo' },
  { neume: 'APLI', meaning: 'climbing_legend_simple_dot' },
  { neume: 'KLASMA', meaning: 'climbing_legend_fraction' },
];

/** The base compositions, with no timing accent. */
export const SIMPLE_COMPOSITIONS: readonly Composition[] = [
  // Ολίγον with κεντήματα above ⇒ Ολίγον · Κεντήματα
  composition(
    [form(36, oligon(), embroideries({ w: 25, align: 'TOP_CENTER', dy: -2 }))],
    [form(18, oligon()), form(18, embroideries())],
    'climbing_reading_simple_1',
  ),
  // Ολίγον with κεντήματα below-right ⇒ Κεντήματα · Ολίγον
  composition(
    [form(36, oligon(), embroideries({ w: 25, align: 'TOP_END', dx: -4, dy: 20 }))],
    [form(18, embroideries()), form(18, oligon())],
    'climbing_reading_simple_2',
  ),
  // Ολίγον with απόστροφος and κεντήματα ⇒ Απόστροφος · Κεντήματα
  composition(
    [
      form(
        54,
        oligon(),
        apostrophe({ align: 'TOP_START', dy: 4 }),
        embroideries({ w: 25, align: 'TOP_END', dx: -5, dy: 6 }),
      ),
    ],
    [form(18, apostrophe()), form(18, embroideries())],
    'climbing_reading_simple_3',
  ),
  // Ολίγον with ίσον and κεντήματα ⇒ Ίσον · Κεντήματα
  composition(
    [
      form(
        54,
        oligon(),
        ison({ w: 36, h: 20, align: 'TOP_START', dy: 6 }),
        embroideries({ w: 25, align: 'TOP_END', dx: -5, dy: 6 }),
      ),
    ],
    [form(18, ison()), form(18, embroideries())],
    'climbing_reading_simple_4',
  ),
  // Υπορροή with απλή ⇒ Απόστροφος · (Απόστροφος με κλάσμα)
  composition(
    [form(36, underflow(), dot({ dx: -3 }))],
    [form(18, apostrophe()), form(36, apostrophe(), fraction({ dx: -3, dy: -4 }))],
    'climbing_reading_simple_5',
  ),
];

const embroideriesWithGorgo = (): NeumeForm => form(36, embroideries(), gorgo({ dx: 2, dy: 27 }));

/** The same compositions with a γοργόν (½ χρόνος, double speed). */
export const GORGO_COMPOSITIONS: readonly Composition[] = [
  composition(
    [form(54, oligon(), embroideries({ w: 25, align: 'TOP_CENTER', dy: 7 }), gorgo({ dx: 1 }))],
    [form(18, oligon()), embroideriesWithGorgo()],
    'climbing_reading_gorgo_1',
    'GORGON',
  ),
  composition(
    [form(54, oligon(), embroideries({ w: 25, align: 'TOP_END', dx: -4, dy: 28 }), gorgo({ dx: 5, dy: 8 }))],
    [embroideriesWithGorgo(), form(18, oligon())],
    'climbing_reading_gorgo_2',
    'GORGON',
  ),
  composition(
    [
      form(
        72,
        oligon(),
        ison({ w: 40, align: 'TOP_START', dy: 15 }),
        embroideries({ w: 25, align: 'TOP_END', dx: -5, dy: 15 }),
        gorgo({ dx: 21, dy: 6 }),
      ),
    ],
    [form(18, ison({ dy: -4 })), embroideriesWithGorgo()],
    'climbing_reading_gorgo_3',
    'GORGON',
  ),
  composition(
    [
      form(
        72,
        oligon(),
        apostrophe({ align: 'TOP_CENTER', dx: -18, dy: 13 }),
        embroideries({ w: 25, align: 'TOP_END', dx: -5, dy: 15 }),
        gorgo({ dx: 21, dy: 6 }),
      ),
    ],
    [form(18, apostrophe()), embroideriesWithGorgo()],
    'climbing_reading_gorgo_4',
    'GORGON',
  ),
  composition(
    [form(54, underflow(), gorgo({ dx: 5, dy: 5 }))],
    [form(54, apostrophe(), gorgo({ dx: -1, dy: 5 })), form(18, apostrophe())],
    'climbing_reading_gorgo_5',
    'GORGON',
  ),
];

/** The δίγοργον (⅓ χρόνου each, triple speed), written as two characters. */
export const DIGORGO_COMPOSITIONS: readonly Composition[] = [
  composition(
    [
      form(18, ison({ dy: -4 })),
      form(54, oligon(), embroideries({ w: 25, align: 'TOP_END', dx: -4, dy: 28 }), digorgo({ dx: 12, dy: -3 })),
    ],
    [form(18, ison({ dy: -4 })), form(54, embroideries(), digorgo({ dx: 2, dy: -6 })), form(18, oligon())],
    'climbing_reading_digorgo_1',
    'DIGORGON',
  ),
];

/**
 * The δίγοργον example as sung, for the time rules: ίσον, κεντήματα with the plain δίγοργον, ολίγον, so ⅓ each. The
 * «Ο χρόνος της σύνθεσης» strip prints what the rules make of it.
 */
export const DIGORGO_RHYTHM: readonly RhythmNote[] = [rhythmNote(), rhythmNote([timeSign('DIGORGON')]), rhythmNote()];

/** The strip's «Σύνθετο» row: the ίσον, then κεντήματα + ολίγον written as one character. */
export const DIGORGO_TIMING_COMBINED: readonly string[] = ['time_1_by_3', 'time_2_by_3'];

/** The strip's «Ανάλυση» row: one value per note of [DIGORGO_RHYTHM]. */
export const DIGORGO_TIMING_PARTS: readonly string[] = ['time_1_by_3', 'time_1_by_3', 'time_1_by_3'];

export const ALL_COMPOSITIONS: readonly Composition[] = [
  ...SIMPLE_COMPOSITIONS,
  ...GORGO_COMPOSITIONS,
  ...DIGORGO_COMPOSITIONS,
];

/** A tile of «Συνθέσεις ανάβασης»: its widest glyph and 32 more, within 80 … 134, always 82 tall. */
export function climbingTileWidth(f: NeumeForm): number {
  return Math.min(134, Math.max(80, Math.max(...f.glyphs.map((g) => g.w)) + 32));
}
