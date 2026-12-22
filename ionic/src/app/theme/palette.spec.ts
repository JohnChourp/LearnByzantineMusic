import {
  CELEBRATION_TYPES,
  type LbmPalette,
  PALETTES,
  type Rgb,
  type PaletteName,
  TEXT_AA,
  celebrationColors,
  compositeOver,
  contrast,
  ionicShade,
  ionicSteps,
  ionicTint,
  luminance,
  paletteVariables,
  rgb,
  tokenVariable,
} from './palette';

/**
 * The native palette checks (`GenusContrastTest`, `CalendarCelebrationContrastTest`, ClickUp 1amndjntq98) on the
 * palettes the Ionic app paints with: WCAG 2.1 contrast computed, not judged by eye.
 */
const palettes = Object.entries(PALETTES) as [PaletteName, LbmPalette][];

/** Hue angle in degrees, 0–360. */
function hue(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta < 1e-6) return 0;
  const h =
    max === r ? 60 * (((g - b) / delta) % 6) : max === g ? 60 * ((b - r) / delta + 2) : 60 * ((r - g) / delta + 4);
  return (h + 360) % 360;
}

function hueSeparation(a: string, b: string): number {
  const d = Math.abs(hue(a) - hue(b));
  return Math.min(d, 360 - d);
}

function genusPairs(p: LbmPalette): [string, string, string][] {
  return [
    ['gold', p.accentGoldContent, p.accentGoldContainer],
    ['purple', p.accentPurpleContent, p.accentPurpleContainer],
    ['blue', p.accentBlueContent, p.accentBlueContainer],
    ['orange', p.accentOrangeContent, p.accentOrangeContainer],
  ];
}

/** A described pair of colours: text, then what it sits on. */
type Pair = [string, string | Rgb, string | Rgb];

/** Every pair below [threshold], described; empty when all of them pass. */
function failures(pairs: Pair[], threshold = TEXT_AA): string[] {
  return pairs
    .map(([what, a, b]) => [what, contrast(a, b)] as const)
    .filter(([, ratio]) => ratio < threshold)
    .map(([what, ratio]) => `${what} is ${ratio.toFixed(2)}:1, needs ${threshold}:1`);
}

describe('the palettes', () => {
  it('computes contrast correctly', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 2);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 3);
    expect(contrast('#000000', '#FFFFFF')).toBe(contrast('#FFFFFF', '#000000'));
  });

  it('keeps every genus accent readable on its own container, on the page and on cards', () => {
    const pairs = palettes.flatMap(([name, p]) =>
      genusPairs(p).flatMap(([genus, content, container]): [string, string, string][] => [
        [`${name}/${genus} on its container`, content, container],
        [`${name}/${genus} on the page`, content, p.pageBg],
        [`${name}/${genus} on a card`, content, p.surface],
      ]),
    );
    expect(pairs).toHaveLength(36);
    expect(failures(pairs)).toEqual([]);
  });

  it('keeps the four genus accents apart, by 20° of hue or 1.5:1 of lightness', () => {
    const collapsed: string[] = [];
    for (const [name, p] of palettes) {
      const accents = genusPairs(p);
      accents.forEach(([a, colorA], i) => {
        for (const [b, colorB] of accents.slice(i + 1)) {
          if (colorA === colorB || (hueSeparation(colorA, colorB) < 20 && contrast(colorA, colorB) < 1.5)) {
            collapsed.push(`${name}: ${a} and ${b}`);
          }
        }
      });
    }
    expect(collapsed).toEqual([]);
  });

  it('keeps body text and the brand colour readable everywhere', () => {
    const pairs = palettes.flatMap(([name, p]): [string, string, string][] => [
      [`${name}/primary on page`, p.textPrimary, p.pageBg],
      [`${name}/primary on surface`, p.textPrimary, p.surface],
      [`${name}/secondary on page`, p.textSecondary, p.pageBg],
      [`${name}/secondary on surface`, p.textSecondary, p.surface],
      [`${name}/brand on page`, p.brown, p.pageBg],
      [`${name}/brand on surface`, p.brown, p.surface],
      [`${name}/brand on primaryContainer`, p.brown, p.primaryContainer],
    ]);
    expect(failures(pairs)).toEqual([]);
  });

  it('makes high contrast higher than dark, at 15:1 at least', () => {
    const dark = contrast(PALETTES.dark.textPrimary, PALETTES.dark.pageBg);
    const high = contrast(PALETTES.highContrast.textPrimary, PALETTES.highContrast.pageBg);
    expect(high).toBeGreaterThan(dark);
    expect(high).toBeGreaterThanOrEqual(15);
  });

  it('keeps the light palette as it shipped', () => {
    expect(PALETTES.light).toMatchObject({
      brown: '#7A4E24',
      pageBg: '#F6F2EA',
      surface: '#FFFCF7',
      textPrimary: '#2F251A',
      textSecondary: '#655644',
      accentBlueContent: '#0D47A1',
      accentPurpleContent: '#6A1B9A',
      accentOrangeContent: '#D0301C',
      isDark: false,
    });
  });

  it('paints the dark palettes dark, and the light one light', () => {
    for (const p of [PALETTES.dark, PALETTES.highContrast]) {
      expect(p.isDark).toBe(true);
      expect(luminance(p.pageBg)).toBeLessThan(luminance(p.textPrimary));
      expect(luminance(p.pageBg)).toBeLessThan(0.05);
    }
    expect(luminance(PALETTES.light.pageBg)).toBeGreaterThan(luminance(PALETTES.light.textPrimary));
  });

  it('gives each palette its own background and text', () => {
    expect(new Set(palettes.map(([, p]) => p.pageBg)).size).toBe(3);
    expect(new Set(palettes.map(([, p]) => p.textPrimary)).size).toBe(3);
  });
});

describe('the calendar celebration cards', () => {
  it('are readable in every palette', () => {
    const pairs = palettes.flatMap(([name, p]) =>
      CELEBRATION_TYPES.flatMap((type): Pair[] => {
        const c = celebrationColors(type, p);
        return [
          [`${name}/${type}: title on card`, c.title, c.background],
          [`${name}/${type}: description on card`, c.description, c.background],
          [`${name}/${type}: badge text on badge`, c.accent, c.badgeFill],
        ];
      }),
    );
    expect(pairs).toHaveLength(36);
    expect(failures(pairs)).toEqual([]);
  });

  it('would reject the card that shipped light in dark mode', () => {
    expect(contrast(PALETTES.dark.textPrimary, '#FFF1F1')).toBeLessThan(TEXT_AA);
  });

  it('are dark in the dark palettes', () => {
    for (const p of [PALETTES.dark, PALETTES.highContrast]) {
      for (const type of CELEBRATION_TYPES) {
        expect(luminance(celebrationColors(type, p).background), type).toBeLessThan(0.05);
      }
    }
  });

  it('keep their light colours', () => {
    expect(PALETTES.light).toMatchObject({
      celebrationPublicBg: '#FFF1F1',
      celebrationPublicBorder: '#F3BBBB',
      celebrationHalfBg: '#FFF7ED',
      celebrationReligiousBg: '#F1F7FF',
      celebrationNormalBg: '#F9FAFC',
    });
  });
});

describe('the CSS variables of a palette', () => {
  it('names every colour token and maps Ionic onto the palette as LbmTheme does', () => {
    const light = paletteVariables(PALETTES.light);
    expect(tokenVariable('brownSoft')).toBe('--lbm-brown-soft');
    expect(light['--lbm-page-bg']).toBe('#F6F2EA');
    expect(light['--lbm-is-dark']).toBeUndefined();
    expect(Object.keys(light).filter((k) => k.startsWith('--lbm-'))).toHaveLength(38);
    expect(light['--ion-color-primary']).toBe('#7A4E24');
    expect(light['--ion-color-primary-contrast']).toBe('#FFFFFF');
    expect(light['--lbm-on-accent']).toBe('#FFFFFF');
    expect(light['--ion-background-color']).toBe('#F6F2EA');
    expect(light['--ion-text-color']).toBe('#2F251A');

    // On a dark palette the brand is a light gold: its text is the page ground, not white.
    const dark = paletteVariables(PALETTES.dark);
    expect(dark['--ion-color-primary-contrast']).toBe(PALETTES.dark.pageBg);
    expect(dark['--lbm-on-accent']).toBe(PALETTES.dark.pageBg);
    expect(contrast(dark['--ion-color-primary'], dark['--ion-color-primary-contrast'])).toBeGreaterThanOrEqual(TEXT_AA);
  });

  it('makes shades and tints as Ionic does', () => {
    expect(ionicShade('#3880FF')).toBe('#3171E0');
    expect(ionicTint('#3880FF')).toBe('#4C8DFF');
    expect(compositeOver('#000000', 0.5, '#FFFFFF')).toEqual([127.5, 127.5, 127.5]);
  });

  it('makes the stepped colours as Ionic does, so its components follow the palette', () => {
    // Ionic's own md dark palette: white text on #121212.
    const steps = ionicSteps('#FFFFFF', '#121212');
    expect(steps['--ion-text-color-step-50']).toBe('#F3F3F3');
    expect(steps['--ion-text-color-step-150']).toBe('#DBDBDB');
    expect(steps['--ion-background-color-step-50']).toBe('#1E1E1E');
    expect(steps['--ion-color-step-50']).toBe('#1E1E1E');
    expect(Object.keys(steps)).toHaveLength(57);

    // An alert's title is text step 150 on the overlay: readable in every palette.
    for (const [name, p] of palettes) {
      const title = paletteVariables(p)['--ion-text-color-step-150'];
      expect(contrast(title, p.surface), name).toBeGreaterThanOrEqual(TEXT_AA);
    }
  });
});
