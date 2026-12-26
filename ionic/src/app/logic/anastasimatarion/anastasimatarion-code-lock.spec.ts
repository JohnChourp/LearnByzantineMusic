import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { type JsonObject, isJsonObject, optInt, optString } from '../json/org-json';

import { provenanceProblems } from './anastasimatarion-provenance.testing';
import { ANASTASIMATARION_ASSET_NAME, parseAnastasimatarionCatalog } from './catalog';

const LOCK = 'scripts/anastasimatarion-codes.lock.json';
const NEWCOMER = 'Νέος ύμνος πρώτος στη σειρά';
const CODE = /^\d{2}$/;

/** What a hymn is, never where it is shown. */
interface Identity {
  readonly service: string;
  readonly group: string;
  readonly incipit: string;
  readonly occurrence: number;
}

const identityKey = (identity: Identity): string =>
  JSON.stringify([identity.service, identity.group, identity.incipit, identity.occurrence]);
const describeIdentity = (identity: Identity): string =>
  `«${identity.incipit}» (${identity.service}/${identity.group}${identity.occurrence > 1 ? `, occurrence ${identity.occurrence}` : ''})`;

/** Each mode's hymns in display order, as code and identity, read by the app's own parser. */
function assetHymns(assetText: string): Map<string, [string, Identity][]> {
  return new Map(
    parseAnastasimatarionCatalog(assetText).modes.map((mode) => {
      const seen = new Map<string, number>();
      const hymns = mode.services.flatMap((service) =>
        service.groups.flatMap((group) =>
          group.hymns.map((hymn): [string, Identity] => {
            const shared = JSON.stringify([service.key, group.key, hymn.incipit]);
            const occurrence = (seen.get(shared) ?? 0) + 1;
            seen.set(shared, occurrence);
            return [hymn.code, { service: service.key, group: group.key, incipit: hymn.incipit, occurrence }];
          }),
        ),
      );
      return [mode.key, hymns];
    }),
  );
}

function objects(entry: JsonObject, name: string): JsonObject[] {
  const array = entry[name];
  return Array.isArray(array) ? array.filter(isJsonObject) : [];
}

function identityOf(json: JsonObject): Identity {
  return {
    service: optString(json, 'service', ''),
    group: optString(json, 'group', ''),
    incipit: optString(json, 'incipit', ''),
    occurrence: optInt(json, 'occurrence', 1),
  };
}

/** The native `AnastasimatarionCodeLockTest.validate`, message for message. */
function validate(assetText: string, lockText: string): string[] {
  const problems = provenanceProblems(lockText, LOCK);
  if (problems.some((problem) => problem.endsWith('is not a JSON object'))) return problems;
  const lock = JSON.parse(lockText) as JsonObject;
  if (optInt(lock, 'version', 0) !== 1) problems.push(`${LOCK} is not version 1`);
  const modes = lock['modes'];
  if (!isJsonObject(modes)) return [...problems, `${LOCK} has no modes`];
  const asset = assetHymns(assetText);
  const lockedModes = Object.keys(modes).sort();
  const assetModes = [...asset.keys()].sort();
  if (JSON.stringify(lockedModes) !== JSON.stringify(assetModes)) {
    problems.push(`${LOCK} has the modes [${lockedModes.join(', ')}], the asset [${assetModes.join(', ')}]`);
  }
  for (const [modeKey, hymns] of asset) {
    const entry = modes[modeKey];
    if (isJsonObject(entry)) problems.push(...checkMode(modeKey, hymns, entry));
  }
  return problems;
}

function checkMode(modeKey: string, hymns: [string, Identity][], entry: JsonObject): string[] {
  const problems: string[] = [];
  for (const instruction of ['rename', 'retire']) {
    if (
      objects(entry, instruction).length > 0 ||
      (Array.isArray(entry[instruction]) && (entry[instruction] as unknown[]).length > 0)
    ) {
      problems.push(
        `${modeKey}: pending "${instruction}" in the lock — run the generator, which applies and records it`,
      );
    }
  }
  const locked = new Map<string, Identity>();
  const codeOf = new Map<string, string>();
  for (const hymn of objects(entry, 'hymns')) {
    const code = optString(hymn, 'code', '');
    const identity = identityOf(hymn);
    if (!CODE.test(code)) problems.push(`${modeKey}: locked code "${code}" is not two digits`);
    if (locked.has(code)) problems.push(`${modeKey} ${code}: locked twice`);
    locked.set(code, identity);
    const before = codeOf.get(identityKey(identity));
    codeOf.set(identityKey(identity), code);
    if (before !== undefined)
      problems.push(`${modeKey}: ${describeIdentity(identity)} is locked twice, as ${before} and ${code}`);
  }
  const retired = new Set<string>();
  for (const hymn of objects(entry, 'retired')) {
    const code = optString(hymn, 'code', '');
    if (retired.has(code)) problems.push(`${modeKey} ${code}: retired twice`);
    retired.add(code);
    if (locked.has(code))
      problems.push(`${modeKey} ${code}: both locked and retired — a retired code is never used again`);
  }
  const given = new Set<string>();
  for (const [code, identity] of hymns) {
    if (!CODE.test(code)) problems.push(`${modeKey}: ${describeIdentity(identity)} has code "${code}", not two digits`);
    if (given.has(code)) problems.push(`${modeKey} ${code}: given to two hymns`);
    given.add(code);
    if (retired.has(code)) problems.push(`${modeKey} ${code}: retired, yet ${describeIdentity(identity)} uses it`);
    const lockedCode = codeOf.get(identityKey(identity));
    if (lockedCode === undefined) {
      problems.push(
        `${modeKey} ${code}: ${describeIdentity(identity)} is not in the lock — the generator gives a new hymn the next free code`,
      );
    } else if (lockedCode !== code) {
      problems.push(
        `${modeKey} ${code}: ${describeIdentity(identity)} is locked as ${lockedCode} — its recordings and analysis ` +
          'settings would re-attach to another hymn',
      );
    }
  }
  const present = new Set(hymns.map(([, identity]) => identityKey(identity)));
  for (const [code, identity] of locked) {
    if (!present.has(identityKey(identity))) {
      problems.push(
        `${modeKey} ${code}: the locked hymn ${describeIdentity(identity)} is no longer in the asset — the generator ` +
          'records a removed hymn under "retired"',
      );
    }
  }
  return problems;
}

type Json = any;

const modeOf = (root: Json, key: string): Json => root.modes.find((mode: Json) => mode.key === key);
const groupOf = (mode: Json, key: string): Json =>
  mode.services.flatMap((service: Json) => service.groups).find((group: Json) => group.key === key);
const allHymns = (mode: Json): Json[] =>
  mode.services.flatMap((service: Json) => service.groups.flatMap((group: Json) => group.hymns));

/**
 * A hymn's code never moves to another hymn, ported from the native `AnastasimatarionCodeLockTest` (ClickUp
 * 1amndjntq9d). The code is a permanent key on the user's device: the hymn's recordings folder, found again by its
 * `"<code> "` prefix, and its analysis settings under `hymn:<mode>:<code>`. `scripts/anastasimatarion-codes.lock.json`
 * maps each hymn's identity (service, group, incipit, and occurrence for hymns that share all three) to its code;
 * the shipped asset must match it exactly. Every rule is proven to reject the mistake it exists for.
 */
describe('the hymn codes against their lock (native AnastasimatarionCodeLockTest)', () => {
  const repo = resolve(process.cwd(), '..');
  const assetText = readFileSync(resolve(process.cwd(), 'src/assets/datasets', ANASTASIMATARION_ASSET_NAME), 'utf8');
  const lockText = readFileSync(resolve(repo, LOCK), 'utf8');

  /** The changed JSON, or a failure when the change touched nothing. */
  function mutated(text: string, change: (root: Json) => void): string {
    const json = JSON.parse(text) as Json;
    change(json);
    expect(JSON.stringify(json), 'the change changed nothing: its anchor is not in the file').not.toBe(
      JSON.stringify(JSON.parse(text)),
    );
    return JSON.stringify(json);
  }

  function expectRejects(because: string, files: { asset?: string; lock?: string }): void {
    const problems = validate(files.asset ?? assetText, files.lock ?? lockText);
    expect(
      problems.some((problem) => problem.includes(because)),
      `expected a problem mentioning "${because}", got: ${JSON.stringify(problems.slice(0, 4))}`,
    ).toBe(true);
  }

  it('reads the files themselves', () => {
    const hymns = assetHymns(assetText);
    expect(hymns.size).toBe(8);
    const count = [...hymns.values()].reduce((sum, list) => sum + list.length, 0);
    expect(count).toBeGreaterThanOrEqual(360);
    const modes = (JSON.parse(lockText) as Json).modes;
    expect(Object.values(modes).reduce((sum: number, mode: Json) => sum + mode.hymns.length, 0)).toBe(count);
  });

  it('finds the shipped asset matching the lock', () => {
    expect(validate(assetText, lockText)).toEqual([]);
  });

  it('rejects two hymns that swap codes', () => {
    const swapped = mutated(assetText, (root) => {
      const [a, b] = groupOf(modeOf(root, 'first'), 'stichera_anastasima').hymns;
      [a.code, b.code] = [b.code, a.code];
    });
    expectRejects('«Τὰς ἑσπερινὰς ἡμῶν εὐχάς» (vespers/stichera_anastasima) is locked as 02', { asset: swapped });
  });

  it('rejects a hymn inserted early with every code renumbered', () => {
    const renumbered = mutated(assetText, (root) => {
      const mode = modeOf(root, 'first');
      groupOf(mode, 'stichera_anastasima').hymns.unshift({ code: '00', incipit: NEWCOMER });
      allHymns(mode).forEach((hymn, index) => (hymn.code = String(index + 1).padStart(2, '0')));
    });
    expectRejects(`«${NEWCOMER}» (vespers/stichera_anastasima) is not in the lock`, { asset: renumbered });
    expectRejects('«Τὰς ἑσπερινὰς ἡμῶν εὐχάς» (vespers/stichera_anastasima) is locked as 02', { asset: renumbered });
  });

  it('accepts a new hymn shown early with the next free code', () => {
    const asset = mutated(assetText, (root) => {
      groupOf(modeOf(root, 'first'), 'stichera_anastasima').hymns.unshift({ code: '46', incipit: NEWCOMER });
    });
    const lock = mutated(lockText, (root) => {
      root.modes.first.hymns.push({ code: '46', service: 'vespers', group: 'stichera_anastasima', incipit: NEWCOMER });
    });
    expect(validate(asset, lock)).toEqual([]);
  });

  it('rejects a locked hymn missing from the asset', () => {
    const removed = mutated(assetText, (root) =>
      groupOf(modeOf(root, 'first'), 'stichera_anastasima').hymns.splice(1, 1),
    );
    expectRejects(
      'first 03: the locked hymn «Κυκλώσατε λαοὶ Σιών» (vespers/stichera_anastasima) is no longer in the asset',
      { asset: removed },
    );
  });

  it('never gives out a retired code again', () => {
    const lock = mutated(lockText, (root) => {
      const first = root.modes.first;
      (first.retired ??= []).push(first.hymns.pop());
    });
    expectRejects('first 45: retired, yet', { lock });
  });

  it('rejects a code both locked and retired', () => {
    const lock = mutated(lockText, (root) => {
      const first = root.modes.first;
      (first.retired ??= []).push({ ...first.hymns[0] });
    });
    expectRejects('first 01: both locked and retired', { lock });
  });

  it('rejects a code locked twice', () => {
    const lock = mutated(lockText, (root) => (root.modes.first.hymns[1].code = '01'));
    expectRejects('first 01: locked twice', { lock });
  });

  it('rejects an instruction left in the lock, a sign the generator did not run', () => {
    const lock = mutated(lockText, (root) => (root.modes.first.retire = [{ code: '03' }]));
    expectRejects('first: pending "retire"', { lock });
  });

  it('rejects a code that is not two digits', () => {
    const asset = mutated(assetText, (root) => (groupOf(modeOf(root, 'first'), 'kekragarion').hymns[0].code = '1'));
    expectRejects('has code "1", not two digits', { asset });
  });

  it('keeps the lock free of any source, as the asset', () => {
    const withUrl = lockText.replace('"about": "', '"about": "https://example.org ');
    expect(withUrl).not.toBe(lockText);
    expectRejects('contains a URL', { lock: withUrl });
    expectRejects('forbidden provenance field: source', { lock: mutated(lockText, (root) => (root.source = 'x')) });
    expect(validate(assetText, 'not json at all').some((problem) => problem.includes('not a JSON object'))).toBe(true);
  });

  it('tells the βαρύς twins apart as two hymns', () => {
    const twins = assetHymns(assetText)
      .get('varys')!
      .filter(([, identity]) => identity.incipit === 'Δεῦτε ἀγαλλιασώμεθα τῷ Κυρίῳ');
    expect(twins.map(([code]) => code)).toEqual(['02', '42']);
    expect(identityKey(twins[0][1])).not.toBe(identityKey(twins[1][1]));
  });

  it('tells twins inside one group apart by occurrence', () => {
    const catalog = JSON.stringify({
      version: 1,
      modes: [
        {
          key: 'm',
          services: [
            {
              key: 's',
              groups: [
                {
                  key: 'g',
                  hymns: [
                    { code: '01', incipit: 'X' },
                    { code: '02', incipit: 'X' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(
      assetHymns(catalog)
        .get('m')!
        .map(([, identity]) => identity.occurrence),
    ).toEqual([1, 2]);
  });
});
