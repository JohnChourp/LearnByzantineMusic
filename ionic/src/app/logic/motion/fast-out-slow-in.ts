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
