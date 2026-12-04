import {
  JavaNumber,
  javaDoubleToString,
  javaNumberToString,
  parseTypedJson,
  parseTypedObject,
  writeAndroidJson,
} from './typed-json';

/** Android's `org.json` behaviour the typed reader and writer keep (ClickUp 1amndjntq97). */
describe('typed JSON, the Android org.json way', () => {
  it('reads each number as the Java type Android gives it', () => {
    const kinds = [
      '1',
      '-0',
      '2147483647',
      '2147483648',
      '-2147483649',
      '9223372036854775807',
      '9223372036854775808',
      '1.0',
      '1e0',
    ].map((literal) => (parseTypedJson(literal) as JavaNumber).kind);
    expect(kinds).toEqual(['int', 'int', 'int', 'long', 'long', 'long', 'double', 'double', 'double']);
    expect((parseTypedJson('4294967376') as JavaNumber).toInt()).toBe(80);
    expect((parseTypedJson('3000000000') as JavaNumber).toInt()).toBe(-1294967296);
    expect((parseTypedJson('1e10') as JavaNumber).toInt()).toBe(2147483647);
    expect((parseTypedJson('-80.9') as JavaNumber).toInt()).toBe(-80);
    expect((parseTypedJson('9007199254740993') as JavaNumber).toLong()).toBe(9007199254740993n);
    expect((parseTypedJson('1e300') as JavaNumber).toLong()).toBe(2n ** 63n - 1n);
    expect((parseTypedJson('1') as JavaNumber).isInt(1)).toBe(true);
    expect((parseTypedJson('1.0') as JavaNumber).isInt(1)).toBe(false);
  });

  it('keeps key order, takes the last of a key given twice, and skips one byte-order mark', () => {
    const object = parseTypedObject('﻿{"b":1,"2":2,"a":3,"b":4}')!;
    expect([...object.keys()]).toEqual(['b', '2', 'a']);
    expect((object.get('b') as JavaNumber).toInt()).toBe(4);
    expect(parseTypedObject('[1]')).toBeNull();
    expect(parseTypedObject('{"a":1} x')).toBeNull();
    expect(parseTypedObject('{"a":01}')).toBeNull();
    expect(parseTypedObject('')).toBeNull();
  });

  it('takes a raw control character inside a string, as Android does', () => {
    expect(parseTypedObject('{"name":"a\tb\u0001"}')?.get('name')).toBe('a\tb\u0001');
    expect(writeAndroidJson(parseTypedJson('"a\tb\u0001"'))).toBe('"a\\tb\\u0001"');
  });

  it('writes what Android writes', () => {
    const value = parseTypedJson(
      '{"s":"a/\\"\\\\\\u0001\\t\\n","n":[1,1.0,1.5,1e2,-0.0,1e-5,1e20,12345678.9,0.001,9223372036854775807],"x":null,"t":true}',
    );
    expect(writeAndroidJson(value)).toBe(
      '{"s":"a\\/\\"\\\\\\u0001\\t\\n","n":[1,1,1.5,100,-0,1.0E-5,1.0E20,1.23456789E7,0.001,9223372036854775807],"x":null,"t":true}',
    );
    expect(javaNumberToString(2 ** 63)).toBe('9223372036854775807');
    expect(javaDoubleToString(1234.5)).toBe('1234.5');
    expect(javaDoubleToString(0.0012)).toBe('0.0012');
    expect(javaDoubleToString(-1.5e300)).toBe('-1.5E300');
    expect(() => writeAndroidJson(JavaNumber.ofDouble(Number.POSITIVE_INFINITY))).toThrowError();
  });
});
