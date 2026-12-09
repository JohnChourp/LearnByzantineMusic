import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { lengthOfYear, localDate, plusDays } from '../calendar/local-date';
import catalogFixture from '../fixtures/anastasimatarion-catalog.json';
import parserFixture from '../fixtures/anastasimatarion-parser.json';
import rulesFixture from '../fixtures/anastasimatarion-rules.json';
import weekModeFixture from '../fixtures/anastasimatarion-week-mode.json';
import { fixtureMismatches } from '../testing/fixture-match';

import {
  ANASTASIMATARION_ASSET_NAME,
  type Hymn,
  type HymnCatalog,
  findHymn,
  parseAnastasimatarionCatalog,
} from './catalog';
import {
  HYMN_FOLDERS_ROOT,
  displaySegments,
  hymnFolder,
  hymnFolderPrefix,
  isHymnFolder,
  modeFolder,
  sanitizeFolderName,
  savingFolderOf,
} from './hymn-folders';
import { MODE_ORDER, groupName, modeName, noteLabel, serviceName } from './labels';
import {
  DAY_MODE_BADGE,
  VESPERS_MODE_BADGE,
  WEEK_MODE_BADGE,
  type CurrentMode,
  currentMode,
  openingModeKey,
  showsOtherMode,
  weekModeKey,
} from './week-mode';

/**
 * The Anastasimatarion against the Kotlin fixtures (`AnastasimatarionFixtures.kt`, ClickUp 1amndjntq9d): the shipped
 * catalog as the native parser reads it, its labels and folders; the parser on small documents; the opening mode and
 * its badge at four times of every day of 2020 … 2035; the opening-mode, «Δείχνει» and hymn-folder rules.
 */
describe('the Anastasimatarion against the Kotlin fixtures', () => {
  const assetText = readFileSync(
    resolve(process.cwd(), '..', 'app/src/main/assets', ANASTASIMATARION_ASSET_NAME),
    'utf8',
  );

  const note = (text: string): [string | null, string | null] => {
    const label = noteLabel(text);
    return [label.key, label.argument];
  };
  const hymnRow = (hymn: Hymn): unknown[] => [
    hymn.code,
    hymn.incipit,
    hymn.note,
    ...(hymn.note === null ? [null, null] : note(hymn.note)),
    hymnFolder(hymn),
    hymnFolderPrefix(hymn),
  ];

  it('parses the shipped catalog as the native app does, with every label, note and folder', () => {
    const data = catalogFixture.data;
    const catalog = parseAnastasimatarionCatalog(assetText);
    const actual = {
      root: HYMN_FOLDERS_ROOT,
      modeOrder: MODE_ORDER,
      modes: catalog.modes.map((mode) => ({
        key: mode.key,
        name: modeName(mode.key),
        folder: modeFolder(mode.key),
        services: mode.services.map((service) => [
          service.key,
          serviceName(service.key),
          service.groups.map((group) => [group.key, groupName(group.key), group.hymns.map(hymnRow)]),
        ]),
        find: Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0')).flatMap((code) => {
          const ref = findHymn(mode, code);
          return ref === null ? [] : [[code, ref.serviceKey, ref.groupKey, ref.hymn.incipit]];
        }),
      })),
      unknownLabels: data.unknownLabels.map(([key]) => [key, modeName(key), serviceName(key), groupName(key)]),
      notes: data.notes.map(([text]) => [text, ...note(String(text))]),
    };
    expect(fixtureMismatches(actual, data)).toEqual([]);
  });

  it('reads the small documents as the native parser does, and refuses the same ones', () => {
    const digest = (catalog: HymnCatalog): unknown =>
      catalog.modes.map((mode) => [
        mode.key,
        mode.services.map((service) => [
          service.key,
          service.groups.map((group) => [group.key, group.hymns.map((hymn) => [hymn.code, hymn.incipit, hymn.note])]),
        ]),
      ]);
    const actual = parserFixture.data.cases.map(({ name, raw }) => {
      let result: unknown = null;
      try {
        result = digest(parseAnastasimatarionCatalog(raw));
      } catch {
        // A refusal: the page says the catalog could not be loaded.
      }
      return { name, raw, result };
    });
    expect(fixtureMismatches(actual, parserFixture.data.cases)).toEqual([]);
  });

  it('opens the native mode, with the native badge, at four times of every day of 2020 … 2035', () => {
    const data = weekModeFixture.data;
    const badgeCodes: Record<string, string> = {
      [WEEK_MODE_BADGE]: 'W',
      [DAY_MODE_BADGE]: 'D',
      [VESPERS_MODE_BADGE]: 'V',
    };
    const index = (key: string | null): string => (key === null ? '-' : String(MODE_ORDER.indexOf(key)));
    const code = (mode: CurrentMode | null): string =>
      mode === null ? '--' : index(mode.modeKey) + badgeCodes[mode.badgeKey];
    expect(data.badges).toEqual(Object.entries(badgeCodes).map(([key, letter]) => [letter, key]));
    const actual = data.years.map(([year]) => {
      const first = localDate(Number(year), 1, 1);
      const codes = Array.from({ length: lengthOfYear(Number(year)) }, (_, offset) => {
        const day = plusDays(first, offset);
        return index(weekModeKey(day)) + data.times.map((second) => code(currentMode(day, second))).join('');
      });
      return [year, codes.join('')];
    });
    expect(fixtureMismatches(actual, data.years)).toEqual([]);
  });

  it('chooses the opening mode and names the shown mode by the native rules', () => {
    const data = rulesFixture.data;
    expect(
      data.openingModeKey.map(([saved, requested]) => [saved, requested, openingModeKey(saved, requested)]),
    ).toEqual(data.openingModeKey);
    expect(
      data.showsOtherMode.map(([selected, current]) => [
        selected,
        current,
        showsOtherMode(
          String(selected),
          current === null ? null : { modeKey: String(current), badgeKey: WEEK_MODE_BADGE },
        ),
      ]),
    ).toEqual(data.showsOtherMode);
  });

  it('names and finds hymn folders by the native rules', () => {
    const data = rulesFixture.data;
    const hymn = (code: string, incipit = 'x'): Hymn => ({ code, incipit, note: null });
    expect(
      fixtureMismatches(
        data.sanitize.map(([text]) => [text, sanitizeFolderName(text)]),
        data.sanitize,
      ),
    ).toEqual([]);
    expect(
      data.isHymnFolder.map(([code, folder]) => [
        code,
        folder,
        isHymnFolder(folder as string | null, hymn(String(code))),
      ]),
    ).toEqual(data.isHymnFolder);
    expect(
      data.savingFolderOf.map(([code, incipit, folders]) => [
        code,
        incipit,
        folders,
        savingFolderOf(hymn(String(code), String(incipit)), folders as string[], (folder) => folder),
      ]),
    ).toEqual(data.savingFolderOf);
    const first = hymn('02', 'Τὰς ἑσπερινὰς ἡμῶν εὐχάς');
    expect(
      data.displaySegments.map(([existing]) => [existing, displaySegments('first', first, existing as string | null)]),
    ).toEqual(data.displaySegments);
  });
});
