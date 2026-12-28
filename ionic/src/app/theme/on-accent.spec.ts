import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { compositeOver, contrast, type LbmPalette, PALETTES, paletteVariables, TEXT_AA } from './palette';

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

/** A fixed white, in any of the ways a stylesheet can spell one; `white-space` is not one. */
const FIXED_WHITE = /#fff(?:fff)?\b|\bwhite\b(?!-)|\brgba?\(\s*255[\s,]+255[\s,]+255\b/gi;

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
  'app/pages/lessons/testimonies/testimony-rows.scss': 1,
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
      const whites = rules.match(FIXED_WHITE)?.length ?? 0;
      if (whites > 0) found[relative(src, path).split(sep).join('/')] = whites;
    }
    expect(found).toEqual(FIXED_WHITES);
  });

  it('are guarded in every spelling of white', () => {
    for (const rule of ['color: #fff;', 'color: #FFFFFF;', 'border: 1px solid white;', 'color: rgb(255 255 255);']) {
      expect(rule.match(FIXED_WHITE), rule).toHaveLength(1);
    }
    for (const rule of ['white-space: nowrap;', 'color: #fffcf7;', 'color: var(--lbm-on-accent);']) {
      expect(rule.match(FIXED_WHITE), rule).toBeNull();
    }
  });

  it('but the player’s spinner, on the disabled button, is the brown', () => {
    // Shown only while the button is disabled, on the primary text at 10 %. A graphic needs 3:1.
    for (const [name, palette] of Object.entries(PALETTES)) {
      const ground = compositeOver(palette.textPrimary, 0.1, palette.surface);
      expect(contrast(palette.brown, ground), name).toBeGreaterThanOrEqual(3);
      expect(contrast(paletteVariables(palette)['--lbm-on-accent'], ground), name).toBeLessThan(3);
    }
    const card = resolve(process.cwd(), 'src/app/recordings/player-card/recording-player-card.scss');
    expect(readFileSync(card, 'utf8')).toMatch(/ion-spinner \{[^}]*color: var\(--lbm-brown\);/);
  });
});
