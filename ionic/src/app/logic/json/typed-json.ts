/**
 * JSON read and written the way Android's `org.json` does, for stored values whose numbers must keep
 * their Java type (ClickUp 1amndjntq97): the Trainer's melody and its exercises.
 *
 * `JSON.parse` cannot do it. It turns every number into a double, so `1` and `1.0` look the same, a
 * value past 2^53 loses digits, and an object's integer-like keys move to the front. Here:
 *
 * - a number is a {@link JavaNumber} of the kind Android's `JSONTokener` gives it: `int` when it has no
 *   `.`, `e` or `E` and fits 32 bits, `long` when it fits 64, otherwise `double`;
 * - an object is a `Map`, which keeps its keys in the order they came, as Android's does; of a key given
 *   twice the last value wins, in the first one's place;
 * - one leading byte-order mark is skipped.
 *
 * The grammar is standard JSON, except that a string may hold a raw control character, as Android's
 * `JSONTokener.nextString` takes one: a hand-edited list with a tab in a name must not read as empty and
 * then be saved over. Android also takes single quotes, comments, unquoted words and text after the
 * value; no stored value has them, so here they are errors, as with `parseOrgJson`.
 */
export type TypedJson = null | boolean | string | JavaNumber | TypedJson[] | TypedObject;
export type TypedObject = Map<string, TypedJson>;

const INT_MIN = -(2n ** 31n);
const INT_MAX = 2n ** 31n - 1n;
const LONG_MIN = -(2n ** 63n);
const LONG_MAX = 2n ** 63n - 1n;

/** A number with the Java type Android's `org.json` reads it as. */
export class JavaNumber {
  private constructor(
    readonly kind: 'int' | 'long' | 'double',
    /** The exact value of an `int` or a `long`; null for a `double`. */
    readonly integer: bigint | null,
    readonly double: number,
  ) {}

  /** The number a JSON literal is read as. */
  static ofLiteral(literal: string): JavaNumber {
    if (!/[.eE]/.test(literal)) {
      const integer = BigInt(literal);
      if (integer >= INT_MIN && integer <= INT_MAX) {
        return new JavaNumber('int', integer, Number(integer));
      }
      if (integer >= LONG_MIN && integer <= LONG_MAX) {
        return new JavaNumber('long', integer, Number(integer));
      }
    }
    return JavaNumber.ofDouble(Number(literal));
  }

  static ofDouble(value: number): JavaNumber {
    return new JavaNumber('double', null, value);
  }

  /** `Number.intValue()`: a `long` keeps its low 32 bits, a `double` is cut toward zero and saturates. */
  toInt(): number {
    if (this.integer !== null) {
      return Number(BigInt.asIntN(32, this.integer));
    }
    return Number.isNaN(this.double) ? 0 : Math.trunc(Math.min(2 ** 31 - 1, Math.max(-(2 ** 31), this.double)));
  }

  /** `Number.longValue()`: a `double` is cut toward zero and saturates at 64 bits. */
  toLong(): bigint {
    if (this.integer !== null) {
      return this.integer;
    }
    if (Number.isNaN(this.double)) {
      return 0n;
    }
    if (this.double >= 2 ** 63) {
      return LONG_MAX;
    }
    return this.double <= -(2 ** 63) ? LONG_MIN : BigInt(Math.trunc(this.double));
  }

  toDouble(): number {
    return this.double;
  }

  /** `equals` of a boxed Java number with the `int` [value]: only an `int` can be. */
  isInt(value: number): boolean {
    return this.kind === 'int' && this.double === value;
  }
}

export function isTypedObject(value: TypedJson | undefined): value is TypedObject {
  return value instanceof Map;
}

/** `new JSONObject(text)`, or null where Android throws `JSONException` (anything but one object). */
export function parseTypedObject(text: string): TypedObject | null {
  try {
    const value = parseTypedJson(text);
    return isTypedObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** Parses [text] as one JSON value; throws `SyntaxError` on anything else. */
export function parseTypedJson(text: string): TypedJson {
  const parser = new Parser(text.startsWith('﻿') ? text.slice(1) : text);
  parser.space();
  const value = parser.value();
  parser.space();
  if (!parser.done()) {
    parser.fail('text after the value');
  }
  return value;
}

const NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

class Parser {
  private at = 0;

  constructor(private readonly text: string) {}

  done(): boolean {
    return this.at >= this.text.length;
  }

  fail(what: string): never {
    throw new SyntaxError(`JSON: ${what} at ${this.at}`);
  }

  space(): void {
    while (this.at < this.text.length && ' \t\n\r'.includes(this.text[this.at])) {
      this.at++;
    }
  }

  value(): TypedJson {
    const char = this.text[this.at];
    if (char === '{') {
      return this.object();
    }
    if (char === '[') {
      return this.array();
    }
    if (char === '"') {
      return this.string();
    }
    for (const [word, value] of [
      ['true', true],
      ['false', false],
      ['null', null],
    ] as const) {
      if (this.text.startsWith(word, this.at)) {
        this.at += word.length;
        return value;
      }
    }
    NUMBER.lastIndex = this.at;
    const match = NUMBER.exec(this.text);
    if (!match) {
      this.fail('no value');
    }
    this.at += match[0].length;
    return JavaNumber.ofLiteral(match[0]);
  }

  private object(): TypedObject {
    const result: TypedObject = new Map();
    this.at++;
    this.space();
    if (this.text[this.at] === '}') {
      this.at++;
      return result;
    }
    for (;;) {
      this.space();
      if (this.text[this.at] !== '"') {
        this.fail('no key');
      }
      const key = this.string();
      this.space();
      if (this.text[this.at] !== ':') {
        this.fail('no colon');
      }
      this.at++;
      this.space();
      result.set(key, this.value());
      this.space();
      const next = this.text[this.at++];
      if (next === '}') {
        return result;
      }
      if (next !== ',') {
        this.fail('no comma');
      }
    }
  }

  private array(): TypedJson[] {
    const result: TypedJson[] = [];
    this.at++;
    this.space();
    if (this.text[this.at] === ']') {
      this.at++;
      return result;
    }
    for (;;) {
      this.space();
      result.push(this.value());
      this.space();
      const next = this.text[this.at++];
      if (next === ']') {
        return result;
      }
      if (next !== ',') {
        this.fail('no comma');
      }
    }
  }

  private string(): string {
    let result = '';
    this.at++;
    for (;;) {
      const char = this.text[this.at++];
      if (char === undefined) {
        this.fail('unterminated string');
      }
      if (char === '"') {
        return result;
      }
      if (char !== '\\') {
        result += char;
        continue;
      }
      const escape = this.text[this.at++];
      if (escape === 'u') {
        const hex = this.text.slice(this.at, this.at + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          this.fail('bad \\u escape');
        }
        result += String.fromCharCode(parseInt(hex, 16));
        this.at += 4;
      } else if (escape in ESCAPES) {
        result += ESCAPES[escape];
      } else {
        this.fail('bad escape');
      }
    }
  }
}

/**
 * `toString()` of an Android `JSONObject` or `JSONArray`: no spaces, `/` escaped, other control
 * characters as `\u00xx`, numbers by `JSONObject.numberToString`. A plain `number` is written as the
 * `double` it is; for a whole number that is the same text as an `int` or a `long`.
 */
export function writeAndroidJson(
  value: TypedJson | number | readonly unknown[] | ReadonlyMap<string, unknown>,
): string {
  if (value === null) {
    return 'null';
  }
  if (typeof value === 'boolean') {
    return String(value);
  }
  if (typeof value === 'string') {
    return quote(value);
  }
  if (typeof value === 'number') {
    return javaNumberToString(value);
  }
  if (value instanceof JavaNumber) {
    return value.integer !== null ? value.integer.toString() : javaNumberToString(value.double);
  }
  if (value instanceof Map) {
    const parts = [...value].map(([key, item]) => `${quote(key)}:${writeAndroidJson(item as TypedJson)}`);
    return `{${parts.join(',')}}`;
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => writeAndroidJson(item as TypedJson)).join(',')}]`;
  }
  throw new Error(`no JSON form for ${String(value)}`);
}

function quote(text: string): string {
  let out = '"';
  // One UTF-16 unit at a time, as Android's JSONStringer does.
  for (const c of text.split('')) {
    const code = c.charCodeAt(0);
    if (c === '"' || c === '\\' || c === '/') {
      out += `\\${c}`;
    } else if (c === '\t') {
      out += '\\t';
    } else if (c === '\b') {
      out += '\\b';
    } else if (c === '\n') {
      out += '\\n';
    } else if (c === '\r') {
      out += '\\r';
    } else if (c === '\f') {
      out += '\\f';
    } else if (code <= 0x1f) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += c;
    }
  }
  return `${out}"`;
}

/**
 * Android's `JSONObject.numberToString` for a `double`: `-0` for minus zero, a whole number within a
 * `long` as one, anything else as Java's `Double.toString`. NaN and the infinities are refused, as
 * Android refuses to write them.
 */
export function javaNumberToString(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`JSON numbers must be finite, not ${value}`);
  }
  if (Object.is(value, -0)) {
    return '-0';
  }
  const asLong = JavaNumber.ofDouble(value).toLong();
  if (Number(asLong) === value) {
    return asLong.toString();
  }
  return javaDoubleToString(value);
}

/**
 * Java's `Double.toString` for a finite value: plain digits from 10^-3 up to 10^7, otherwise one digit,
 * a point and the exponent (`1.0E-5`, `1.5E300`). The digits are the shortest that read back the same,
 * which is what Java gives for every value the app stores.
 */
export function javaDoubleToString(value: number): string {
  if (value === 0) {
    return Object.is(value, -0) ? '-0.0' : '0.0';
  }
  const sign = value < 0 ? '-' : '';
  const [mantissa, exponentText] = Math.abs(value).toExponential().split('e');
  const digits = mantissa.replace('.', '');
  const exponent = Number(exponentText);
  const magnitude = Math.abs(value);
  if (magnitude >= 1e-3 && magnitude < 1e7) {
    if (exponent >= 0) {
      const whole = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
      const fraction = digits.slice(exponent + 1) || '0';
      return `${sign}${whole}.${fraction}`;
    }
    return `${sign}0.${'0'.repeat(-exponent - 1)}${digits}`;
  }
  return `${sign}${digits[0]}.${digits.slice(1) || '0'}E${exponent}`;
}
