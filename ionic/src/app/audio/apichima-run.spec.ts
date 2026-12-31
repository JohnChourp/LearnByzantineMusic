import { ApichimaRun } from './apichima-run';
import type { ToneTimbreName } from './tone-voice';

/** Α(Πα) - να(Βου) - νές(Πα) of Α΄. */
const ANANES = [247, 272, 247];
const STEP_MS = 520;

describe('ApichimaRun', () => {
  function setUp(lagMs = 0): {
    run: ApichimaRun;
    tones: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
    play: () => void;
  } {
    const tones = { start: vi.fn(() => lagMs), stop: vi.fn() };
    const run = new ApichimaRun(tones);
    const play = (): void =>
      run.play(
        ANANES,
        STEP_MS,
        () => 'SOFT',
        () => lagMs > 0,
      );
    return { run, tones, play };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('lights each syllable as it is asked for when it is heard at once, and ends by itself', () => {
    const { run, tones, play } = setUp();
    play();
    expect([run.playing(), run.index()]).toEqual([true, 0]);
    vi.advanceTimersByTime(STEP_MS);
    expect(run.index()).toBe(1);
    vi.advanceTimersByTime(STEP_MS);
    expect(run.index()).toBe(2);
    expect(tones.start.mock.calls).toEqual(ANANES.map((hz) => [hz, 'SOFT', false]));
    vi.advanceTimersByTime(STEP_MS);
    expect([run.playing(), run.index(), tones.stop.mock.calls.length]).toEqual([false, -1, 1]);
  });

  it('lights each syllable when it is heard, 0.37 s late over the ison of a phone (1amndjnxxwj)', () => {
    const { run, tones, play } = setUp(370);
    play();
    // Asked for, and the button already stops it, but nothing is heard yet.
    expect([run.playing(), run.index(), tones.start.mock.calls.length]).toEqual([true, -1, 1]);
    vi.advanceTimersByTime(369);
    expect(run.index()).toBe(-1);
    vi.advanceTimersByTime(1);
    expect(run.index()).toBe(0);
    // The next one is asked for on time, and lights as late as the first.
    vi.advanceTimersByTime(STEP_MS - 370);
    expect([tones.start.mock.calls.length, run.index()]).toEqual([2, 0]);
    vi.advanceTimersByTime(370);
    expect(run.index()).toBe(1);
    // The last one stays lit until its end is heard.
    vi.advanceTimersByTime(3 * STEP_MS - (STEP_MS + 370));
    expect([tones.stop.mock.calls.length, run.playing(), run.index()]).toEqual([1, true, 2]);
    vi.advanceTimersByTime(370);
    expect([run.playing(), run.index()]).toEqual([false, -1]);
  });

  it('stops at once, with no light or tone after it, also before the first syllable is heard', () => {
    for (const after of [0, 200, 600, 3 * STEP_MS + 100]) {
      const { run, tones, play } = setUp(370);
      play();
      vi.advanceTimersByTime(after);
      const asked = tones.start.mock.calls.length;
      run.stop();
      expect([run.playing(), run.index()], `after ${after}`).toEqual([false, -1]);
      vi.advanceTimersByTime(5_000);
      expect([run.index(), tones.start.mock.calls.length], `after ${after}`).toEqual([-1, asked]);
    }
  });

  it('never goes back to a syllable, when a slow output gives way to a quick one', () => {
    const { run, tones, play } = setUp(700);
    play();
    // The ison goes off: the next syllable is heard at once, before the first one's light.
    tones.start.mockReturnValue(0);
    vi.advanceTimersByTime(STEP_MS);
    expect(run.index()).toBe(1);
    vi.advanceTimersByTime(700 - STEP_MS);
    expect(run.index()).toBe(1);
  });

  it('leaves the tones alone when it does not play', () => {
    const { run, tones } = setUp();
    run.stop();
    expect(tones.stop).not.toHaveBeenCalled();
  });

  it('gives way to a new one, and asks the timbre and the ison at each syllable', () => {
    const { run, tones, play } = setUp();
    play();
    let timbre: ToneTimbreName = 'CLEAN';
    let ison = false;
    run.play(
      ANANES,
      1_100,
      () => timbre,
      () => ison,
    );
    timbre = 'CRYSTAL';
    ison = true;
    vi.advanceTimersByTime(1_100);
    expect(tones.start.mock.calls).toEqual([
      [247, 'SOFT', false],
      [247, 'CLEAN', false],
      [272, 'CRYSTAL', true],
    ]);
    expect(run.index()).toBe(1);
  });
});
