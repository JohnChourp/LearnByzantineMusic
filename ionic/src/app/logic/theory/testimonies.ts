import { MODES } from '../music/mode';
import { modeNameKey, openingDescriptionKey } from '../music/mode-resources';
import type { PhthongName } from '../music/phthong';

/**
 * The «Μαρτυρίες» page's model: the fifteen testimonies of the 1881 Committee in their three positions (§ 8, p. 32 and
 * § 13, p. 35; ClickUp 1amndjnwyc3), and the modes that start on each. The native `TestimoniesModel.kt`, which this came
 * from (1amndjntq9b), has eight: the octave from the Νη of the Μέση to the Νη of the Νήτη.
 *
 * The badges are never written by hand: a testimony lists the modes that have an opening martyria there (1amndjnwyb3, 49).
 */

/** A mode that starts on a φθόγγος: its name and what the page says of it there. */
export interface ModeBadge {
  readonly name: string;
  readonly description: string;
}

/** One testimony: its φθόγγος, the string key of its name, its picture, and the modes that start there. */
export interface Martyria {
  readonly phthong: PhthongName;
  readonly name: string;
  readonly drawable: string;
  readonly modes: readonly ModeBadge[];
}

/** A position and its testimonies, from the lowest up. */
export interface MartyriaGroup {
  readonly position: 'ypati' | 'mesi' | 'niti';
  /** The string key of the position's name. */
  readonly name: string;
  readonly row: readonly Martyria[];
}

/** How the strings and the pictures write each φθόγγος. */
const WRITTEN: Readonly<Record<PhthongName, string>> = {
  NI: 'ni',
  PA: 'pa',
  VOU: 'bou',
  GA: 'ga',
  DI: 'di',
  KE: 'ke',
  ZO: 'zo',
};

/**
 * Every opening is in the Μέση, the Ζω of the papadic Βαρύς too: § 109 (p. 60) tells its base from the high Ζω, and the
 * line of § 107 (p. 59) comes down to it from the Πα.
 */
function badgesFor(phthong: PhthongName): ModeBadge[] {
  return MODES.filter((mode) => mode.openings.includes(phthong)).map((mode) => ({
    name: modeNameKey(mode),
    description: openingDescriptionKey(mode, phthong),
  }));
}

function group(
  position: MartyriaGroup['position'],
  pictures: string,
  phthongs: readonly PhthongName[],
  badges: (phthong: PhthongName) => ModeBadge[] = () => [],
): MartyriaGroup {
  return {
    position,
    name: `testimonies_${position}`,
    row: phthongs.map((phthong) => ({
      phthong,
      name: `phthong_${WRITTEN[phthong]}`,
      drawable: `${pictures}_testimonial_${WRITTEN[phthong]}`,
      modes: badges(phthong),
    })),
  };
}

/** Υπάτη, Μέση, Νήτη, as § 13 prints them. */
export const TESTIMONY_GROUPS: readonly MartyriaGroup[] = [
  group('ypati', 'diatonic_lowest', ['DI', 'KE']),
  group('mesi', 'diatonic_intermediates', ['ZO', 'NI', 'PA', 'VOU', 'GA', 'DI', 'KE'], badgesFor),
  group('niti', 'diatonic_filamentous', ['ZO', 'NI', 'PA', 'VOU', 'GA', 'DI']),
];
