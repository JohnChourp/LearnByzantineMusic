import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { MODES } from '../music/mode';

import { ANASTASIMATARION_ASSET_NAME, catalogMode, findHymn, modeHymns, parseAnastasimatarionCatalog } from './catalog';
import { GROUP_NAMES, MODE_ORDER, SERVICE_NAMES, modeName, noteLabel } from './labels';

const repo = resolve(process.cwd(), '..');
const catalog = parseAnastasimatarionCatalog(
  readFileSync(resolve(process.cwd(), 'src/assets/datasets', ANASTASIMATARION_ASSET_NAME), 'utf8'),
);

/** `AnastasimatarionCatalogTest`: the integrity of the shipped catalog. */
describe('the shipped catalog (native AnastasimatarionCatalogTest)', () => {
  it('has the eight modes in the order of the cycle', () => {
    expect(catalog.modes.map((mode) => mode.key)).toEqual(MODE_ORDER);
  });

  it('follows the Sunday service structure in every mode', () => {
    for (const mode of catalog.modes) {
      expect(
        mode.services.map((service) => service.key),
        mode.key,
      ).toEqual(['vespers', 'orthros', 'liturgy']);
      const counts = Object.fromEntries(
        mode.services.flatMap((service) => service.groups).map((group) => [group.key, group.hymns.length]),
      );
      expect(counts, mode.key).toEqual({
        kekragarion: 1,
        stichera_anastasima: 3,
        anatolika: 4,
        dogmatikon: 1,
        aposticha: 5,
        apolytikion: 2,
        kathismata: 6,
        ypakoe: 1,
        // Three antiphons in every mode except πλ. Δ΄, which has four.
        anavathmoi: mode.key === 'plagal_fourth' ? 4 : 3,
        prokeimenon: 1,
        heirmoi: 8,
        kontakion: 1,
        ainoi_anastasima: 4,
        ainoi_anatolika: 4,
        makarismoi: 1,
      });
    }
  });

  it('has two-digit codes, unique in each mode and all in the lock', () => {
    const lock = JSON.parse(readFileSync(resolve(repo, 'scripts/anastasimatarion-codes.lock.json'), 'utf8')) as {
      modes: Record<string, { hymns: { code: string }[] }>;
    };
    for (const mode of catalog.modes) {
      const codes = modeHymns(mode).map((hymn) => hymn.code);
      expect(
        codes.filter((code) => !/^\d{2}$/.test(code)),
        `${mode.key}: not two digits`,
      ).toEqual([]);
      expect(new Set(codes).size, `${mode.key}: a code given twice`).toBe(codes.length);
      const locked = new Set(lock.modes[mode.key].hymns.map((hymn) => hymn.code));
      expect(
        codes.filter((code) => !locked.has(code)),
        `${mode.key}: codes missing from the lock`,
      ).toEqual([]);
    }
  });

  it('has incipits that are not blank, start with a capital and fit a folder name', () => {
    for (const mode of catalog.modes) {
      for (const hymn of modeHymns(mode)) {
        const where = `${mode.key} ${hymn.code}: ${hymn.incipit}`;
        expect(hymn.incipit.trim(), where).not.toBe('');
        // Kotlin's `first == first.uppercaseChar()`: one UTF-16 unit, upper-cased on its own.
        const first = hymn.incipit[0];
        expect(first, where).toBe(first.toUpperCase().length === 1 ? first.toUpperCase() : first);
        expect(hymn.incipit.length, where).toBeLessThanOrEqual(60);
      }
    }
  });

  it('has no control and no space but the plain one in an incipit, so a folder has one name in both apps', () => {
    // Android's regex engine and the JVM's clean these differently (`hymn-folders.ts`).
    for (const hymn of catalog.modes.flatMap(modeHymns))
      expect(hymn.incipit, hymn.incipit).not.toMatch(/\p{Cc}|(?! )\p{Z}/u);
  });

  it('has a label for every key and note', () => {
    for (const mode of catalog.modes) {
      expect(modeName(mode.key), mode.key).not.toBe('anastasimatarion_title');
      for (const service of mode.services) {
        expect(Object.hasOwn(SERVICE_NAMES, service.key), service.key).toBe(true);
        for (const group of service.groups) {
          expect(Object.hasOwn(GROUP_NAMES, group.key), group.key).toBe(true);
          for (const hymn of group.hymns) {
            if (hymn.note !== null)
              expect(noteLabel(hymn.note).key, `${mode.key} ${hymn.code} «${hymn.note}»`).not.toBeNull();
          }
        }
      }
    }
  });

  it('labels the heirmoi with their odes', () => {
    const expected = ['α΄', 'γ΄', 'δ΄', 'ε΄', 'ς΄', 'ζ΄', 'η΄', 'θ΄'].map((ode) => `Ωδή ${ode}`);
    for (const mode of catalog.modes) {
      const heirmoi = mode.services.flatMap((service) => service.groups).find((group) => group.key === 'heirmoi');
      expect(
        heirmoi?.hymns.map((hymn) => hymn.note),
        mode.key,
      ).toEqual(expected);
    }
  });

  it('finds a hymn with its place', () => {
    const first = catalogMode(catalog, 'first')!;
    const ref = findHymn(first, '02')!;
    expect(ref.serviceKey).toBe('vespers');
    expect(ref.groupKey).toBe('stichera_anastasima');
    expect(ref.hymn.incipit).toBe('Τὰς ἑσπερινὰς ἡμῶν εὐχάς');
    expect(findHymn(first, '99')).toBeNull();
    expect(catalogMode(catalog, 'ninth')).toBeNull();
  });

  it('exposes no source in the parsed catalog', () => {
    expect(Object.keys(catalog)).toEqual(['modes']);
    expect(JSON.stringify(catalog)).not.toMatch(/https?:\/\/|"source|"url/i);
  });
});

/**
 * `AnastasimatarionGeneratorModesTest`: the generator of the catalog keeps its own list of the eight modes, held here
 * to the app's modes: the same keys in the same order, with `ToneNSun.html` numbered as the mode's number.
 */
describe('the catalog generator’s modes (native AnastasimatarionGeneratorModesTest)', () => {
  it('lists the modes of the app', () => {
    const script = readFileSync(resolve(repo, 'scripts/generate-anastasimatarion-catalog.mjs'), 'utf8');
    const entries = [...script.matchAll(/\{\s*key:\s*'([a-z_]+)',\s*page:\s*'Tone(\d+)Sun\.html'/g)].map(
      (match) => [match[1], Number(match[2])] as const,
    );
    // A script that changed shape must fail here, not pass on no entries.
    expect(entries).toHaveLength(8);
    expect(entries.map(([key]) => key)).toEqual(MODES.map((mode) => mode.key));
    expect(entries.map(([, page]) => page)).toEqual(MODES.map((mode) => mode.number));
  });
});
