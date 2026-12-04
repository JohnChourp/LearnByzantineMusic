// `node --test`: what the preferences registry reads from AppPrefs.kt, and what it refuses (ClickUp 1amndjntq99).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readKeys, readStores, registryJson } from './native-prefs.mjs';

const key = (id, name, store = 'SETTINGS', type = 'INT', exportValue = 'YES') => `    val ${id} = Key(
        name = ${name},
        store = Store.${store},
        type = Type.${type},
        default = "0",
        allowed = "anything, $NOT_A_NAME" +
            "more",
        export = Export.${exportValue},
    )`;
const kotlin = (keys, all) => `object AppPrefs {
    enum class Store(val fileName: String) {
        /** Global. */
        SETTINGS("learn_byzantine_music_settings"),

        EIGHT_MODES("eight_modes_base_shift_prefs"),
    }

    const val PREFIX = "mode_base_shift_moria_"

${keys.join('\n\n')}

    val all: List<Key> = listOf(
${all.map((id) => `        ${id},`).join('\n')}
    )
}`;

test('reads the stores and the keys in the order of `all`, a family with its prefix', () => {
  const source = kotlin(
    [key('Font', '"app_font_step"'), key('Shift', '"$PREFIX<modeKey>"', 'EIGHT_MODES', 'INT', 'NO')],
    ['Shift', 'Font'],
  );
  assert.deepEqual(readStores(source), [
    { name: 'SETTINGS', fileName: 'learn_byzantine_music_settings' },
    { name: 'EIGHT_MODES', fileName: 'eight_modes_base_shift_prefs' },
  ]);
  assert.deepEqual(
    readKeys(source, readStores(source)).map(({ name, store, export: e }) => [name, store, e]),
    [
      ['mode_base_shift_moria_<modeKey>', 'EIGHT_MODES', 'NO'],
      ['app_font_step', 'SETTINGS', 'YES'],
    ],
  );
});

test('refuses a key missing from `all`, an unknown store or constant, and a name given twice', () => {
  assert.throws(() => registryJson(kotlin([key('A', '"a"'), key('B', '"b"')], ['A'])), /B not in `all`/);
  assert.throws(() => registryJson(kotlin([key('A', '"a"', 'NOTES')], ['A'])), /unknown store NOTES/);
  assert.throws(() => registryJson(kotlin([key('A', '"$MISSING"')], ['A'])), /unknown constant MISSING/);
  assert.throws(() => registryJson(kotlin([key('A', '"a"'), key('B', '"a"')], ['A', 'B'])), /a is declared twice/);
  assert.throws(() => registryJson(kotlin([key('A', '"a"')], ['A', 'C'])), /names C, which is not a Key/);
});
