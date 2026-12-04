#!/usr/bin/env node
// The app's look, taken from the native sources (ClickUp 1amndjntq98), so the Ionic app keeps no hand-made copy:
//
// - `LbmPalette.kt`'s three palettes (light, dark, high contrast) become `src/app/theme/palettes.json`, every
//   token as `#RRGGBB`, in the data class's own order.
// - Every PNG under `res/drawable` and `res/drawable-nodpi` is copied as it is to `src/assets/drawables/`, and
//   `src/app/theme/drawables.json` lists each one with its density and size in pixels: a `drawable` image is
//   1 dp per pixel (mdpi), a `drawable-nodpi` one is never scaled.
// - The font `res/font/noto_sans_byzantine_music.ttf` is copied to `src/assets/fonts/`.
//
//   node scripts/native-theme.mjs           write all of it
//   node scripts/native-theme.mjs --check   write nothing; fail when anything differs from the native sources
//
// The XML drawables are not copied: the four shapes are CSS classes (`src/theme/shapes.scss`), the drop-down
// arrow is an SVG, and the launcher and notification icons belong to the platform projects.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(ionicDir, '..', 'app', 'src', 'main');
const resDir = join(appDir, 'res');
const paletteFile = join(appDir, 'java', 'com', 'johnchourp', 'learnbyzantinemusic', 'ui', 'theme', 'LbmPalette.kt');
const themeDir = join(ionicDir, 'src', 'app', 'theme');
const drawablesDir = join(ionicDir, 'src', 'assets', 'drawables');
const fontsDir = join(ionicDir, 'src', 'assets', 'fonts');
const FONT = 'noto_sans_byzantine_music.ttf';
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

  const index = {};
  for (const [file, { density, path }] of nativeDrawables()) {
    const bytes = readFileSync(path);
    index[file.slice(0, -'.png'.length)] = { file: `assets/drawables/${file}`, density, ...pngSize(bytes, path) };
    outputs.push([join(drawablesDir, file), bytes]);
  }
  outputs.push([join(themeDir, 'drawables.json'), Buffer.from(`${JSON.stringify(index, null, 2)}\n`)]);
  outputs.push([join(fontsDir, FONT), readFileSync(join(resDir, 'font', FONT))]);

  const problems = [];
  for (const dir of [drawablesDir, fontsDir]) {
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
      `${Object.keys(index).length} drawables and the font.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
