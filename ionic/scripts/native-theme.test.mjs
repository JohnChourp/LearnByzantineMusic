// `node --test`: what the theme generator refuses (ClickUp 1amndjntq98).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pngSize, readPalettes } from './native-theme.mjs';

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
