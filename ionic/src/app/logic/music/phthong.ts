/**
 * The seven φθόγγοι and a φθόγγος at an octave, ported from the native `music/Phthong.kt`
 * (ClickUp 1amndjntq97). The constant names and their order are stored by the native app, so they
 * are frozen here too; `label` is the one renderer and `parsePhthong` the one parser.
 */
export const PHTHONG_NAMES = ['NI', 'PA', 'VOU', 'GA', 'DI', 'KE', 'ZO'] as const;
export type PhthongName = (typeof PHTHONG_NAMES)[number];

export const PHTHONG_DISPLAY: Readonly<Record<PhthongName, { displayName: string; sourceLetter: string }>> = {
  NI: { displayName: 'Νη', sourceLetter: 'Η' },
  PA: { displayName: 'Πα', sourceLetter: 'Α' },
  VOU: { displayName: 'Βου', sourceLetter: 'Β' },
  GA: { displayName: 'Γα', sourceLetter: 'Γ' },
  DI: { displayName: 'Δι', sourceLetter: 'Δ' },
  KE: { displayName: 'Κε', sourceLetter: 'Ε' },
  ZO: { displayName: 'Ζω', sourceLetter: 'Ζ' },
};

const LOW_SUFFIX = ',';
const HIGH_SUFFIX = '΄';

export function phthongNameFromDisplay(value: string): PhthongName | null {
  return PHTHONG_NAMES.find((name) => PHTHONG_DISPLAY[name].displayName === value) ?? null;
}

/** A φθόγγος at an octave: 0 is the home register, negative goes down (`,`), positive up (`΄`). */
export class Phthong {
  constructor(
    readonly name: PhthongName,
    readonly octave = 0,
  ) {}

  get label(): string {
    const suffix =
      this.octave < 0 ? LOW_SUFFIX.repeat(-this.octave) : this.octave === 0 ? '' : HIGH_SUFFIX.repeat(this.octave);
    return PHTHONG_DISPLAY[this.name].displayName + suffix;
  }

  /** Position in the endless ascending run, so φθόγγοι of different octaves order correctly. */
  get ordinalInRun(): number {
    return this.octave * PHTHONG_NAMES.length + PHTHONG_NAMES.indexOf(this.name);
  }

  equals(other: Phthong): boolean {
    return this.name === other.name && this.octave === other.octave;
  }

  compareTo(other: Phthong): number {
    return Math.sign(this.ordinalInRun - other.ordinalInRun);
  }

  /** The next φθόγγος up, rolling into the octave above after Ζω. */
  next(): Phthong {
    const nextOrdinal = PHTHONG_NAMES.indexOf(this.name) + 1;
    return nextOrdinal < PHTHONG_NAMES.length
      ? new Phthong(PHTHONG_NAMES[nextOrdinal], this.octave)
      : new Phthong('NI', this.octave + 1);
  }

  toString(): string {
    return this.label;
  }
}

/** A decorated label back into a φθόγγος, or null when the text names none (never a guess). */
export function parsePhthong(label: string): Phthong | null {
  const trimmed = label.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const lowOctaves = countOf(trimmed, LOW_SUFFIX);
  const highOctaves = countOf(trimmed, HIGH_SUFFIX);
  if (lowOctaves > 0 && highOctaves > 0) {
    return null;
  }
  let end = trimmed.length;
  while (end > 0 && (trimmed[end - 1] === LOW_SUFFIX || trimmed[end - 1] === HIGH_SUFFIX)) {
    end--;
  }
  const name = phthongNameFromDisplay(trimmed.slice(0, end));
  return name === null ? null : new Phthong(name, highOctaves - lowOctaves);
}

function countOf(text: string, char: string): number {
  let count = 0;
  for (const c of text) {
    if (c === char) {
      count++;
    }
  }
  return count;
}
