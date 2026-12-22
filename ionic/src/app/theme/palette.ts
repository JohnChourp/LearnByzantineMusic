import palettes from './palettes.json';

/**
 * The app's colours (ClickUp 1amndjntq98): the native `LbmPalette`'s three palettes, generated into
 * `palettes.json` by `scripts/native-theme.mjs`, so a colour is still written once, in the Kotlin.
 *
 * Every token becomes a CSS variable, `brownSoft` as `--lbm-brown-soft`, and Ionic's own colours come from the
 * same palette, as the native Material scheme does in `LbmTheme`: a component of either kind cannot end up on
 * different colours.
 */
export type LbmPalette = (typeof palettes)['light'];
export type PaletteName = keyof typeof palettes;
export type ColorToken = { [K in keyof LbmPalette]: LbmPalette[K] extends string ? K : never }[keyof LbmPalette];

export const PALETTES: Readonly<Record<PaletteName, LbmPalette>> = palettes;

/** A colour as its three channels, 0–255, not rounded: what a contrast ratio is measured on. */
export type Rgb = readonly [number, number, number];

/** `#RRGGBB` as its three channels, 0–255. */
export function rgb(hex: string): [number, number, number] {
  const match = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/.exec(hex);
  if (!match) throw new Error(`not a #RRGGBB colour: ${hex}`);
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}

export function toHex(channels: readonly number[]): string {
  return `#${channels.map((c) => Math.round(c).toString(16).padStart(2, '0').toUpperCase()).join('')}`;
}

/** Ionic's own shade (12% black) and tint (10% white) of a colour, as its colour generator makes them. */
export function ionicShade(hex: string): string {
  return toHex(rgb(hex).map((c) => c * 0.88));
}

export function ionicTint(hex: string): string {
  return toHex(rgb(hex).map((c) => c + (255 - c) * 0.1));
}

/** `brownSoft` → `--lbm-brown-soft`. */
export function tokenVariable(token: string): string {
  return `--lbm-${token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** [from] moved toward [to] by [amount] (0–1), each channel rounded: Ionic's `mix`. */
function mix(from: string, to: string, amount: number): string {
  const [a, b] = [rgb(from), rgb(to)];
  return toHex(a.map((c, i) => c + (b[i] - c) * amount));
}

/** The steps Ionic's own components draw with, 50 to 950. */
export const IONIC_STEPS: readonly number[] = Array.from({ length: 19 }, (_, i) => (i + 1) * 50);

/**
 * Ionic's stepped colours for [text] on [background], as its colour generator makes them: a text step is the
 * text moved toward the background by step/1000, a background step the reverse. Ionic's components read these
 * (an alert's title is text step 150, its message step 450), and left unset they fall back to greys made for
 * black text on white.
 */
export function ionicSteps(text: string, background: string): Record<string, string> {
  const steps: Record<string, string> = {};
  for (const step of IONIC_STEPS) {
    steps[`--ion-text-color-step-${step}`] = mix(text, background, step / 1000);
    steps[`--ion-background-color-step-${step}`] = mix(background, text, step / 1000);
    // The older name of the background steps, which some components still read first.
    steps[`--ion-color-step-${step}`] = steps[`--ion-background-color-step-${step}`];
  }
  return steps;
}

function ionicColor(name: string, color: string, contrast: string): Record<string, string> {
  return {
    [`--ion-color-${name}`]: color,
    [`--ion-color-${name}-rgb`]: rgb(color).join(','),
    [`--ion-color-${name}-contrast`]: contrast,
    [`--ion-color-${name}-contrast-rgb`]: rgb(contrast).join(','),
    [`--ion-color-${name}-shade`]: ionicShade(color),
    [`--ion-color-${name}-tint`]: ionicTint(color),
  };
}

/**
 * The CSS variables [palette] paints with: every token, then Ionic's, mapped as `LbmTheme` maps the palette
 * onto Material's scheme. On a dark palette the text on the brand colours is the page ground, not white: the
 * brand there is a light gold.
 */
export function paletteVariables(palette: LbmPalette): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [token, value] of Object.entries(palette)) {
    if (typeof value === 'string') variables[tokenVariable(token)] = value;
  }
  const onAccent = palette.isDark ? palette.pageBg : '#FFFFFF';
  return {
    ...variables,
    // Text and icons on a filled brown or accent; never a fixed white (the native `LbmOnAccent`, ClickUp 1amndjnuyk4).
    '--lbm-on-accent': onAccent,
    ...ionicColor('primary', palette.brown, onAccent),
    ...ionicColor('secondary', palette.brownSoft, onAccent),
    '--ion-background-color': palette.pageBg,
    '--ion-background-color-rgb': rgb(palette.pageBg).join(','),
    '--ion-text-color': palette.textPrimary,
    '--ion-text-color-rgb': rgb(palette.textPrimary).join(','),
    '--ion-item-background': palette.surface,
    '--ion-card-background': palette.surface,
    '--ion-overlay-background-color': palette.surface,
    '--ion-toolbar-background': palette.surface,
    '--ion-toolbar-color': palette.textPrimary,
    '--ion-border-color': palette.outline,
    ...ionicSteps(palette.textPrimary, palette.pageBg),
  };
}

/** WCAG 2.1 relative luminance, with the native `Wcag`'s own constants, on unrounded channels as Compose. */
export function luminance(color: string | Rgb): number {
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = typeof color === 'string' ? rgb(color) : color;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.1 contrast ratio, from 1 to 21. */
export function contrast(a: string | Rgb, b: string | Rgb): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** WCAG AA for normal-size text. */
export const TEXT_AA = 4.5;

/**
 * [color] at [alpha] over the opaque [background], flattened, with float channels as Compose's `compositeOver`:
 * the native contrast tests measure this unrounded colour, so the specs do too.
 */
export function compositeOver(color: string, alpha: number, background: string): Rgb {
  const [front, back] = [rgb(color), rgb(background)];
  return [0, 1, 2].map((i) => front[i] * alpha + back[i] * (1 - alpha)) as unknown as Rgb;
}

/** The four kinds of day of the Ημερολόγιο, as the native `CalendarCelebrationType`. */
export type CelebrationType = 'public_holiday' | 'half_holiday' | 'religious_observance' | 'normal_day';
export const CELEBRATION_TYPES: readonly CelebrationType[] = [
  'public_holiday',
  'half_holiday',
  'religious_observance',
  'normal_day',
];

/** The badge tint of a celebration card, over the card itself (`CelebrationColors.BADGE_TINT_ALPHA`). */
export const BADGE_TINT_ALPHA = 0.16;

export interface CelebrationColors {
  background: string;
  border: string;
  /** The type badge's text. */
  accent: string;
  title: string;
  description: string;
  /** The badge's fill: the accent at {@link BADGE_TINT_ALPHA} over the card, unrounded; `toHex` to paint it. */
  badgeFill: Rgb;
}

/** `celebrationColors`: one card type in one palette. A normal day's badge reads in the secondary text. */
export function celebrationColors(type: CelebrationType, palette: LbmPalette): CelebrationColors {
  const [background, border, accent] = {
    public_holiday: [palette.celebrationPublicBg, palette.celebrationPublicBorder, palette.celebrationPublicAccent],
    half_holiday: [palette.celebrationHalfBg, palette.celebrationHalfBorder, palette.celebrationHalfAccent],
    religious_observance: [
      palette.celebrationReligiousBg,
      palette.celebrationReligiousBorder,
      palette.celebrationReligiousAccent,
    ],
    normal_day: [palette.celebrationNormalBg, palette.celebrationNormalBorder, palette.textSecondary],
  }[type];
  return {
    background,
    border,
    accent,
    title: palette.textPrimary,
    description: palette.textSecondary,
    badgeFill: compositeOver(accent, BADGE_TINT_ALPHA, background),
  };
}
