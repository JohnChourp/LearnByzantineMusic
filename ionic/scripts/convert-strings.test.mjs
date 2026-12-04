// `node --test`: the converter's whitespace rule against what aapt2 36.1.0 stores (ClickUp 1amndjntq98).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readStrings } from './convert-strings.mjs';

const value = (xml) => readStrings(`<resources><string name="v">${xml}</string></resources>`, 'test').v;

test('ASCII whitespace collapses to one space, with none at either end', () => {
  assert.equal(value('\n    a \t\n  b  '), 'a b');
});

test('Unicode spaces stay as they are, as aapt2 keeps them', () => {
  for (const space of [' ', ' ', ' ', '　', ' ', '﻿', ' ', '\u0085']) {
    assert.equal(
      value(`a${space}${space}b${space}`),
      `a${space}${space}b${space}`,
      `U+${space.codePointAt(0).toString(16)}`,
    );
  }
});

test('quotes keep ASCII whitespace', () => {
  assert.equal(value('"a  b "'), 'a  b ');
});
