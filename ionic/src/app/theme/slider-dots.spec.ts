import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { BASE_SHIFT_MAX_MORIA, BASE_SHIFT_MIN_MORIA } from '../logic/music/base-shift';
import { FONT_STEPS } from '../settings/app-font-scale';

/** Every template under [dir], with its path. */
function templates(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return templates(path);
    return name.endsWith('.html') ? [path] : [];
  });
}

const app = resolve(process.cwd(), 'src/app');
const shared = readFileSync(resolve(process.cwd(), 'src/theme/controls.scss'), 'utf8');

/** The `<ion-range …>` tags of the stepped sliders in every template, with the template's path. */
function steppedSliders(): { path: string; tag: string }[] {
  return templates(app).flatMap((path) =>
    readFileSync(path, 'utf8')
      .split('<ion-range')
      .slice(1)
      .map((range) => ({ path, tag: range.slice(0, range.indexOf('>')) }))
      .filter(({ tag }) => tag.includes('lbm-slider--steps')),
  );
}

/** The steps that [rule]'s `--dots` draws in [scss]. */
function dots(scss: string, rule: string): number {
  return Number(new RegExp(`${rule} \\{\\s+--dots: #\\{slider-dots\\.dots\\((\\d+)\\)\\}`).exec(scss)?.[1]);
}

// Material 3's step dots, as `theme/controls.scss` draws them (ClickUp 1amndjnutgg): Ionic's own ticks sat on the
// track's very ends, so a stepped slider never asks for them, and it takes a count of dots, shared or its own.
describe('the stepped sliders', () => {
  it('draw no Ionic ticks, and each has its dots', () => {
    const sliders = steppedSliders();
    expect(sliders.length).toBeGreaterThanOrEqual(6);
    for (const { path, tag } of sliders) {
      expect(tag, path).toContain('[ticks]="false"');
      expect(tag, path).toMatch(/lbm-slider--(moria|font)\b|slider--speed\b/);
    }
  });

  it('share a dot for every step', () => {
    expect(dots(shared, 'ion-range\\.lbm-slider--moria')).toBe(BASE_SHIFT_MAX_MORIA - BASE_SHIFT_MIN_MORIA);
    expect(dots(shared, 'ion-range\\.lbm-slider--font')).toBe(FONT_STEPS.length - 1);
  });
});
