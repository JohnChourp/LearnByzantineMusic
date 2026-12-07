import type { TranspileParams } from '@jsverse/transloco';

import { normalizeSearchText } from '../logic/search/search-normalizer';

import { AndroidFormatTranspiler, asText } from './transloco';

/** The texts' symbols are drawn as text on iOS too, as Android draws them (07 before | after, iPhone item 20). */
describe('asText', () => {
  it('marks every bare ▶ for text presentation', () => {
    expect(asText('Πάτησε ▶ ή ▶')).toBe('Πάτησε ▶︎ ή ▶︎');
  });

  it('leaves a ▶ that already has a selector, and every other symbol, as it is', () => {
    expect(asText('▶︎ ▶️')).toBe('▶︎ ▶️');
    expect(asText('Πα → Βου · ♪ ✓')).toBe('Πα → Βου · ♪ ✓');
  });

  it('applies to a translated text after its arguments are filled in', () => {
    const transpiler = new AndroidFormatTranspiler();
    const value = transpiler.transpile({ value: '%1$s ▶', params: { args: ['Πάτησε'] } } as unknown as TranspileParams);
    expect(value).toBe('Πάτησε ▶︎');
  });

  it('is invisible to the search: a marked text is found as the bare one is', () => {
    expect(normalizeSearchText(asText('Πάτησε ▶ για'))).toBe(normalizeSearchText('Πάτησε ▶ για'));
  });
});
