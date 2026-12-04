#!/usr/bin/env node
// The app's texts for Transloco, made from the native resources (ClickUp 1amndjntq98): `app/src/main/res/values/
// strings.xml` (el) and `values-en/strings.xml` (en) become `src/app/i18n/strings/{el,en}.json`, one value per
// key, each exactly as Android's resource compiler (aapt2) stores it.
//
//   node scripts/convert-strings.mjs           write the two JSON files
//   node scripts/convert-strings.mjs --check   write nothing; fail when the JSON files are not what the XML gives
//
// A `<string>` stays a string, in Android's format syntax (`%1$s`, `%2$d`, `%%`), which the app formats as
// `getString(id, args)` does (`android-format.ts`). A `<plurals>` becomes `{ "one": …, "other": … }`.
//
// It refuses what the app's resources do not use and it does not handle (markup inside a value, string arrays,
// `formatted="false"`), and it fails when the two languages differ in their keys, in a plural's quantities or
// in the format arguments a value takes: a key missing from one language is a crash or an empty label there.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ionicDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const resDir = join(ionicDir, '..', 'app', 'src', 'main', 'res');
const outDir = join(ionicDir, 'src', 'app', 'i18n', 'strings');
const LANGUAGES = [
  ['el', join(resDir, 'values', 'strings.xml')],
  ['en', join(resDir, 'values-en', 'strings.xml')],
];

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** XML character references and the five predefined entities, as the XML parser hands text to aapt2. */
function decodeEntities(text, where) {
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-z]+);/g, (whole, name) => {
    if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16));
    if (name.startsWith('#')) return String.fromCodePoint(parseInt(name.slice(1), 10));
    if (name in ENTITIES) return ENTITIES[name];
    throw new Error(`${where}: unknown entity ${whole}`);
  });
}

// aapt2 collapses ASCII whitespace only (`isspace`): a no-break, thin or narrow no-break space, U+2028 or U+FEFF
// stays as it is, which a JS `\s` would turn into a plain space (checked with aapt2 36.1.0).
const ASCII_WHITESPACE = /^[ \t\n\r\f\v]$/;

/**
 * aapt2's `StringBuilder`: a backslash escapes the next character (`\n`, `\t`, `\uXXXX`, anything else as
 * itself), an unescaped `"` starts or ends a quoted run, and outside quotes every run of whitespace becomes one
 * space, with none left at either end (ASCII whitespace only).
 */
function processValue(raw, where) {
  if (/<[^>]*>/.test(raw)) throw new Error(`${where}: markup inside a value is not supported`);
  const text = decodeEntities(raw, where);
  let out = '';
  let quoted = false;
  let pendingSpace = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (!quoted && ASCII_WHITESPACE.test(c)) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) {
      out += ' ';
      pendingSpace = false;
    }
    if (c === '"') {
      quoted = !quoted;
    } else if (c === '\\') {
      const next = text[++i];
      if (next === undefined) throw new Error(`${where}: a value ends in a backslash`);
      if (next === 'n') out += '\n';
      else if (next === 't') out += '\t';
      else if (next === 'u') {
        const hex = text.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new Error(`${where}: bad \\u escape`);
        out += String.fromCharCode(parseInt(hex, 16));
        i += 4;
      } else out += next;
    } else {
      out += c;
    }
  }
  if (quoted) throw new Error(`${where}: an unclosed quote`);
  return out;
}

function attribute(tag, name) {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
}

/** The `<string>` and `<plurals>` of one `strings.xml`, in file order. */
export function readStrings(xml, file) {
  const body = /<resources[^>]*>([\s\S]*)<\/resources>/.exec(xml)?.[1];
  if (body === undefined) throw new Error(`${file}: no <resources>`);
  const values = {};
  const element = /<!--[\s\S]*?-->|<(string|plurals)(\s[^>]*)?>([\s\S]*?)<\/\1>|(\S)/g;
  for (const match of body.matchAll(element)) {
    const [whole, kind, tag = '', inner, stray] = match;
    if (whole.startsWith('<!--')) continue;
    if (stray !== undefined)
      throw new Error(`${file}: unexpected content near ${body.slice(match.index, match.index + 60)}`);
    const name = attribute(tag, 'name');
    if (!name) throw new Error(`${file}: a <${kind}> without a name`);
    if (attribute(tag, 'formatted') !== undefined) throw new Error(`${file}: ${name} has formatted=, not supported`);
    if (name in values) throw new Error(`${file}: ${name} is given twice`);
    const where = `${file}: ${name}`;
    if (kind === 'string') {
      values[name] = processValue(inner, where);
      continue;
    }
    const items = {};
    const item = /<!--[\s\S]*?-->|<item\s+quantity="([a-z]+)"\s*>([\s\S]*?)<\/item>|(\S)/g;
    for (const [itemWhole, quantity, itemText, itemStray] of inner.matchAll(item)) {
      if (itemWhole.startsWith('<!--')) continue;
      if (itemStray !== undefined) throw new Error(`${where}: unexpected content in <plurals>`);
      if (quantity in items) throw new Error(`${where}: quantity ${quantity} is given twice`);
      items[quantity] = processValue(itemText, `${where}[${quantity}]`);
    }
    if (!('other' in items)) throw new Error(`${where}: a <plurals> without "other"`);
    values[name] = items;
  }
  return values;
}

/** The format arguments a value takes, as Java's Formatter numbers them: `1:s 2:d`, `%%` left out. */
export function formatArguments(value) {
  let ordinary = 0;
  const found = [];
  for (const [, index, conversion] of value.matchAll(/%(?:(\d+)\$)?[-#+ 0,(]*\d*(?:\.\d+)?([a-zA-Z%])/g)) {
    if (conversion === '%') continue;
    found.push(`${index ?? ++ordinary}:${conversion}`);
  }
  return [...new Set(found)].sort().join(' ');
}

/** Every difference between the two languages that would break one of them; empty when they agree. */
export function languageProblems(el, en) {
  const problems = [];
  for (const key of new Set([...Object.keys(el), ...Object.keys(en)])) {
    if (!(key in el) || !(key in en)) {
      problems.push(`${key}: only in ${key in el ? 'el' : 'en'}`);
      continue;
    }
    const [a, b] = [el[key], en[key]];
    if (typeof a !== typeof b) {
      problems.push(`${key}: a string in one language, a plural in the other`);
      continue;
    }
    const pairs = typeof a === 'string' ? [['', a, b]] : Object.keys({ ...a, ...b }).map((q) => [`[${q}]`, a[q], b[q]]);
    for (const [quantity, x, y] of pairs) {
      if (x === undefined || y === undefined) {
        problems.push(`${key}${quantity}: in one language only`);
      } else if (formatArguments(x) !== formatArguments(y)) {
        problems.push(`${key}${quantity}: arguments el "${formatArguments(x)}" ≠ en "${formatArguments(y)}"`);
      }
    }
  }
  return problems;
}

function main() {
  const check = process.argv.includes('--check');
  const strings = Object.fromEntries(
    LANGUAGES.map(([lang, file]) => [lang, readStrings(readFileSync(file, 'utf8'), file)]),
  );
  const problems = languageProblems(strings.el, strings.en);
  if (problems.length > 0) {
    console.error(`The two languages differ:\n${problems.map((p) => `  ${p}`).join('\n')}`);
    process.exit(1);
  }
  let stale = 0;
  for (const [lang] of LANGUAGES) {
    const file = join(outDir, `${lang}.json`);
    const text = `${JSON.stringify(strings[lang], null, 2)}\n`;
    if (!check) {
      writeFileSync(file, text);
      continue;
    }
    let current = '';
    try {
      current = readFileSync(file, 'utf8');
    } catch {
      // A missing file is stale too.
    }
    if (current !== text) {
      console.error(`${file} is not what strings.xml gives: run node scripts/convert-strings.mjs`);
      stale++;
    }
  }
  if (stale > 0) process.exit(1);
  const plurals = Object.values(strings.el).filter((v) => typeof v !== 'string').length;
  console.log(
    `${check ? 'Checked' : 'Wrote'} el and en: ${Object.keys(strings.el).length - plurals} strings and ${plurals} plurals each.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
