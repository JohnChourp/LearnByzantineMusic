/**
 * A dataset parsed once and shared, ported from the native `ParsedDatasetCache` (ClickUp 1amndjntq9d): callers that
 * ask while the parse runs wait for the same one, later callers get its result, and a parse that fails is not kept,
 * so the next caller tries again.
 */
export class ParsedDatasetCache<T> {
  private parsed: Promise<T> | null = null;

  get(parse: () => Promise<T>): Promise<T> {
    this.parsed ??= new Promise<T>((resolve) => resolve(parse())).catch((error: unknown) => {
      this.parsed = null;
      throw error;
    });
    return this.parsed;
  }
}
