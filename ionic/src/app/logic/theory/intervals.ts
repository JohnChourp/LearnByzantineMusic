import { type Composition, STEPWISE_DESCENTS } from './climbing-compositions';
import { NEUMES, type Neume } from './neume';
import { type NeumeAlign, type NeumeForm, type NeumeGlyph, form, glyph } from './neume-form';

/**
 * «Ανιόντες» and «Κατιόντες», ported from the native `AscentCharacter`, `DescentCharacter`, `LeapingAscent` and
 * `LeapingDescent` (`summary_theory/ui`, ClickUp 1amndjntq9b): the simple quantity characters with how many φωνές each
 * moves the voice, and every way a leap of more φωνές is written. The placement of a leap's glyphs is part of what it
 * means (+4 and +5 use the same signs, the υψηλή right or left), so sizes and offsets are kept exactly.
 */
export type Direction = 'UP' | 'DOWN';

export interface IntervalCharacter {
  readonly neume: Neume;
  /** How many φωνές it moves the voice, always ≥ 0; the page shows the sign of its direction. */
  readonly voices: number;
  /** The string key of its one-line definition, if the page gives one. */
  readonly definition: string | null;
  /** The size its row draws the sign at, before the row's ×2. */
  readonly width: number;
  readonly height: number;
}

/** A leap of [voices] φωνές and each authored way of writing it. */
export interface Leap {
  readonly voices: number;
  readonly forms: readonly NeumeForm[];
}

function character(neume: Neume, definition: string | null = null, rowHeight?: number): IntervalCharacter {
  const spec: { voices?: number; width: number; height: number } = NEUMES[neume];
  if (spec.voices === undefined) throw new Error(`${neume} has no φωνές in the sign table`);
  return { neume, voices: Math.abs(spec.voices), definition, width: spec.width, height: rowHeight ?? spec.height };
}

/** Ίσον → Ολίγον → Πεταστή → Κεντήματα → Κέντημα → Υψηλή. */
export const ASCENT_CHARACTERS: readonly IntervalCharacter[] = [
  character('ISON'),
  // The original simple Ολίγον row drew it 8 tall, a thin, flat mark; the leaps keep the table's 18.
  character('OLIGON', null, 8),
  character('PETASTI', 'flyer_definition'),
  character('KENTIMATA', 'embroideries_definition'),
  character('KENTIMA'),
  character('YPSILI'),
];

/** Απόστροφος → Ελαφρόν → Υπορροή → Χαμηλή. */
export const DESCENT_CHARACTERS: readonly IntervalCharacter[] = [
  character('APOSTROPHOS'),
  character('ELAFRON'),
  character('YPORROI', 'yporroi_definition'),
  character('CHAMILI'),
];

/* ---- Leaping ascents (`layout_ascents.xml`) ---- */

const oligon = (dy = 0, align: NeumeAlign = 'CENTER', dx = 0): NeumeGlyph => glyph('OLIGON', 70, 18, align, dx, dy);
const flyer = (dy = 0): NeumeGlyph => glyph('PETASTI', 62, 23, 'CENTER', 0, dy);
const embroidery = (o: { w?: number; h?: number; align?: NeumeAlign; dx?: number; dy?: number } = {}): NeumeGlyph =>
  glyph('KENTIMA', o.w ?? 15, o.h ?? 18, o.align ?? 'CENTER', o.dx ?? 0, o.dy ?? 0);
const embroideries = (o: { dx?: number; dy?: number } = {}): NeumeGlyph =>
  glyph('KENTIMATA', 25, 18, 'TOP_CENTER', o.dx ?? 0, o.dy ?? 0);
const high = (o: { h?: number; dx?: number; dy?: number } = {}): NeumeGlyph =>
  glyph('YPSILI', 42, o.h ?? 36, 'TOP_CENTER', o.dx ?? 0, o.dy ?? 0);

/** +2 … +15, each with its authored forms. */
export const LEAPING_ASCENTS: readonly Leap[] = [
  {
    voices: 2,
    forms: [
      form(18, oligon(), embroidery({ dx: 45 })),
      form(36, oligon(), embroidery({ h: 11, dx: 15, dy: 11 })),
      form(36, flyer(7), oligon(0, 'TOP_CENTER', -1)),
    ],
  },
  {
    voices: 3,
    forms: [
      form(36, oligon(5), embroidery({ align: 'TOP_CENTER' })),
      form(54, flyer(), embroidery({ align: 'TOP_CENTER', dx: -1 })),
    ],
  },
  {
    voices: 4,
    forms: [form(72, oligon(5), high({ dx: 22 })), form(90, flyer(2), high({ dx: 22 }))],
  },
  {
    voices: 5,
    forms: [form(90, oligon(), high({ dx: -20, dy: 3 })), form(90, flyer(3), high({ dx: -15 }))],
  },
  {
    voices: 6,
    forms: [
      form(90, oligon(), embroidery({ align: 'TOP_CENTER', dy: 23 }), high({ dx: 22, dy: 3 })),
      form(90, flyer(2), embroidery({ align: 'TOP_CENTER', dy: 20 }), high({ dx: 22 })),
    ],
  },
  {
    voices: 7,
    forms: [
      form(90, high({ h: 23, dy: 3 }), embroidery({ h: 15, dy: -11 }), oligon()),
      form(90, high({ h: 23, dy: 3 }), embroidery({ h: 15, dy: -11 }), flyer(2)),
    ],
  },
  {
    voices: 8,
    forms: [
      form(90, oligon(), high({ dx: -20, dy: 3 }), high({ dx: 22, dy: 3 })),
      form(90, flyer(2), high({ dx: -20 }), high({ dx: 22 })),
    ],
  },
  {
    voices: 9,
    forms: [
      form(90, oligon(), high({ h: 23, dx: -20, dy: 3 }), embroideries({ dx: -20, dy: 25 }), high({ dx: 22, dy: 3 })),
      form(90, flyer(2), high({ h: 23, dx: -20 }), embroideries({ dx: -20, dy: 22 }), high({ dx: 22 })),
    ],
  },
  {
    voices: 10,
    forms: [
      form(
        90,
        oligon(),
        high({ h: 23, dx: -20, dy: 3 }),
        embroidery({ h: 11, align: 'TOP_CENTER', dx: -20, dy: 28 }),
        high({ dx: 22, dy: 3 }),
      ),
      form(
        90,
        flyer(2),
        high({ h: 23, dx: -20 }),
        embroidery({ h: 11, align: 'TOP_CENTER', dx: -20, dy: 24 }),
        high({ dx: 22 }),
      ),
    ],
  },
  {
    voices: 11,
    forms: [
      form(
        90,
        oligon(),
        high({ dx: -20, dy: 3 }),
        embroidery({ h: 11, align: 'TOP_CENTER', dx: 20, dy: 28 }),
        high({ h: 23, dx: 20, dy: 3 }),
      ),
      form(
        90,
        flyer(2),
        high({ dx: -20 }),
        embroidery({ h: 11, align: 'TOP_CENTER', dx: 20, dy: 25 }),
        high({ h: 23, dx: 20 }),
      ),
    ],
  },
  {
    voices: 12,
    forms: [
      form(90, oligon(), high({ dx: -20, dy: 3 }), high({ dy: 3 }), high({ dx: 22, dy: 3 })),
      form(90, flyer(2), high({ dx: -20 }), high(), high({ dx: 22 })),
    ],
  },
  {
    voices: 13,
    forms: [
      form(
        90,
        oligon(),
        high({ dx: -20, dy: 3 }),
        high({ h: 23, dy: 3 }),
        embroideries({ dy: 25 }),
        high({ dx: 25, dy: 3 }),
      ),
      form(90, flyer(2), high({ dx: -20 }), high({ h: 23 }), embroideries({ dy: 22 }), high({ dx: 25 })),
    ],
  },
  {
    voices: 14,
    // The κέντημα stands before the second υψηλή, and the three υψηλές are level (§ 19, p. 37; ClickUp 1amndjnwyc0).
    forms: [
      form(
        90,
        oligon(),
        high({ dx: -28, dy: 3 }),
        embroidery({ w: 12, h: 14, dx: -13, dy: -12 }),
        high({ dx: 7, dy: 3 }),
        high({ dx: 29, dy: 3 }),
      ),
      form(
        90,
        flyer(2),
        high({ dx: -28 }),
        embroidery({ w: 12, h: 14, dx: -13, dy: -14 }),
        high({ dx: 7 }),
        high({ dx: 29 }),
      ),
    ],
  },
  {
    voices: 15,
    // Over the ολίγον, the +13 with a κέντημα at its end; over the πεταστή, the +14 with an ολίγον between, which counts
    // there (§ 19, p. 37; ClickUp 1amndjnwyc0). Only in this app.
    forms: [
      form(
        90,
        oligon(),
        high({ dx: -20, dy: 3 }),
        high({ h: 23, dy: 3 }),
        embroideries({ dy: 25 }),
        high({ dx: 25, dy: 3 }),
        embroidery({ dx: 45, dy: 2 }),
      ),
      form(
        90,
        flyer(17),
        oligon(),
        high({ dx: -28, dy: 3 }),
        embroidery({ w: 12, h: 14, dx: -13, dy: -12 }),
        high({ dx: 7, dy: 3 }),
        high({ dx: 29, dy: 3 }),
      ),
    ],
  },
];

/* ---- Leaping descents (`layout_descents.xml`): one form each ---- */

const apostrophe = (dy = 0): NeumeGlyph => glyph('APOSTROPHOS', 30, 18, 'CENTER', 0, dy);
const slight = (dx = 0, dy = 0): NeumeGlyph => glyph('ELAFRON', 52, 18, 'CENTER', dx, dy);
const slightApostrophe = (dx = 0, dy = 0): NeumeGlyph => glyph('ELAFRON_APOSTROPHOS', 42, 22, 'CENTER', dx, dy);
const low = (align: NeumeAlign = 'CENTER', dy = 0): NeumeGlyph => glyph('CHAMILI', 58, 36, align, 0, dy);
/** The smaller χαμηλή (44 × 27) the deep descents stack two or three of. */
const lowSmall = (align: NeumeAlign = 'CENTER', dy = 0): NeumeGlyph => glyph('CHAMILI', 44, 27, align, 0, dy);
const lowPair = (): NeumeGlyph[] => [lowSmall('TOP_CENTER', 10), lowSmall()];
const lowThree = (): NeumeGlyph[] => [10, 31, 52].map((dy) => lowSmall('TOP_CENTER', dy));

/** −2 … −15; the last three only in this app (§ 19, p. 37; ClickUp 1amndjnwyc1). */
export const LEAPING_DESCENTS: readonly Leap[] = [
  { voices: 2, forms: [form(18, slight())] },
  { voices: 3, forms: [form(22, slightApostrophe())] },
  { voices: 4, forms: [form(36, low())] },
  // The απόστροφος stands to the right of the χαμηλή, not under it as in −9 (§ 19, p. 37; ClickUp 1amndjnwyc1).
  {
    voices: 5,
    forms: [form(36, glyph('CHAMILI', 58, 36, 'CENTER', -16), glyph('APOSTROPHOS', 30, 18, 'CENTER', 32, 9))],
  },
  { voices: 6, forms: [form(90, slight(2), low('TOP_CENTER', 5))] },
  { voices: 7, forms: [form(90, slightApostrophe(2), low('TOP_CENTER', 5))] },
  { voices: 8, forms: [form(90, ...lowPair())] },
  { voices: 9, forms: [form(90, ...lowPair(), apostrophe(20))] },
  { voices: 10, forms: [form(90, ...lowPair(), slight(0, 20))] },
  { voices: 11, forms: [form(90, ...lowPair(), slightApostrophe(0, 20))] },
  { voices: 12, forms: [form(90, ...lowPair(), lowSmall('CENTER', 21))] },
  { voices: 13, forms: [form(108, ...lowThree(), apostrophe(32))] },
  { voices: 14, forms: [form(108, ...lowThree(), slight(0, 32))] },
  { voices: 15, forms: [form(108, ...lowThree(), slightApostrophe(0, 33))] },
];

const NUMBER_WORDS = [
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
] as const;

/** The string key of «+N φωνές» (0 «0 φωνή») or «-N φωνές», as the native `voicesLabelRes` / `minusVoicesLabelRes`. */
export function voicesLabelKey(direction: Direction, voices: number): string {
  if (direction === 'UP' && voices === 0) return 'zero_voice';
  const word = NUMBER_WORDS[voices - 1];
  if (!word) throw new Error(`No label for ${direction} ${voices}`);
  return `${direction === 'UP' ? 'add' : 'minus'}_${word}_voice`;
}

/** The base a leaping ascent is written on: the emphatic Πεταστή, else the plain Ολίγον. */
export function formBase(f: NeumeForm): Neume {
  return f.glyphs.some((g) => g.neume === 'PETASTI') ? 'PETASTI' : 'OLIGON';
}

/** What a direction's page shows: its characters, which is picked first, its leaps and its string keys. */
export interface IntervalLesson {
  readonly direction: Direction;
  /** The prefix of the page's own string keys (`ascents_…`, `descents_…`). */
  readonly prefix: 'ascents' | 'descents';
  readonly icon: string;
  readonly leapsTitle: string;
  readonly leapLabel: string;
  readonly characters: readonly IntervalCharacter[];
  readonly firstPicked: Neume;
  readonly leaps: readonly Leap[];
  /** The leap the meter is full at. */
  readonly leapMax: number;
  /** «Συνεχείς καταβάσεις»: the falls of one φωνή after the other. Empty going up. */
  readonly stepwise: readonly Composition[];
}

export const INTERVAL_LESSONS: Readonly<Record<Direction, IntervalLesson>> = {
  UP: {
    direction: 'UP',
    prefix: 'ascents',
    icon: 'md-trending-up',
    leapsTitle: 'transcendent_ascents',
    leapLabel: 'cd_leaping_neume',
    characters: ASCENT_CHARACTERS,
    firstPicked: 'OLIGON',
    leaps: LEAPING_ASCENTS,
    leapMax: 15,
    stepwise: [],
  },
  DOWN: {
    direction: 'DOWN',
    prefix: 'descents',
    icon: 'md-trending-down',
    leapsTitle: 'transcendent_descents',
    leapLabel: 'cd_leaping_descent',
    characters: DESCENT_CHARACTERS,
    firstPicked: 'APOSTROPHOS',
    leaps: LEAPING_DESCENTS,
    leapMax: 15,
    stepwise: STEPWISE_DESCENTS,
  },
};

/** The lesson of a route's `direction`; anything else is a bug in the routes, so it throws. */
export function intervalLesson(direction: unknown): IntervalLesson {
  if (direction !== 'UP' && direction !== 'DOWN')
    throw new Error(`No interval lesson for direction ${String(direction)}`);
  return INTERVAL_LESSONS[direction];
}

/** The largest move among a direction's simple characters: the top rung of its ladder. */
export function maxVoices(characters: readonly IntervalCharacter[]): number {
  return Math.max(...characters.map((c) => c.voices));
}
