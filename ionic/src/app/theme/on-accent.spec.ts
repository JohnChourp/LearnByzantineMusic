import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { contrast, type LbmPalette, PALETTES, paletteVariables, TEXT_AA } from './palette';

/** Every accent the app fills and writes on. */
const FILLED_ACCENTS = [
  'brown',
  'brownSoft',
  'measureBar',
  'accentGoldContent',
  'accentPurpleContent',
  'accentBlueContent',
  'accentOrangeContent',
] as const satisfies readonly (keyof LbmPalette)[];

/** Every stylesheet under [dir]. */
function stylesheets(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return stylesheets(path);
    return name.endsWith('.scss') ? [path] : [];
  });
}

/**
 * The fixed whites that are right as they are, by file: the white paper under the neume drawings, whose ink is dark;
 * the calendar's selected day, on a blue that does not follow the theme; the framework dialogs' own colours; the
 * pages that hold the light half of an `--…-on-brown` of their own; and the toggle's fallback.
 */
const FIXED_WHITES: Record<string, number> = {
  'app/pages/calendar/calendar-month-card.component.scss': 2,
  'app/pages/daily-practice/daily-practice.page.scss': 1,
  'app/pages/ear-trainer/ear-trainer.page.scss': 1,
  'app/pages/home/home.page.scss': 1,
  'app/pages/lectern-reader/ison-bar.component.scss': 1,
  'app/pages/lectern-reader/lectern-reader.page.scss': 1,
  'app/pages/lectern/lectern.page.scss': 1,
  'app/pages/lessons/climbing/climbing-row.component.scss': 1,
  'app/pages/lessons/climbing/climbing.page.scss': 1,
  'app/pages/lessons/intervals/intervals.page.scss': 2,
  'app/pages/lessons/quality/quality-example.component.scss': 1,
  'app/pages/lessons/quality/quality.page.scss': 2,
  'app/pages/lessons/testimonies/testimonies.page.scss': 1,
  'app/pages/lessons/time/time.page.scss': 1,
  'app/pages/showcase/showcase.page.scss': 1,
  'theme/controls.scss': 1,
  'theme/lesson-parts.scss': 1,
  'theme/overlays.scss': 3,
};

// Text and icons on a filled accent, as the native `OnAccentContrastTest` (ClickUp 1amndjnuyk4): a fixed white
// measured 1.8:1 on the dark theme's light gold and 1.36:1 in high contrast.
describe('text and icons on a filled accent', () => {
  it('read on every accent of every palette', () => {
    for (const [name, palette] of Object.entries(PALETTES)) {
      const ink = paletteVariables(palette)['--lbm-on-accent'];
      for (const accent of FILLED_ACCENTS) {
        expect(contrast(ink, palette[accent]), `${name}/${accent}`).toBeGreaterThanOrEqual(TEXT_AA);
      }
    }
  });

  it('would not, in the white that shipped, on the dark palettes', () => {
    for (const palette of [PALETTES.dark, PALETTES.highContrast]) {
      for (const accent of FILLED_ACCENTS) expect(contrast('#FFFFFF', palette[accent]), accent).toBeLessThan(TEXT_AA);
    }
  });

  it('take no fixed white: they take --lbm-on-accent, and a white ground is added above', () => {
    const src = resolve(process.cwd(), 'src');
    const found: Record<string, number> = {};
    for (const path of stylesheets(src)) {
      const rules = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      const whites = rules.match(/#fff(?:fff)?\b|:\s*white\b/gi)?.length ?? 0;
      if (whites > 0) found[relative(src, path).split(sep).join('/')] = whites;
    }
    expect(found).toEqual(FIXED_WHITES);
  });
});
