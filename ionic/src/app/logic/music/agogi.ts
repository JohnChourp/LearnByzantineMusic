/**
 * The five αγωγές of the 1881 Committee (§ 10, p. 34; ClickUp 1amndjnwycd), in κρούσεις of the hand a minute: a κρούσις
 * is one χρόνος (§ 9, p. 34). Two neighbours share the number between them, as printed. The χύμα goes «μέχρι τοῦ
 * διπλασίου τῆς ταχείας»: up to twice 208. Under 56 the Committee names nothing.
 */
export interface Agogi {
  /** The string key of its name inside a line, «μέση». */
  readonly name: string;
  /** The string key of its name on its own, «Μέση»; in English with what it means. */
  readonly title: string;
  readonly from: number;
  readonly to: number;
}

const FASTEST_TACHEIA = 208;

export const AGOGES: readonly Agogi[] = [
  { name: 'agogi_vradeia', title: 'agogi_vradeia_title', from: 56, to: 80 },
  { name: 'agogi_mesi', title: 'agogi_mesi_title', from: 80, to: 100 },
  { name: 'agogi_metria', title: 'agogi_metria_title', from: 100, to: 168 },
  { name: 'agogi_tacheia', title: 'agogi_tacheia_title', from: 168, to: FASTEST_TACHEIA },
  { name: 'agogi_chyma', title: 'agogi_chyma_title', from: FASTEST_TACHEIA, to: 2 * FASTEST_TACHEIA },
];

/** The αγωγές that hold [bpm]: two at a number they share, none outside them. */
export function agogesAt(bpm: number): readonly Agogi[] {
  return AGOGES.filter(({ from, to }) => from <= bpm && bpm <= to);
}
