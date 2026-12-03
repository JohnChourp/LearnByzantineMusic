/**
 * Compares a port's output with a golden fixture (ClickUp 1amndjntq97) and lists every difference by
 * its path, so a failing spec says which case broke.
 *
 * Everything must be equal exactly, with one allowance: a non-integer number may differ from the
 * Kotlin value by at most `maxUlp` units in the last place. That covers `2^x` and `log2`, which Java
 * and JavaScript compute with different libraries (measured: ≤ 2 ulp on about 1 value in 10). The
 * Kotlin tests themselves compare those results with deltas of 1e-12 and wider; 4 ulp is about 1e-15
 * relative. Integers (μόρια, ticks, milliseconds, counts) and all text stay exact.
 *
 * `absolute` also accepts a non-integer within that distance: for a difference of two close values,
 * such as a deviation in μόρια (a pitch near 100 μόρια minus its rung), where a few ulps of the pitch
 * are many ulps of the small result.
 */
export interface FixtureTolerance {
  readonly maxUlp?: number;
  readonly absolute?: number;
  readonly limit?: number;
}

export function fixtureMismatches(actual: unknown, expected: unknown, tolerance: FixtureTolerance = {}): string[] {
  const found: string[] = [];
  walk(actual, expected, '$', { maxUlp: 4, absolute: 0, limit: 20, ...tolerance }, found);
  return found;
}

export function ulpDistance(a: number, b: number): number {
  if (Object.is(a, b)) {
    return 0;
  }
  const view = new DataView(new ArrayBuffer(16));
  view.setFloat64(0, a);
  view.setFloat64(8, b);
  const x = toOrdered(view.getBigInt64(0));
  const y = toOrdered(view.getBigInt64(8));
  return Number(x > y ? x - y : y - x);
}

/** Maps the sign-magnitude bits of a double onto a line where neighbours differ by one. */
function toOrdered(bits: bigint): bigint {
  return bits < 0n ? -(bits & 0x7fffffffffffffffn) : bits;
}

function walk(
  actual: unknown,
  expected: unknown,
  path: string,
  tolerance: Required<FixtureTolerance>,
  found: string[],
): void {
  if (found.length >= tolerance.limit) {
    return;
  }
  if (typeof actual === 'number' && typeof expected === 'number') {
    const bothIntegers = Number.isInteger(actual) && Number.isInteger(expected);
    const close =
      ulpDistance(actual, expected) <= tolerance.maxUlp || Math.abs(actual - expected) <= tolerance.absolute;
    if (bothIntegers ? actual !== expected : !close) {
      found.push(`${path}: ${actual} ≠ ${expected}`);
    }
    return;
  }
  if (Array.isArray(actual) && Array.isArray(expected)) {
    if (actual.length !== expected.length) {
      found.push(`${path}: length ${actual.length} ≠ ${expected.length}`);
      return;
    }
    actual.forEach((item, i) => walk(item, expected[i], `${path}[${i}]`, tolerance, found));
    return;
  }
  if (isRecord(actual) && isRecord(expected)) {
    const keys = [...new Set([...Object.keys(actual), ...Object.keys(expected)])];
    keys.forEach((key) => walk(actual[key], expected[key], `${path}.${key}`, tolerance, found));
    return;
  }
  if (actual !== expected) {
    found.push(`${path}: ${JSON.stringify(actual)} ≠ ${JSON.stringify(expected)}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
