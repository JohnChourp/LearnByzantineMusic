import type { TimeSignName } from '../music/time-sign';

/**
 * The one table of the signs the theory pages draw, ported from the native `summary_theory/ui/Neume.kt` (ClickUp
 * 1amndjntq9b): «Ανιόντες», «Κατιόντες», «Συνθέσεις ανάβασης», «Ποιότητος» and «Χαρακτήρες Χρόνου» all read a sign's
 * glyph, name, TalkBack text, size, φωνές and time sign here.
 *
 * - `drawable`: the glyph, a key of `drawables.json`; every image belongs to one sign.
 * - `name`: the string key of its name, or null for the variants no page names on their own.
 * - `kind`: picks the TalkBack text («Νεύμα: Γοργόν», «Σημάδι ποιότητος: Βαρεία»).
 * - `width` × `height`: the natural size in px (1 dp), as the original layouts; a diagram may draw it at its own size.
 * - `voices`: quantity signs only, + up and − down. `timeSign`: time signs only, the rule the time logic applies.
 *
 * No preference or file stores a constant name, as in the native app.
 */
export type NeumeKind = 'QUANTITY' | 'TIME' | 'QUALITY';

export interface NeumeSpec {
  readonly drawable: string;
  readonly name: string | null;
  readonly kind: NeumeKind;
  readonly width: number;
  readonly height: number;
  readonly voices?: number;
  readonly timeSign?: TimeSignName;
}

const quantity = (drawable: string, name: string | null, width: number, height: number, voices: number): NeumeSpec => ({
  drawable,
  name,
  kind: 'QUANTITY',
  width,
  height,
  voices,
});

const time = (
  drawable: string,
  name: string | null,
  width: number,
  height: number,
  timeSign: TimeSignName,
): NeumeSpec => ({ drawable, name, kind: 'TIME', width, height, timeSign });

const quality = (drawable: string, name: string | null, width: number, height: number): NeumeSpec => ({
  drawable,
  name,
  kind: 'QUALITY',
  width,
  height,
});

export const NEUMES = {
  // Ποσότητος — ανιόντες.
  ISON: quantity('ison', 'ison', 62, 18, 0),
  OLIGON: quantity('oligon', 'oligon', 70, 18, 1),
  PETASTI: quantity('flyer', 'flyer', 62, 23, 1),
  KENTIMATA: quantity('embroideries', 'embroideries', 30, 18, 1),
  KENTIMA: quantity('embroidery', 'embroidery', 15, 18, 2),
  YPSILI: quantity('high', 'high', 42, 36, 4),

  // Ποσότητος — κατιόντες.
  APOSTROPHOS: quantity('apostrophe', 'apostrophe', 30, 18, -1),
  ELAFRON: quantity('slight', 'slight', 52, 18, -2),
  /** Ελαφρόν with απόστροφος: −3, drawn only inside the leaping descents. */
  ELAFRON_APOSTROPHOS: quantity('slight_apostrophe', null, 42, 22, -3),
  YPORROI: quantity('underflow', 'underflow', 19, 18, -2),
  CHAMILI: quantity('low', 'low', 58, 36, -4),

  // Χρόνου — they lengthen a note, divide a χρόνο, or rest.
  KLASMA: time('fraction', 'fraction', 48, 18, 'KLASMA'),
  APLI: time('simple_dot', 'dot_simple', 22, 18, 'APLI'),
  DIPLI: time('double_dots', 'dot_double', 56, 18, 'DIPLI'),
  TRIPLI: time('triple_dots', 'dot_triple', 70, 18, 'TRIPLI'),
  GORGON: time('gorgo', 'gorgo', 18, 9, 'GORGON'),
  /** Παρεστιγμένο γοργόν, στιγμή αριστερά. */
  GORGON_DOT_LEFT: time('presented_gorgo', null, 21, 10, 'GORGON_DOT_LEFT'),
  /** Παρεστιγμένο γοργόν, στιγμή δεξιά. */
  GORGON_DOT_RIGHT: time('gorgo_presented', null, 21, 10, 'GORGON_DOT_RIGHT'),
  /** Δίγοργον with the 3 that § 23 (p. 39) of the 1881 Committee prints under it: three equal parts (1amndjnwyca). */
  DIGORGON: time('digorgo', 'digorgo', 22, 26, 'DIGORGON'),
  DIGORGON_DOT_BOTTOM: time('presented_bottom_digorgo', null, 35, 18, 'DIGORGON_DOT_BOTTOM'),
  DIGORGON_DOT_MIDDLE: time('presented_middle_digorgo', null, 27, 18, 'DIGORGON_DOT_MIDDLE'),
  DIGORGON_DOT_TOP: time('presented_top_digorgo', null, 35, 18, 'DIGORGON_DOT_TOP'),
  TRIGORGON: time('trigorgo', 'trigorgo', 36, 18, 'TRIGORGON'),
  ARGON: time('argo', 'argo', 13, 10, 'ARGON'),
  DIARGON: time('diargo', 'diargo', 17, 18, 'DIARGON'),
  TRIARGON: time('triargo', 'triargo', 27, 18, 'TRIARGON'),
  /** Βαρεία with απλή, διπλή, τριπλή: rests of one, two and three χρόνοι. */
  VAREIA_APLI: time('heavy_simple_dot', null, 36, 54, 'VAREIA_APLI'),
  VAREIA_DIPLI: time('heavy_double_dots', null, 50, 54, 'VAREIA_DIPLI'),
  VAREIA_TRIPLI: time('heavy_triple_dots', null, 66, 54, 'VAREIA_TRIPLI'),
  /** Σταυρός, only in this app (ClickUp 1amndjnwycb): the plain cross of § 20 (p. 38); the font's has another shape. */
  STAVROS: time('stavros', 'stavros', 18, 20, 'STAVROS'),

  // Ποιότητος — they change how a note is sung.
  VAREIA: quality('heavy', 'heavy', 36, 54),
  YFEN: quality('yfen', 'yfen', 62, 18),
  SYNECHES_ELAFRON: quality('slight_continuous', 'continuous_slight', 70, 18),
  PSIFISTON: quality('digital', 'digital', 70, 18),
  OMALON: quality('all_right', 'all_right', 70, 18),
  ANTIKENOMA: quality('vaccum', 'vaccum', 70, 18),
  /** Αντικένωμα with απλή, drawn only inside an example of the αντικένωμα. */
  ANTIKENOMA_APLI: quality('vaccum_simple', null, 70, 18),
  SYNDESMOS: quality('link', 'link', 65, 18),
  /** The ενδόφωνον came after the original layouts; it takes the 70 × 18 of the signs written under a note. */
  ENDOFONON: quality('intercom', 'intercom', 70, 18),
} as const satisfies Record<string, NeumeSpec>;

export type Neume = keyof typeof NEUMES;

/** The TalkBack text of each family, filled with the sign's name. */
export const NEUME_KIND_DESCRIPTION: Readonly<Record<NeumeKind, string>> = {
  QUANTITY: 'cd_neume',
  TIME: 'cd_neume',
  QUALITY: 'cd_quality_sign',
};

/** The string key of the sign's name; a sign no page names on its own is a bug here, so it throws. */
export function neumeNameKey(neume: Neume): string {
  const name = NEUMES[neume].name;
  if (name === null) throw new Error(`${neume} is never named on its own`);
  return name;
}
