import { beatsOf } from './beats';

/**
 * The time signs: the 18 of the native `music/TimeSign.kt` (ClickUp 1amndjntq97), in the same order (the order breaks
 * ties), then the two rests of half a χρόνος that only this app has (ClickUp 1amndjnwycb). `shares` are in ticks;
 * `firstShareOffset` is where the shared group starts relative to the note that carries the sign.
 *
 * Those two rests share a χρόνος with the note before, as the 1881 Committee has them: the βαρεία with απλή and a
 * γοργόν above (§ 26, p. 41) and the σταυρός (§ 27, p. 41) take the άρσις of the note before and keep it silent.
 */
export interface TimeSign {
  readonly name: TimeSignName;
  readonly ordinal: number;
  readonly id: string;
  readonly addsBeats: number;
  readonly shares: readonly number[];
  readonly firstShareOffset: number;
  readonly restBeats: number;
  readonly isDivider: boolean;
  readonly isRest: boolean;
  readonly notesBefore: number;
  readonly notesAfter: number;
}

export type TimeSignName =
  | 'KLASMA'
  | 'APLI'
  | 'DIPLI'
  | 'TRIPLI'
  | 'GORGON'
  | 'GORGON_DOT_LEFT'
  | 'GORGON_DOT_RIGHT'
  | 'DIGORGON'
  | 'DIGORGON_DOT_BOTTOM'
  | 'DIGORGON_DOT_MIDDLE'
  | 'DIGORGON_DOT_TOP'
  | 'TRIGORGON'
  | 'ARGON'
  | 'DIARGON'
  | 'TRIARGON'
  | 'VAREIA_APLI'
  | 'VAREIA_DIPLI'
  | 'VAREIA_TRIPLI'
  | 'VAREIA_GORGON'
  | 'STAVROS';

type Spec = [
  TimeSignName,
  string,
  { addsBeats?: number; shares?: number[]; firstShareOffset?: number; restBeats?: number; silent?: true },
];

const half = beatsOf(1, 2);
const third = beatsOf(1, 3);
const quarter = beatsOf(1, 4);
const threeQuarters = beatsOf(3, 4);

const SPECS: Spec[] = [
  ['KLASMA', 'fraction', { addsBeats: 1 }],
  ['APLI', 'apli', { addsBeats: 1 }],
  ['DIPLI', 'dipli', { addsBeats: 2 }],
  ['TRIPLI', 'tripli', { addsBeats: 3 }],
  ['GORGON', 'gorgo', { shares: [half, half], firstShareOffset: -1 }],
  ['GORGON_DOT_LEFT', 'gorgo_dot_left', { shares: [threeQuarters, quarter], firstShareOffset: -1 }],
  ['GORGON_DOT_RIGHT', 'gorgo_dot_right', { shares: [quarter, threeQuarters], firstShareOffset: -1 }],
  ['DIGORGON', 'digorgo', { shares: [third, third, third], firstShareOffset: -1 }],
  ['DIGORGON_DOT_BOTTOM', 'digorgo_dot_bottom', { shares: [half, quarter, quarter], firstShareOffset: -1 }],
  ['DIGORGON_DOT_MIDDLE', 'digorgo_dot_middle', { shares: [quarter, half, quarter], firstShareOffset: -1 }],
  ['DIGORGON_DOT_TOP', 'digorgo_dot_top', { shares: [quarter, quarter, half], firstShareOffset: -1 }],
  ['TRIGORGON', 'trigorgo', { shares: [quarter, quarter, quarter, quarter], firstShareOffset: -1 }],
  ['ARGON', 'argo', { addsBeats: 1, shares: [half, half], firstShareOffset: -2 }],
  ['DIARGON', 'diargo', { addsBeats: 2, shares: [half, half], firstShareOffset: -2 }],
  ['TRIARGON', 'triargo', { addsBeats: 3, shares: [half, half], firstShareOffset: -2 }],
  ['VAREIA_APLI', 'vareia_apli', { restBeats: 1 }],
  ['VAREIA_DIPLI', 'vareia_dipli', { restBeats: 2 }],
  ['VAREIA_TRIPLI', 'vareia_tripli', { restBeats: 3 }],
  ['VAREIA_GORGON', 'vareia_gorgon', { shares: [half, half], firstShareOffset: -1, silent: true }],
  ['STAVROS', 'stavros', { shares: [half, half], firstShareOffset: -1, silent: true }],
];

export const TIME_SIGNS: readonly TimeSign[] = SPECS.map(([name, id, spec], ordinal) => {
  const shares = spec.shares ?? [];
  const firstShareOffset = spec.firstShareOffset ?? 0;
  const restBeats = spec.restBeats ?? 0;
  const isDivider = shares.length > 0;
  return {
    name,
    ordinal,
    id,
    addsBeats: spec.addsBeats ?? 0,
    shares,
    firstShareOffset,
    restBeats,
    isDivider,
    isRest: restBeats > 0 || spec.silent === true,
    notesBefore: isDivider ? -firstShareOffset : 0,
    notesAfter: isDivider ? Math.max(0, firstShareOffset + shares.length - 1) : 0,
  };
});

export function timeSign(name: TimeSignName): TimeSign {
  return TIME_SIGNS.find((sign) => sign.name === name)!;
}

export function timeSignFromId(id: string): TimeSign | null {
  return TIME_SIGNS.find((sign) => sign.id === id) ?? null;
}
