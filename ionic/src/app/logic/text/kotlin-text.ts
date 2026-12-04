/** Text rules the Kotlin code relies on, ported where JavaScript differs (ClickUp 1amndjntq97). */

const UNICODE_SPACE = /^[\p{Zs}\p{Zl}\p{Zp}]$/u;

/** Kotlin's `String.trim()`: Unicode space separators, line and paragraph separators, and ASCII 9–13, 28–31. */
export function kotlinTrim(value: string): string {
  const chars = [...value];
  let start = 0;
  let end = chars.length;
  while (start < end && isKotlinWhitespace(chars[start])) {
    start++;
  }
  while (end > start && isKotlinWhitespace(chars[end - 1])) {
    end--;
  }
  return chars.slice(start, end).join('');
}

function isKotlinWhitespace(char: string): boolean {
  const code = char.charCodeAt(0);
  return (code >= 9 && code <= 13) || (code >= 28 && code <= 31) || UNICODE_SPACE.test(char);
}
