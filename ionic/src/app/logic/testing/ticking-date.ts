/**
 * For tests: replaces `Date` with a clock that starts at [start] and moves one millisecond at every `new Date()`, so code
 * that reads it twice sees two times (ClickUp 1amndjnx99e). `vi.unstubAllGlobals()` puts the real one back.
 */
export function stubTickingDate(start: Date): void {
  let next = start.getTime();
  vi.stubGlobal(
    'Date',
    class extends Date {
      constructor(...args: number[]) {
        super(...((args.length ? args : [next++]) as [number]));
      }
    },
  );
}
