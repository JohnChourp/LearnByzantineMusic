/**
 * Compose's `FastOutSlowInEasing`, the curve cubic-bezier(0.4, 0, 0.2, 1) (ClickUp 1amndjntq9b): the share of the way
 * done at [t], a share of the time. For a tween a script must follow frame by frame, as a ladder whose rungs light up as
 * the marker passes them; a plain CSS animation uses the same curve by name.
 */
const X1 = 0.4;
const Y1 = 0;
const X2 = 0.2;
const Y2 = 1;

const bezier = (t: number, p1: number, p2: number): number => {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
};

export function fastOutSlowIn(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // The curve's x grows with its parameter, so halving finds the parameter whose x is [t].
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (bezier(mid, X1, X2) < t) lo = mid;
    else hi = mid;
  }
  return bezier((lo + hi) / 2, Y1, Y2);
}

/**
 * Runs [onValue] from [from] to [to] over [durationMs], once a frame, eased as above; with reduced motion, at once to
 * the end. Returns what stops it.
 */
export function tween(from: number, to: number, durationMs: number, onValue: (value: number) => void): () => void {
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reduced || durationMs <= 0) {
    onValue(to);
    return () => undefined;
  }
  let frame = 0;
  let start: number | null = null;
  const step = (now: number): void => {
    start ??= now;
    const t = Math.min(1, (now - start) / durationMs);
    onValue(from + (to - from) * fastOutSlowIn(t));
    if (t < 1) frame = requestAnimationFrame(step);
  };
  onValue(from);
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}

/** The share of the time at which the curve has done [share] of the way: [fastOutSlowIn] read backwards. */
export function fastOutSlowInInverse(share: number): number {
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (fastOutSlowIn(mid) < share) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface RevealSchedule {
  /** How long the «=» takes to show. */
  readonly equalsMs: number;
  /** When each part starts to show and how long it takes. */
  readonly parts: readonly { readonly delayMs: number; readonly durationMs: number }[];
}

/**
 * The timing of a decomposition reveal, as the native `DecompositionRow` and `ExampleRow`: one progress value eased
 * over [totalMs]; the «=» is in once it reaches ⅓, part i between i/n and (i+1)/n of it. Each piece then runs
 * linearly between those moments, which follows the curve closely without a script driving every frame.
 */
export function revealSchedule(totalMs: number, partCount: number): RevealSchedule {
  const at = (share: number): number => Math.round(totalMs * fastOutSlowInInverse(share));
  return {
    equalsMs: at(1 / 3),
    parts: Array.from({ length: partCount }, (_, i) => {
      const start = at(i / partCount);
      return { delayMs: start, durationMs: at((i + 1) / partCount) - start };
    }),
  };
}
