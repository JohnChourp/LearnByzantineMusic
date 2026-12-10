/**
 * The confidential policy of the hymn catalog and its code lock, ported from the validators of the native
 * `AnastasimatarionAssetSchemaTest` and `AnastasimatarionCodeLockTest` (ClickUp 1amndjntq9d). Test code only.
 */

/** Provenance fields, allowed on no object of the file. */
const FORBIDDEN_KEYS = new Set(['source', 'source_url', 'source_label', 'url', 'domain']);
const URL = /https?:\/\//;

/** Every problem of [text]: a key of [FORBIDDEN_KEYS] on any object, or a URL anywhere in the text. */
export function provenanceProblems(text: string, fileName: string): string[] {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return [`${fileName} is not a JSON object`];
  }
  if (typeof root !== 'object' || root === null || Array.isArray(root)) return [`${fileName} is not a JSON object`];
  const problems: string[] = [];
  if (URL.test(text)) problems.push(`${fileName} contains a URL`);
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (typeof node === 'object' && node !== null) {
      for (const [key, value] of Object.entries(node)) {
        if (FORBIDDEN_KEYS.has(key.toLowerCase()))
          problems.push(`${fileName} has a forbidden provenance field: ${key}`);
        walk(value);
      }
    }
  };
  walk(root);
  return problems;
}
