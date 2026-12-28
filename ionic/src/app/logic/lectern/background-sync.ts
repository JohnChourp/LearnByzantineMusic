import { type IsonRequest, isonBase } from '../modes/ison-drone';
import { samePhthora } from '../modes/phthorai';

import type { PageAssignment } from './page-assignments';

/** The same ison: the same ήχος, scale, shift, χρόα, φθορά and φθόγγος, the base named or not. Null is silence. */
export function sameIson(a: IsonRequest | null, b: IsonRequest | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.mode === b.mode &&
    (a.second ?? false) === (b.second ?? false) &&
    a.baseShiftMoria === b.baseShiftMoria &&
    (a.chroa ?? null) === (b.chroa ?? null) &&
    samePhthora(a.phthora, b.phthora) &&
    (a.choice ?? isonBase(a.mode, a.second)).equals(b.choice ?? isonBase(b.mode, b.second))
  );
}

/**
 * What the background service did, as far as the reader is concerned: nothing to change, a stop from outside, or the
 * ison that it was made to play from outside.
 */
export type Heard = 'nothing' | 'stopped' | IsonRequest;

const MAX_PENDING = 16;

/**
 * The reader and the background ison in step, ported from the native `LecternBackgroundIson.kt` (ClickUp 1amndjntq9e,
 * PR 5): what to send it, and what its changes mean.
 *
 * The service reports everything it plays, the reader's own requests included, a moment later. So each request sent
 * waits here until it comes back: found there, a change is an echo, else a stop echoed after a quick «off, on» would
 * switch the ison off again. While a request is on its way anything else is overtaken by it, and ignored too. Only
 * then does a change come from outside: «Στάση», the hour, the headphones, −/+, or an ison the 8 Ήχοι page left on.
 */
export class LecternBackgroundSync {
  /** Sent and not yet seen played, oldest first. */
  private pending: (IsonRequest | null)[] = [];
  /** The last thing the service was seen playing. */
  private published: IsonRequest | null = null;

  /** Starts following a service found playing [now]. */
  start(now: IsonRequest | null): Heard {
    this.pending = [];
    this.published = now;
    return now ?? 'nothing';
  }

  /** [wanted] must be sent: the service is not already going to play it. It is then expected back. */
  send(wanted: IsonRequest | null): boolean {
    const expected = this.pending.length === 0 ? this.published : this.pending[this.pending.length - 1];
    if (sameIson(wanted, expected)) return false;
    // A request that never comes back, the service gone, must not hold the queue forever.
    this.pending = [...this.pending, wanted].slice(-MAX_PENDING);
    return true;
  }

  onPublished(now: IsonRequest | null): Heard {
    const before = this.published;
    this.published = now;
    const echo = this.pending.map((sent) => sameIson(sent, now)).lastIndexOf(true);
    if (echo >= 0) {
      this.pending = this.pending.slice(echo + 1);
      return 'nothing';
    }
    if (this.pending.length > 0 || sameIson(now, before)) return 'nothing';
    return now ?? 'stopped';
  }

  /** The service would not play what was sent: the reader plays it itself. */
  onRefused(): void {
    this.pending = [];
    this.published = null;
  }
}

/**
 * What is left of [moved], an ison put there from outside, on a page where [holding] holds: nothing when that page has
 * a setting, which then sounds; the move itself on one with none, so paging never silences an ison left playing.
 */
export function movedAfterTurn(moved: IsonRequest | null, holding: PageAssignment | null): IsonRequest | null {
  return holding === null ? moved : null;
}
