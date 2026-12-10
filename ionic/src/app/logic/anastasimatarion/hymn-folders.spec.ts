import { MODES } from '../music/mode';
import { matchesPrefix } from '../recordings/recording-files';

import type { Hymn, HymnMode } from './catalog';
import {
  displaySegments,
  foldersOf,
  hymnFolder,
  hymnFolderPrefix,
  isHymnFolder,
  modeFolder,
  pathSegments,
  recordingCounts,
  sanitizeFolderName,
  savingFolderOf,
} from './hymn-folders';
import { MODE_ORDER } from './labels';

const hymn: Hymn = { code: '02', incipit: 'Τὰς ἑσπερινὰς ἡμῶν εὐχάς', note: null };
const same = (name: string): string => name;

/** `HymnFoldersTest`. */
describe('hymn folders (native HymnFoldersTest)', () => {
  it('puts a hymn under the root, its mode, and its code with its incipit', () => {
    expect(pathSegments('first', hymn)).toEqual(['Αναστασιματάριο', 'Ήχος Α΄', '02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς']);
  });

  it('has a distinct folder for every mode', () => {
    const names = MODE_ORDER.map(modeFolder);
    expect(new Set(names).size).toBe(names.length);
    expect(() => modeFolder('ninth')).toThrow();
  });

  it('finds a renamed folder by its code', () => {
    expect(isHymnFolder('02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς', hymn)).toBe(true);
    expect(isHymnFolder('02 my own name', hymn)).toBe(true);
    expect(isHymnFolder('02', hymn)).toBe(true);
    expect(isHymnFolder('020 other', hymn)).toBe(false);
    expect(isHymnFolder('12 Κυκλώσατε', hymn)).toBe(false);
    expect(isHymnFolder(null, hymn)).toBe(false);
  });

  it('saves into every folder the hymn page shows', () => {
    const prefix = hymnFolderPrefix(hymn);
    for (const name of ['02', '02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς', '02 my own name', '020 other', '12 Κυκλώσατε', '0', '']) {
      expect(isHymnFolder(name, hymn), name).toBe(matchesPrefix(name, prefix));
    }
  });

  it('keeps every folder of the hymn', () => {
    const folders = ['02', '01 Κύριε ἐκέκραξα', '02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς', '020 other', '02 my own name'];
    expect(foldersOf(hymn, folders, same)).toEqual(['02', '02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς', '02 my own name']);
    expect(foldersOf(hymn, ['03', '12'], same)).toEqual([]);
  });

  it('names the folder that receives the next recording', () => {
    const generated = hymnFolder(hymn);
    expect(savingFolderOf(hymn, ['01 Κύριε ἐκέκραξα', '02'], same)).toBe('02');
    expect(savingFolderOf(hymn, ['02', generated], same)).toBe(generated);
    expect(savingFolderOf(hymn, ['020 other', '12'], same)).toBeNull();
    expect(displaySegments('first', hymn, '02 my own name')).toEqual(['Αναστασιματάριο', 'Ήχος Α΄', '02 my own name']);
    expect(displaySegments('first', hymn, null)).toEqual(pathSegments('first', hymn));
  });

  it('removes path and reserved characters', () => {
    expect(sanitizeFolderName('a/b\\c:d?e')).toBe('a b c d e');
    expect(sanitizeFolderName('  Ὦ   θαύματος.. ')).toBe('Ὦ θαύματος');
    expect(sanitizeFolderName('x"*<>|y')).toBe('x y');
  });

  it('bounds the length', () => {
    expect(sanitizeFolderName('λ'.repeat(200))).toHaveLength(60);
  });
});

/**
 * `StoredModeFolderNamesTest`: the mode folders are on users' devices, so they stay the names the app has always
 * written, byte for byte. Seven end in «΄», U+0384 GREEK TONOS, which a font or a tidy-up could turn into a lookalike.
 */
describe('the stored mode folder names (native StoredModeFolderNamesTest)', () => {
  const storedBytes: Record<string, string> = {
    first: 'ce89cf87cebfcf8220ce91ce84',
    second: 'ce89cf87cebfcf8220ce92ce84',
    third: 'ce89cf87cebfcf8220ce93ce84',
    fourth: 'ce89cf87cebfcf8220ce94ce84',
    plagal_first: 'ce89cf87cebfcf8220cf80cebb2e20ce91ce84',
    plagal_second: 'ce89cf87cebfcf8220cf80cebb2e20ce92ce84',
    varys: 'ce89cf87cebfcf8220ce92ceb1cf81cf8dcf82',
    plagal_fourth: 'ce89cf87cebfcf8220cf80cebb2e20ce94ce84',
  };
  const utf8Hex = (text: string): string =>
    Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0')).join('');

  it('keeps every mode folder byte for byte', () => {
    expect(Object.keys(storedBytes)).toEqual(MODES.map((mode) => mode.key));
    for (const mode of MODES) {
      expect(utf8Hex(mode.anastasimatarionFolder), mode.key).toBe(storedBytes[mode.key]);
      expect(utf8Hex(modeFolder(mode.key)), mode.key).toBe(storedBytes[mode.key]);
    }
  });

  it('ends with the Greek tonos, not a lookalike', () => {
    for (const mode of MODES.filter((m) => m.key !== 'varys')) expect(mode.anastasimatarionFolder.at(-1)).toBe('΄');
  });
});

/** The native `HymnRecordingsRepository.countsForMode`, read from the recordings index. */
describe('recording counts per hymn', () => {
  const mode: HymnMode = {
    key: 'first',
    services: [
      {
        key: 'vespers',
        groups: [
          {
            key: 'stichera_anastasima',
            hymns: [
              hymn,
              { code: '03', incipit: 'Κυκλώσατε λαοὶ Σιών', note: null },
              { code: '04', incipit: 'x', note: null },
            ],
          },
        ],
      },
    ],
  };
  const under = (path: string): string => `Αναστασιματάριο/Ήχος Α΄/${path}`;

  it('counts the files directly in every folder of each hymn and leaves out the hymns with none', () => {
    const counts = recordingCounts(mode, [
      under('02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/a.flac'),
      under('02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/b.m4a'),
      under('02/c.wav'),
      under('02 my own name/d.mp3'),
      under('03 Κυκλώσατε/e.flac'),
    ]);
    expect([...counts]).toEqual([
      ['02', 4],
      ['03', 1],
    ]);
  });

  it('counts the folders whose names the iPhone stores with the accents apart', () => {
    const path = under('02 Τὰς ἑσπερινὰς ἡμῶν εὐχάς/a.flac');
    const stored = path.normalize('NFD');
    expect(stored).not.toBe(path);
    expect([...recordingCounts(mode, [stored, path])]).toEqual([['02', 2]]);
    // Only the mode's folder apart, as one copied into a folder another device made.
    expect([...recordingCounts(mode, [`Αναστασιματάριο/${'Ήχος Α΄'.normalize('NFD')}/02/b.flac`])]).toEqual([
      ['02', 1],
    ]);
  });

  it('leaves out recordings deeper in a hymn folder, loose in the mode folder, and in another mode or folder', () => {
    const counts = recordingCounts(mode, [
      under('02 Τὰς/deeper/a.flac'),
      under('loose.flac'),
      under('020 other/b.flac'),
      'Αναστασιματάριο/Ήχος Β΄/02 x/c.flac',
      'Άλλο/Ήχος Α΄/02 x/d.flac',
      'Αναστασιματάριο/Ήχος Α΄ /02 x/e.flac',
    ]);
    expect(counts.size).toBe(0);
  });
});
