#!/usr/bin/env node
// The native preferences registry, `prefs/AppPrefs.kt`, as `src/app/prefs/native-prefs.json` (ClickUp 1amndjntq99):
// every SharedPreferences file (store) with its file name, and every key with its stored name, store, type and
// whether it travels in «Δεδομένα μάθησης». The names are frozen on users' phones, so the Ionic app takes them from
// here and never types one by hand; a key the native app adds and this file lacks fails `--check`.
//
// A family of keys keeps its placeholder in the name (`mode_base_shift_moria_<modeKey>`), with its fixed prefix or
// suffix beside it, so the move of a user's data can tell which family an old key belongs to.
//
//   node scripts/native-prefs.mjs           write the file
//   node scripts/native-prefs.mjs --check   write nothing; fail when it differs from AppPrefs.kt
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const prefsFile = join(
  ionicDir,
  '..',
  'app',
  'src',
  'main',
  'java',
  'com',
  'johnchourp',
  'learnbyzantinemusic',
  'prefs',
  'AppPrefs.kt',
);
const outputFile = join(ionicDir, 'src', 'app', 'prefs', 'native-prefs.json');

/** The stores of `enum class Store`: the enum name and the file name, in declaration order. */
export function readStores(kotlin) {
  const body = /enum class Store\(val fileName: String\) \{([\s\S]*?)\n {4}\}/.exec(kotlin)?.[1];
  if (body === undefined) throw new Error('AppPrefs.kt: no enum class Store');
  const stores = [...body.matchAll(/^\s*([A-Z_]+)\("([a-z0-9_]+)"\),?$/gm)].map(([, name, fileName]) => ({
    name,
    fileName,
  }));
  if (stores.length === 0) throw new Error('AppPrefs.kt: Store has no entries');
  return stores;
}

/** Every `val X = Key(...)`, its name resolved against the file's `const val`s, in the order of `all`. */
export function readKeys(kotlin, stores) {
  const consts = Object.fromEntries([...kotlin.matchAll(/const val (\w+) = "([^"]*)"/g)].map(([, n, v]) => [n, v]));
  const resolve = (raw, id) =>
    raw.replace(/\$(\w+)/g, (_, constName) => {
      if (!(constName in consts)) throw new Error(`AppPrefs.kt: ${id} names an unknown constant ${constName}`);
      return consts[constName];
    });
  const declared = new Map();
  for (const [, id, body] of kotlin.matchAll(/val (\w+) = Key\(([\s\S]*?)\n {4}\)/g)) {
    const field = (name) => new RegExp(`^\\s*${name} = ([^\\n]*?),?$`, 'm').exec(body)?.[1];
    const name = /^"([^"]*)"$/.exec(field('name') ?? '')?.[1];
    const store = /^Store\.([A-Z_]+)$/.exec(field('store') ?? '')?.[1];
    const type = /^Type\.([A-Z_]+)$/.exec(field('type') ?? '')?.[1];
    const exportValue = /^Export\.([A-Z_]+)$/.exec(field('export') ?? '')?.[1];
    if (!name || !store || !type || !exportValue) throw new Error(`AppPrefs.kt: ${id} lacks a plain name, store, type or export`);
    if (!stores.some((s) => s.name === store)) throw new Error(`AppPrefs.kt: ${id} is in an unknown store ${store}`);
    declared.set(id, { id, name: resolve(name, id), store, type, export: exportValue });
  }
  const all = /val all: List<Key> = listOf\(([\s\S]*?)\)/.exec(kotlin)?.[1];
  if (all === undefined) throw new Error('AppPrefs.kt: no list `all`');
  const order = [...all.matchAll(/(\w+),/g)].map(([, id]) => id);
  const missing = [...declared.keys()].filter((id) => !order.includes(id));
  if (missing.length > 0) throw new Error(`AppPrefs.kt: ${missing.join(', ')} not in \`all\``);
  return order.map((id) => {
    const key = declared.get(id);
    if (!key) throw new Error(`AppPrefs.kt: \`all\` names ${id}, which is not a Key`);
    return key;
  });
}

/** The registry as JSON, as the app reads it. */
export function registryJson(kotlin) {
  const stores = readStores(kotlin);
  const keys = readKeys(kotlin, stores);
  const names = new Set();
  for (const { name } of keys) {
    if (names.has(name)) throw new Error(`AppPrefs.kt: ${name} is declared twice`);
    names.add(name);
  }
  return `${JSON.stringify({ stores, keys }, null, 2)}\n`;
}

function main() {
  const check = process.argv.includes('--check');
  const json = registryJson(readFileSync(prefsFile, 'utf8'));
  const { stores, keys } = JSON.parse(json);
  if (check) {
    let current = null;
    try {
      current = readFileSync(outputFile, 'utf8');
    } catch {
      // A missing file differs too.
    }
    if (current !== json) {
      console.error(`${outputFile} is not what AppPrefs.kt gives. Run node scripts/native-prefs.mjs.`);
      process.exit(1);
    }
  } else {
    mkdirSync(dirname(outputFile), { recursive: true });
    writeFileSync(outputFile, json);
  }
  console.log(`${check ? 'Checked' : 'Wrote'} ${stores.length} stores and ${keys.length} keys of AppPrefs.kt.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
