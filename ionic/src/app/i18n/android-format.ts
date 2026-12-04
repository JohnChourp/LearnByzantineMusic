/**
 * `Resources.getString(id, args)` for the app's texts (ClickUp 1amndjntq98): Java's `String.format` for the
 * format specifiers the native `strings.xml` uses — `%s`, `%d`, `%+d`, each optionally numbered (`%2$s`), and
 * `%%` — with Android's rules:
 *
 * - `%s` writes `String.valueOf(arg)` (`null` as "null"); `%d` takes only a whole number and writes plain ASCII
 *   digits, with no grouping, as Java does in Greek and in English; `%+d` adds the sign to a positive number.
 * - An unnumbered specifier takes the next argument of its own count, apart from the numbered ones.
 * - A missing argument or a specifier the texts never use throws, as `String.format` throws.
 *
 * `getString(id)` with no arguments does not format at all, so `%%` stays `%%` there: {@link androidString}.
 */
const SPECIFIER = /%(?:(\d+)\$)?([-#+ 0,(]*)(\d*)(?:\.(\d+))?([a-zA-Z%])/g;

export function formatAndroid(template: string, args: readonly unknown[]): string {
  let ordinary = 0;
  return template.replace(
    SPECIFIER,
    (
      whole,
      index: string | undefined,
      flags: string,
      width: string,
      precision: string | undefined,
      conversion: string,
    ) => {
      if (conversion === '%') {
        if (index || flags || width || precision !== undefined) {
          throw new Error(`unsupported format specifier ${whole} in "${template}"`);
        }
        return '%';
      }
      if (width || precision !== undefined || (flags && !(flags === '+' && conversion === 'd'))) {
        throw new Error(`unsupported format specifier ${whole} in "${template}"`);
      }
      const position = index ? Number(index) : ++ordinary;
      if (position < 1 || position > args.length) {
        throw new Error(`format specifier ${whole} has no argument in "${template}"`);
      }
      const arg = args[position - 1];
      if (conversion === 's') {
        return arg === null || arg === undefined ? 'null' : String(arg);
      }
      if (conversion === 'd') {
        if (typeof arg === 'bigint' || (typeof arg === 'number' && Number.isInteger(arg))) {
          const text = arg.toString();
          return flags === '+' && !text.startsWith('-') ? `+${text}` : text;
        }
        throw new Error(`%d needs a whole number, not ${String(arg)}, in "${template}"`);
      }
      throw new Error(`unsupported format specifier ${whole} in "${template}"`);
    },
  );
}

/** `getString(id)` or `getString(id, args…)`: formatted only when there are arguments, as Android does. */
export function androidString(template: string, args?: readonly unknown[]): string {
  return args === undefined ? template : formatAndroid(template, args);
}

/**
 * The quantity of a `<plurals>` Android picks for [count] in Greek and in English (CLDR): `one` for exactly 1,
 * `other` for anything else, 0 included.
 */
export function pluralQuantity(count: number): 'one' | 'other' {
  return count === 1 ? 'one' : 'other';
}
