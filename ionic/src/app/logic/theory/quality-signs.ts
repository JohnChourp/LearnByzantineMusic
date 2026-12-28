import type { Neume } from './neume';
import { type NeumeAlign, type NeumeForm, type NeumeGlyph, form as f, glyph } from './neume-form';

/**
 * The «Ποιότητος» page's model, ported from the native `summary_theory/ui/QualitySigns.kt` (ClickUp 1amndjntq9b): the
 * quality signs and the worked examples that show what each does to a φθόγγος. First the six of the 1881 Committee, then
 * Συνεχές ελαφρόν and Υφέν (the paragraphs are in the native model). Each example is a small [NeumeForm], or a written
 * character and the simpler neumes it is read as, after an animated «=».
 */

/** A plain example, a recommended «do», or a «watch out». */
export type ExampleTone = 'NEUTRAL' | 'DO' | 'DONT';

export interface QualityExample {
  /** The written character(s). */
  readonly combined: readonly NeumeForm[];
  /** The simpler neumes it is read as, revealed after the «=»; empty when it is not a decomposition. */
  readonly parts: readonly NeumeForm[];
  /** The string key of the reading shown below. */
  readonly reading: string;
  readonly tone: ExampleTone;
}

/**
 * One quality sign: its card is titled with the [neume]'s name, [tag] says in one line what it changes, [glyph] is
 * drawn highlighted, then the [definitions], the [examples] and, for some, a static «watch out» picture. Every neume in
 * [highlight] is tinted crimson wherever it appears in the examples.
 */
export interface QualitySign {
  readonly neume: Neume;
  readonly tag: string;
  readonly glyph: NeumeForm;
  readonly highlight: ReadonlySet<Neume>;
  readonly definitions: readonly string[];
  readonly examples: readonly QualityExample[];
  readonly counter?: { readonly drawable: string; readonly text: string; readonly contentDescription: string };
}

/** A base neume of the page's legend, named and described by the sign table. */
export interface QualityLegendItem {
  readonly neume: Neume;
  readonly meaning: string;
}

function example(
  combined: NeumeForm[],
  reading: string,
  options: { parts?: NeumeForm[]; tone?: ExampleTone } = {},
): QualityExample {
  return { combined, parts: options.parts ?? [], reading, tone: options.tone ?? 'NEUTRAL' };
}

// The glyph atoms, at the sizes of the original styles scaled for a clean row.
const ison = (w = 60, h = 18, a: NeumeAlign = 'CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('ISON', w, h, a, dx, dy);
const oligon = (w = 64, a: NeumeAlign = 'CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('OLIGON', w, 18, a, dx, dy);
const apostrophe = (a: NeumeAlign = 'CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('APOSTROPHOS', 30, 18, a, dx, dy);
const gorgo = (a: NeumeAlign = 'TOP_CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('GORGON', 18, 9, a, dx, dy);
const embroidery = (w = 15, h = 12, a: NeumeAlign = 'TOP_CENTER', dx = 0, dy = 0): NeumeGlyph =>
  glyph('KENTIMA', w, h, a, dx, dy);
const embroideries = (w = 26, h = 16, a: NeumeAlign = 'TOP_CENTER', dx = 0, dy = 0): NeumeGlyph =>
  glyph('KENTIMATA', w, h, a, dx, dy);
const fraction = (a: NeumeAlign = 'BOTTOM_CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('KLASMA', 22, 16, a, dx, dy);
const doubleDots = (a: NeumeAlign = 'BOTTOM_CENTER', dx = 0, dy = 0): NeumeGlyph => glyph('DIPLI', 15, 12, a, dx, dy);
const yfen = (w = 44, h = 14, dx = 0): NeumeGlyph => glyph('YFEN', w, h, 'BOTTOM_CENTER', dx, 0);
/** A quality sign drawn beneath its note (54 × 14, hugging the bottom of the box). */
const under = (n: Neume, w = 54, h = 14, dx = 0): NeumeGlyph => glyph(n, w, h, 'BOTTOM_CENTER', dx, 0);

// The composite tiles used again and again.
const isonF = (): NeumeForm => f(18, ison());
const oligonF = (): NeumeForm => f(18, oligon());
const apostropheF = (): NeumeForm => f(18, apostrophe());
/** Απόστροφος with a γοργόν above it. */
const apGorgoF = (): NeumeForm => f(32, apostrophe('CENTER', 0, 5), gorgo('TOP_CENTER', -1, 2));
/** Κεντήματα with a παρεστιγμένο γοργόν above them, as in the original Ομαλόν diagram. */
const embPresentedGorgoF = (): NeumeForm =>
  f(34, embroideries(26, 16, 'CENTER', 0, 4), glyph('GORGON_DOT_LEFT', 21, 10, 'TOP_CENTER', 2, 0));
const continuousSlight = (): NeumeForm => f(18, glyph('SYNECHES_ELAFRON', 60, 16));

/** The base neumes a beginner needs to read the examples, shown once in the page's legend. */
export const QUALITY_LEGEND: readonly QualityLegendItem[] = [
  { neume: 'ISON', meaning: 'q_legend_ison' },
  { neume: 'OLIGON', meaning: 'q_legend_oligon' },
  { neume: 'APOSTROPHOS', meaning: 'q_legend_apostrophe' },
  { neume: 'GORGON', meaning: 'q_legend_gorgo' },
  { neume: 'KENTIMATA', meaning: 'q_legend_embroideries' },
  { neume: 'KENTIMA', meaning: 'q_legend_embroidery' },
  { neume: 'KLASMA', meaning: 'q_legend_fraction' },
  { neume: 'ELAFRON', meaning: 'q_legend_slight' },
  { neume: 'PETASTI', meaning: 'q_legend_flyer' },
  { neume: 'YPORROI', meaning: 'q_legend_underflow' },
  { neume: 'APLI', meaning: 'q_legend_simple_dot' },
  { neume: 'DIPLI', meaning: 'q_legend_double_dots' },
  { neume: 'TRIPLI', meaning: 'q_legend_triple_dots' },
];

export const QUALITY_SIGNS: readonly QualitySign[] = [
  // 1 — Βαρεία: a heavier accent on the next note; even against heavy, then the «watch out» before dots.
  {
    neume: 'VAREIA',
    tag: 'q_tag_heavy',
    glyph: f(50, glyph('VAREIA', 30, 44)),
    highlight: new Set<Neume>(['VAREIA', 'VAREIA_APLI', 'VAREIA_DIPLI', 'VAREIA_TRIPLI']),
    definitions: ['heavy_definition', 'heavy_example_definition'],
    examples: [
      example([isonF(), apGorgoF(), oligonF()], 'q_read_heavy_even'),
      example([f(50, glyph('VAREIA', 26, 40)), isonF(), apGorgoF(), oligonF()], 'q_read_heavy_with', { tone: 'DO' }),
      example(
        [
          f(50, glyph('VAREIA_APLI', 30, 42)),
          f(50, glyph('VAREIA_DIPLI', 40, 42)),
          f(50, glyph('VAREIA_TRIPLI', 52, 42)),
        ],
        'q_read_heavy_dots',
        { tone: 'DONT' },
      ),
    ],
  },

  // 2 — Ψηφιστόν: strong on its note, then falling off over the next two or three.
  {
    neume: 'PSIFISTON',
    tag: 'q_tag_digital',
    glyph: f(20, glyph('PSIFISTON', 60, 16)),
    highlight: new Set<Neume>(['PSIFISTON']),
    definitions: ['digital_definition', 'digital_example_definition'],
    examples: [
      example(
        [
          f(50, oligon(64, 'TOP_CENTER'), embroidery(15, 12, 'TOP_CENTER', 16, 1), under('PSIFISTON')),
          apostropheF(),
          apostropheF(),
        ],
        'q_read_digital_1',
        { tone: 'DO' },
      ),
    ],
  },

  // 3 — Ομαλόν: a smooth wave of the voice that touches very quickly the φθόγγος just above.
  {
    neume: 'OMALON',
    tag: 'q_tag_all_right',
    glyph: f(20, glyph('OMALON', 60, 16)),
    highlight: new Set<Neume>(['OMALON']),
    definitions: ['all_right_definition'],
    examples: [
      // The one the 1881 Committee gives: three isons, the ομαλόν under the second (§ 31, p. 42; ClickUp 1amndjnwyc4).
      example(
        [isonF(), f(50, ison(60, 18, 'TOP_CENTER', 0, 9), gorgo(), under('OMALON')), isonF()],
        'q_read_omalon_book',
      ),
      example([f(50, oligon(64, 'TOP_CENTER'), ison(34, 18, 'TOP_END', 0, 2), under('OMALON'))], 'q_read_omalon_1', {
        parts: [oligonF(), embPresentedGorgoF(), apostropheF()],
      }),
      // Three notes under one ομαλόν: ολίγον, ίσον with γοργόν, ίσον, as the original diagram.
      example(
        [
          f(
            54,
            oligon(36, 'TOP_CENTER', -30, 6),
            ison(28, 18, 'TOP_CENTER', 2, 6),
            gorgo('TOP_CENTER', 2, -2),
            ison(28, 18, 'TOP_CENTER', 32, 6),
            under('OMALON', 92),
          ),
        ],
        'q_read_omalon_3',
      ),
    ],
  },

  // 4 — Αντικένωμα: a livelier ολίγον; with an απλή, a descent joined to it.
  {
    neume: 'ANTIKENOMA',
    tag: 'q_tag_vaccum',
    glyph: f(20, glyph('ANTIKENOMA', 60, 16)),
    highlight: new Set<Neume>(['ANTIKENOMA', 'ANTIKENOMA_APLI']),
    definitions: ['vaccum_definition'],
    examples: [
      example([f(50, oligon(64, 'TOP_CENTER'), under('ANTIKENOMA')), apostropheF()], 'q_read_vaccum_1', {
        tone: 'DO',
      }),
      example([f(50, oligon(64, 'TOP_CENTER'), under('ANTIKENOMA_APLI')), apGorgoF()], 'q_read_vaccum_2'),
    ],
  },

  // 5 — Σύνδεσμος: joins notes into one continuous phrase on one syllable.
  {
    neume: 'SYNDESMOS',
    tag: 'q_tag_link',
    glyph: f(20, glyph('SYNDESMOS', 56, 16)),
    highlight: new Set<Neume>(['SYNDESMOS']),
    definitions: ['link_definition', 'link_pronounced'],
    examples: [
      example(
        [f(50, oligon(40, 'TOP_CENTER', -16), apostrophe('TOP_CENTER', 22, 2), under('SYNDESMOS', 64))],
        'q_read_link_1',
        { tone: 'DO' },
      ),
      example(
        [f(50, oligon(40, 'TOP_CENTER', -14), ison(36, 18, 'TOP_CENTER', 18), under('SYNDESMOS', 60))],
        'q_read_link_3',
      ),
      // Under a note with many dots it holds their χρόνοι together (§ 33, p. 42; ClickUp 1amndjnwyc4).
      example(
        [f(56, oligon(64, 'TOP_CENTER'), glyph('TRIPLI', 34, 9, 'TOP_CENTER', 0, 22), under('SYNDESMOS', 60))],
        'q_read_link_dots',
      ),
    ],
  },

  // 6 — Ενδόφωνον: sung with a closed mouth, weakly, through the nose.
  {
    neume: 'ENDOFONON',
    tag: 'q_tag_intercom',
    glyph: f(20, glyph('ENDOFONON', 60, 16)),
    highlight: new Set<Neume>(['ENDOFONON']),
    definitions: ['intercom_definition'],
    examples: [example([f(44, ison(60, 18, 'TOP_CENTER'), under('ENDOFONON'))], 'q_read_intercom_1')],
  },

  // 7 — Συνεχές ελαφρόν: απόστροφος and ελαφρόν almost joined; with a «watch out» picture below.
  {
    neume: 'SYNECHES_ELAFRON',
    tag: 'q_tag_continuous_slight',
    glyph: f(20, glyph('SYNECHES_ELAFRON', 60, 16)),
    highlight: new Set<Neume>(['SYNECHES_ELAFRON', 'ELAFRON']),
    definitions: ['continuous_slight_definition'],
    examples: [
      example([continuousSlight()], 'q_read_cs_1', { parts: [apGorgoF(), apostropheF()] }),
      example([isonF(), continuousSlight()], 'q_read_cs_2', { parts: [isonF(), apGorgoF(), apostropheF()] }),
    ],
    counter: {
      drawable: 'lesson5_continuous_slight_example',
      text: 'continuous_slight_definition_2',
      contentDescription: 'cd_continuous_slight_example',
    },
  },

  // 8 — Υφέν: one timed note opens into repeated isons bridged by the υφέν.
  {
    neume: 'YFEN',
    tag: 'q_tag_yfen',
    glyph: f(24, glyph('YFEN', 56, 16)),
    highlight: new Set<Neume>(['YFEN']),
    definitions: ['yfen_definition'],
    examples: [
      example([f(34, ison(60, 18, 'TOP_CENTER'), fraction('BOTTOM_CENTER', -2))], 'q_read_yfen_1', {
        parts: [f(30, ison(60, 18, 'CENTER', -16), ison(60, 18, 'CENTER', 16), yfen(46))],
      }),
      example([f(34, ison(60, 18, 'TOP_CENTER'), doubleDots('BOTTOM_CENTER', 4))], 'q_read_yfen_2', {
        parts: [
          f(30, ison(40, 18, 'CENTER', -28), ison(40), ison(40, 18, 'CENTER', 28), yfen(28, 14, -14), yfen(28, 14, 14)),
        ],
      }),
    ],
  },
];

const TILE_MIN_W = 64;
const TILE_MAX_W = 150;

/**
 * The white tile of one form in an example row, in px. Its width is each glyph's whole span (a centred glyph moved by
 * `dx` needs `2·|dx| + w`), so spread-out decompositions such as three isons at ±28 are never clipped.
 */
export function neumeTileSize(form: NeumeForm): { width: number; height: number } {
  const span = Math.max(...form.glyphs.map((g) => Math.abs(g.dx) * 2 + g.w));
  return {
    width: Math.min(Math.max(span + 28, TILE_MIN_W), TILE_MAX_W),
    height: Math.min(Math.max(form.frameHeight + 34, 58), 96),
  };
}
