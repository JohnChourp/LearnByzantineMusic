#!/usr/bin/env node
// The app's look, taken from the native sources (ClickUp 1amndjntq98), so the Ionic app keeps no hand-made copy:
//
// - `LbmPalette.kt`'s three palettes (light, dark, high contrast) become `src/app/theme/palettes.json`, every
//   token as `#RRGGBB`, in the data class's own order.
// - Every PNG under `res/drawable` and `res/drawable-nodpi` is copied as it is to `src/assets/drawables/`, and
//   `src/app/theme/drawables.json` lists each one with its density and size in pixels: a `drawable` image is
//   1 dp per pixel (mdpi), a `drawable-nodpi` one is never scaled.
// - The font `res/font/noto_sans_byzantine_music.ttf` is copied to `src/assets/fonts/`, with its licence
//   `assets/fonts/OFL.txt` (SIL OFL 1.1, which asks every copy of the font to carry it; ClickUp 1amndjnu39r).
// - The colours the XML shapes and the calendar use outside the palette become `src/theme/_native-colors.scss`,
//   and the vector `ic_arrow_drop_down_24` becomes `src/assets/icons/ic_arrow_drop_down_24.svg`.
// - The native `versionName` of `app/build.gradle.kts` becomes `src/app/theme/native-app.json`, for the version the
//   home's footer shows.
//
//   node scripts/native-theme.mjs           write all of it
//   node scripts/native-theme.mjs --check   write nothing; fail when anything differs from the native sources
//
// The four XML shapes are CSS classes (`src/theme/shapes.scss`) on those colours; the launcher and notification
// icons belong to the platform projects.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(ionicDir, '..', 'app', 'src', 'main');
const resDir = join(appDir, 'res');
const gradleFile = join(ionicDir, '..', 'app', 'build.gradle.kts');
const paletteFile = join(appDir, 'java', 'com', 'johnchourp', 'learnbyzantinemusic', 'ui', 'theme', 'LbmPalette.kt');
const themeDir = join(ionicDir, 'src', 'app', 'theme');
const drawablesDir = join(ionicDir, 'src', 'assets', 'drawables');
const fontsDir = join(ionicDir, 'src', 'assets', 'fonts');
const iconsDir = join(ionicDir, 'src', 'assets', 'icons');
const nativeColorsFile = join(ionicDir, 'src', 'theme', '_native-colors.scss');
const VECTORS = ['ic_arrow_drop_down_24'];
// The calendar's own XML colours (`WeeklyModeCalendarScreen`): the selected day, today and the three dots. They have
// a light value only, so they are the same in every theme.
const CALENDAR_COLORS = [
  ['calendar-selected', 'mode_hard_chromatic_blue'],
  ['calendar-today-background', 'weekly_calendar_today_background'],
  ['calendar-today-text', 'weekly_calendar_today_text'],
  ['calendar-dot-public', 'weekly_calendar_dot_public'],
  ['calendar-dot-half', 'weekly_calendar_dot_half'],
  ['calendar-dot-religious', 'weekly_calendar_dot_religious'],
];
const FONT = 'noto_sans_byzantine_music.ttf';
const FONT_LICENCE = 'OFL.txt';
const PALETTES = ['light', 'dark', 'highContrast'];
const DENSITIES = [
  ['drawable', 'mdpi'],
  ['drawable-nodpi', 'nodpi'],
];

/** The three palettes of `LbmPalette.kt`, each with every field of the data class, in its order. */
export function readPalettes(kotlin) {
  const header = /data class LbmPalette\(([\s\S]*?)\n\) \{/.exec(kotlin)?.[1];
  if (header === undefined) throw new Error('LbmPalette.kt: no data class LbmPalette');
  const fields = [...header.matchAll(/^\s*val (\w+): (Color|Boolean),/gm)].map(([, name, type]) => ({ name, type }));
  if (fields.length === 0) throw new Error('LbmPalette.kt: the data class has no fields');
  const palettes = {};
  for (const name of PALETTES) {
    const body = new RegExp(`val ${name} = LbmPalette\\(([\\s\\S]*?)\\n {8}\\)`).exec(kotlin)?.[1];
    if (body === undefined) throw new Error(`LbmPalette.kt: no palette ${name}`);
    const values = {};
    for (const [, field, value] of body.matchAll(/^\s*(\w+) = (Color\(0x[0-9A-Fa-f]{8}\)|true|false),/gm)) {
      if (field in values) throw new Error(`LbmPalette.kt: ${name}.${field} is given twice`);
      values[field] = value;
    }
    const palette = {};
    for (const { name: field, type } of fields) {
      const value = values[field];
      if (value === undefined) throw new Error(`LbmPalette.kt: ${name}.${field} is missing`);
      if (type === 'Boolean') {
        palette[field] = value === 'true';
        continue;
      }
      const argb = /^Color\(0x([0-9A-Fa-f]{8})\)$/.exec(value)?.[1];
      if (!argb) throw new Error(`LbmPalette.kt: ${name}.${field} is not a Color`);
      if (argb.slice(0, 2).toUpperCase() !== 'FF') throw new Error(`LbmPalette.kt: ${name}.${field} is not opaque`);
      palette[field] = `#${argb.slice(2).toUpperCase()}`;
    }
    const extra = Object.keys(values).filter((field) => !fields.some((f) => f.name === field));
    if (extra.length > 0) throw new Error(`LbmPalette.kt: ${name} has fields the class does not: ${extra.join(', ')}`);
    palettes[name] = palette;
  }
  return palettes;
}

/** The one `versionName = "…"` of the native app's Gradle script. */
export function readVersionName(gradle) {
  const names = [...gradle.matchAll(/^\s*versionName\s*=\s*"([^"]+)"/gm)].map(([, name]) => name);
  if (names.length !== 1) throw new Error(`build.gradle.kts: ${names.length} versionName lines, not one`);
  return names[0];
}

/** `<color name="[name]">` of a `colors.xml`, as `#RRGGBB`; an opaque one only. */
export function xmlColor(xml, name, file) {
  const value = new RegExp(`<color name="${name}">#([0-9A-Fa-f]{8})</color>`).exec(xml)?.[1];
  if (!value) throw new Error(`${file}: no colour ${name}`);
  if (value.slice(0, 2).toUpperCase() !== 'FF') throw new Error(`${file}: ${name} is not opaque`);
  return `#${value.slice(2).toUpperCase()}`;
}

/** The literal stroke colour of a shape drawable, as `#RRGGBB`. */
export function shapeStroke(xml, file) {
  const value = /<stroke[^>]*android:color="#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})"/.exec(xml)?.[1];
  if (!value) throw new Error(`${file}: no literal stroke colour`);
  if (value.length === 8 && value.slice(0, 2).toUpperCase() !== 'FF') throw new Error(`${file}: a translucent stroke`);
  return `#${value.slice(-6).toUpperCase()}`;
}

/** A vector drawable of one filled path as SVG; anything richer is refused rather than drawn wrong. */
export function vectorToSvg(xml, file) {
  const attr = (name) => new RegExp(`android:${name}="([^"]*)"`).exec(xml)?.[1];
  const [width, height, viewportWidth, viewportHeight] = ['width', 'height', 'viewportWidth', 'viewportHeight'].map(
    (name) => attr(name),
  );
  const paths = [...xml.matchAll(/<path\b([^>]*)\/>/g)].map(([, attributes]) => attributes);
  if (paths.length !== 1 || /<(group|clip-path|gradient)\b/.test(xml)) throw new Error(`${file}: not a single path`);
  const fill = /android:fillColor="#([0-9A-Fa-f]{6})"/.exec(paths[0])?.[1];
  const data = /android:pathData="([^"]*)"/.exec(paths[0])?.[1];
  if (!fill || !data || /android:(strokeColor|fillAlpha|fillType)=/.test(paths[0])) {
    throw new Error(`${file}: the path is not a plain opaque fill`);
  }
  if (![width, height].every((v) => /^\d+dp$/.test(v ?? '')) || !viewportWidth || !viewportHeight) {
    throw new Error(`${file}: no size in dp or no viewport`);
  }
  return (
    `<!-- Generated from res/drawable/${file.split('/').pop()} by scripts/native-theme.mjs. -->\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${parseInt(width, 10)}" height="${parseInt(height, 10)}" ` +
    `viewBox="0 0 ${viewportWidth} ${viewportHeight}"><path fill="#${fill.toUpperCase()}" d="${data}"/></svg>\n`
  );
}

/** Width and height of a PNG, from its IHDR chunk. */
export function pngSize(bytes, file) {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || signature.some((b, i) => bytes[i] !== b) || bytes.toString('latin1', 12, 16) !== 'IHDR') {
    throw new Error(`${file} is not a PNG`);
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** Every native PNG: [name, density, source path], sorted by name; a name in both folders is refused. */
function nativeDrawables() {
  const found = new Map();
  for (const [folder, density] of DENSITIES) {
    for (const file of readdirSync(join(resDir, folder)).filter((f) => f.endsWith('.png'))) {
      if (found.has(file)) throw new Error(`${file} is in more than one drawable folder`);
      found.set(file, { density, path: join(resDir, folder, file) });
    }
  }
  return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function main() {
  const check = process.argv.includes('--check');
  // Every output: [path, bytes]. Folders that hold only copies must hold nothing else.
  const outputs = [];
  const palettes = readPalettes(readFileSync(paletteFile, 'utf8'));
  outputs.push([join(themeDir, 'palettes.json'), Buffer.from(`${JSON.stringify(palettes, null, 2)}\n`)]);
  const versionName = readVersionName(readFileSync(gradleFile, 'utf8'));
  outputs.push([join(themeDir, 'native-app.json'), Buffer.from(`${JSON.stringify({ versionName }, null, 2)}\n`)]);

  const index = {};
  for (const [file, { density, path }] of nativeDrawables()) {
    const bytes = readFileSync(path);
    index[file.slice(0, -'.png'.length)] = { file: `assets/drawables/${file}`, density, ...pngSize(bytes, path) };
    outputs.push([join(drawablesDir, file), bytes]);
  }
  outputs.push([join(themeDir, 'drawables.json'), Buffer.from(`${JSON.stringify(index, null, 2)}\n`)]);
  outputs.push([join(fontsDir, FONT), readFileSync(join(resDir, 'font', FONT))]);
  outputs.push([join(fontsDir, FONT_LICENCE), readFileSync(join(appDir, 'assets', 'fonts', FONT_LICENCE))]);

  for (const name of VECTORS) {
    const file = join(resDir, 'drawable', `${name}.xml`);
    outputs.push([join(iconsDir, `${name}.svg`), Buffer.from(vectorToSvg(readFileSync(file, 'utf8'), file))]);
  }
  const lightColors = join(resDir, 'values', 'colors.xml');
  const nightColors = join(resDir, 'values-night', 'colors.xml');
  const spinner = join(resDir, 'drawable', 'eight_modes_spinner_bg.xml');
  const calloutBorder = 'first_mode_theory_callout_border';
  outputs.push([
    nativeColorsFile,
    Buffer.from(
      [
        '// Generated by scripts/native-theme.mjs from the native resources; do not edit.',
        '// The colours the XML shapes use that the palette has no token for (src/theme/shapes.scss).',
        `$callout-border-light: ${xmlColor(readFileSync(lightColors, 'utf8'), calloutBorder, lightColors)};`,
        `$callout-border-night: ${xmlColor(readFileSync(nightColors, 'utf8'), calloutBorder, nightColors)};`,
        `$search-field-stroke: ${shapeStroke(readFileSync(spinner, 'utf8'), spinner)};`,
        '// The colours of the calendar itself, the same in every theme (src/app/pages/calendar).',
        ...CALENDAR_COLORS.map(
          ([name, color]) => `$${name}: ${xmlColor(readFileSync(lightColors, 'utf8'), color, lightColors)};`,
        ),
        '',
      ].join('\n'),
    ),
  ]);

  const problems = [];
  for (const dir of [drawablesDir, fontsDir, iconsDir]) {
    let present = [];
    try {
      present = readdirSync(dir);
    } catch {
      // Not there yet: written below, or reported as missing files.
    }
    for (const file of present) {
      if (!outputs.some(([path]) => path === join(dir, file))) {
        problems.push(`${join(dir, file)} is not in the native resources`);
      }
    }
  }
  for (const [path, bytes] of outputs) {
    if (!check) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, bytes);
      continue;
    }
    let current;
    try {
      current = readFileSync(path);
    } catch {
      // A missing file differs too.
    }
    if (!current?.equals(bytes)) problems.push(`${path} is not what the native sources give`);
  }
  if (problems.length > 0) {
    console.error(
      `${problems.join('\n')}\nRun node scripts/native-theme.mjs (and remove what the native app no longer has).`,
    );
    process.exit(1);
  }
  console.log(
    `${check ? 'Checked' : 'Wrote'} ${PALETTES.length} palettes of ${Object.keys(palettes.light).length} tokens, ` +
      `${Object.keys(index).length} drawables, ${VECTORS.length} vector, the shapes' colours, the font and ` +
      `version ${versionName}.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
