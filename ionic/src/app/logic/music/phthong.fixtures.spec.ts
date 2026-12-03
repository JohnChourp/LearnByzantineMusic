import fixture from '../fixtures/music-phthong.json';

import { PHTHONG_DISPLAY, PHTHONG_NAMES, parsePhthong, Phthong, type PhthongName } from './phthong';

/** `PhthongTest`, `PhthongRenderingParityTest`, `PhthongNamesAreFrozenTest`, `OnePhthongModelTest`. */
describe('φθόγγοι against the Kotlin fixtures', () => {
  const data = fixture.data;
  const byLabel = new Map(data.labels.map((l) => [l.label, new Phthong(l.name as PhthongName, l.octave)] as const));

  it('keeps the frozen names, their order and their letters', () => {
    expect(PHTHONG_NAMES.map((name) => ({ name, ...PHTHONG_DISPLAY[name] }))).toEqual(data.names);
  });

  it('renders every φθόγγος at every octave the same way', () => {
    expect(data.labels.map((l) => new Phthong(l.name as PhthongName, l.octave).label)).toEqual(
      data.labels.map((l) => l.label),
    );
  });

  it('parses every label and refuses every non-label the same way', () => {
    expect(
      data.parse.map(([input]) => {
        const parsed = parsePhthong(input as string);
        return [input, parsed && { name: parsed.name, octave: parsed.octave }];
      }),
    ).toEqual(data.parse);
  });

  it('steps up and orders across octaves the same way', () => {
    expect(data.next.map(([label]) => [label, byLabel.get(label)!.next().label])).toEqual(data.next);
    const sorted = data.sorted.input.map((label) => byLabel.get(label)!).sort((a, b) => a.compareTo(b));
    expect(sorted.map((p) => p.label)).toEqual(data.sorted.sorted);
  });
});
