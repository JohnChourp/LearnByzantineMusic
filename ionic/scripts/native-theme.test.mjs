// `node --test`: what the theme generator refuses (ClickUp 1amndjntq98).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pngSize, readPalettes, readVersionName, shapeStroke, vectorToSvg, xmlColor } from './native-theme.mjs';

const kotlin = (fields, palettes) => `data class LbmPalette(
${fields.map((f) => `    val ${f},`).join('\n')}
) {
    companion object {
${palettes.map(([name, body]) => `        val ${name} = LbmPalette(\n${body}\n        )`).join('\n')}
    }
}`;
const body = (brown, dark = 'false') => `            brown = Color(${brown}),\n            isDark = ${dark},`;
const all = (brown) => [
  ['light', body(brown)],
  ['dark', body('0xFF000000', 'true')],
  ['highContrast', body('0xFF000000', 'true')],
];
const fields = ['brown: Color', 'isDark: Boolean'];

test('reads every palette in the class order, as #RRGGBB', () => {
  assert.deepEqual(readPalettes(kotlin(fields, all('0xFF7a4e24'))).light, { brown: '#7A4E24', isDark: false });
});

test('refuses a translucent colour, a missing field and a field the class does not have', () => {
  assert.throws(() => readPalettes(kotlin(fields, all('0x807A4E24'))), /not opaque/);
  assert.throws(() => readPalettes(kotlin([...fields, 'pageBg: Color'], all('0xFF7A4E24'))), /pageBg is missing/);
  assert.throws(() => readPalettes(kotlin(['isDark: Boolean'], all('0xFF7A4E24'))), /fields the class does not/);
});

test('reads the size of a PNG and refuses anything else', () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.write('IHDR', 12, 'latin1');
  png.writeUInt32BE(115, 16);
  png.writeUInt32BE(29, 20);
  assert.deepEqual(pngSize(png, 'a.png'), { width: 115, height: 29 });
  assert.throws(() => pngSize(Buffer.from('GIF89a'), 'b.png'), /not a PNG/);
});

test('reads the shapes’ colours and refuses translucent ones', () => {
  assert.equal(xmlColor('<color name="a">#FFe0ba88</color>', 'a', 'c.xml'), '#E0BA88');
  assert.throws(() => xmlColor('<color name="a">#80E0BA88</color>', 'a', 'c.xml'), /not opaque/);
  assert.throws(() => xmlColor('<color name="b">#FFE0BA88</color>', 'a', 'c.xml'), /no colour a/);
  assert.equal(shapeStroke('<stroke android:width="1dp" android:color="#97B9E8" />', 's.xml'), '#97B9E8');
  assert.throws(() => shapeStroke('<stroke android:color="@color/x" />', 's.xml'), /no literal stroke/);
});

test('turns a one-path vector into SVG and refuses anything richer', () => {
  const vector = (path, extra = '') =>
    `<vector android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">${extra}<path ${path} /></vector>`;
  assert.match(
    vectorToSvg(vector('android:fillColor="#54606E" android:pathData="M7,10l5,5l5,-5z"'), 'res/drawable/a.xml'),
    /<svg [^>]*width="24" height="24" viewBox="0 0 24 24"><path fill="#54606E" d="M7,10l5,5l5,-5z"\/><\/svg>/,
  );
  assert.throws(
    () => vectorToSvg(vector('android:fillColor="#54606E" android:pathData="M0,0" android:fillAlpha="0.5"'), 'a.xml'),
    /plain opaque fill/,
  );
  assert.throws(
    () => vectorToSvg(vector('android:fillColor="#54606E" android:pathData="M0,0"', '<group>'), 'a.xml'),
    /single path/,
  );
});

test('reads the one native versionName, and refuses none or two', () => {
  assert.equal(
    readVersionName('    defaultConfig {\n        versionName = "1.19.3"\n        versionNameSuffix = "-x"'),
    '1.19.3',
  );
  assert.throws(() => readVersionName('versionCode = 3'), /0 versionName/);
  assert.throws(() => readVersionName('versionName = "1"\nversionName = "2"'), /2 versionName/);
});
