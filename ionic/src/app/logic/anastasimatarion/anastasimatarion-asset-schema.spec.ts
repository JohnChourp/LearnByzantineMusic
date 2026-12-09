import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { provenanceProblems } from './anastasimatarion-provenance.testing';
import { ANASTASIMATARION_ASSET_NAME } from './catalog';

/**
 * The confidential policy on the hymn catalog, ported from the native `AnastasimatarionAssetSchemaTest` (ClickUp
 * 1amndjntq9d): `anastasimatarion_v1.json` carries no provenance, no `source` / `url`-like key on any object and no
 * `http(s)://` anywhere, the εορτολόγιο's rule. The shipped asset must pass, and every rule must reject something:
 * each change below is made to the real asset and names the message it expects.
 */
describe('the shipped hymn catalog carries no provenance (native AnastasimatarionAssetSchemaTest)', () => {
  // The asset stays with the native app; `scripts/copy-datasets.mjs` copies this file into the Ionic build.
  const assetText = readFileSync(
    resolve(process.cwd(), '..', 'app/src/main/assets', ANASTASIMATARION_ASSET_NAME),
    'utf8',
  );
  const validate = (text: string): string[] => provenanceProblems(text, ANASTASIMATARION_ASSET_NAME);

  /** A change is rejected, for the stated reason; a change that changes nothing proves nothing. */
  function expectRejects(because: string, transform: (text: string) => string): void {
    const mutated = transform(assetText);
    expect(mutated, 'the change changed nothing: its anchor is not in the asset').not.toBe(assetText);
    const problems = validate(mutated);
    expect(
      problems.some((problem) => problem.includes(because)),
      `expected a problem mentioning "${because}", got: ${JSON.stringify(problems.slice(0, 3))}`,
    ).toBe(true);
  }

  it('reads the asset itself', () => {
    expect(assetText.length).toBeGreaterThan(20_000);
    expect(assetText.trimStart().startsWith('{')).toBe(true);
    expect((JSON.parse(assetText) as { modes: unknown[] }).modes).toHaveLength(8);
  });

  it('finds no provenance in the shipped asset', () => {
    expect(validate(assetText)).toEqual([]);
  });

  it('rejects a source object', () => {
    expectRejects('forbidden provenance field: source', (text) =>
      text.replace('"version": 1,', '"version": 1,\n "source": {"title": "x"},'),
    );
  });

  it('rejects a url key, even inside a hymn', () => {
    expectRejects('forbidden provenance field: url', (text) =>
      text.replace('"incipit":', '"url": "somewhere", "incipit":'),
    );
  });

  it('rejects a URL anywhere in the text, even under an allowed key', () => {
    expectRejects('contains a URL', (text) => text.replace('"code":', '"remark": "https://example.org", "code":'));
  });

  it('rejects a file that is not JSON without throwing', () => {
    expect(validate('not json at all').some((problem) => problem.includes('not a JSON object'))).toBe(true);
  });
});
