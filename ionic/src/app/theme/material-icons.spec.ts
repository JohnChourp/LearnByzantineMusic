import { MATERIAL_ICONS } from './material-icons';

/**
 * Two of the icons draw a head as a `<circle>` before their path, as @material-design-icons/svg 0.14.15 publishes
 * them. Without it the «Πεντάλεπτο της ημέρας» figure and the quality lesson's voice icon have no head (07 re-check).
 */
describe('MATERIAL_ICONS', () => {
  it('keeps the head circle of the icons Material draws with one', () => {
    expect(MATERIAL_ICONS['md-self-improvement']).toContain("<circle cx='12' cy='6' r='2'/>");
    expect(MATERIAL_ICONS['md-record-voice-over']).toContain("<circle cx='9' cy='9' r='4'/>");
  });
});
