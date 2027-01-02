import { ToneMixer } from './tone-mixer';
import { RELEASE_MS, TONE_AMPLITUDE, ToneVoice, type ToneTimbreName } from './tone-voice';

const SAMPLE_RATE = 48_000;
/** What the audio thread asks for at a time. */
const QUANTUM = 128;
const PA = 220 * 2 ** (12 / 72);
const VOU = 220 * 2 ** (22 / 72);
const TIMBRES: readonly ToneTimbreName[] = ['CLEAN', 'SOFT', 'CRYSTAL'];

describe('ToneMixer', () => {
  function setUp(): {
    mixer: ToneMixer;
    rendering: ReturnType<typeof vi.fn>;
    start: (id: string, frequency: number, timbre?: ToneTimbreName) => void;
    play: (quanta: number) => Float32Array;
  } {
    const rendering = vi.fn();
    const mixer = new ToneMixer(SAMPLE_RATE, rendering);
    let requestId = 0;
    return {
      mixer,
      rendering,
      start: (id, frequency, timbre = 'CLEAN') =>
        mixer.handle({ type: 'start', id, frequency, timbre, volume: 1, requestId: ++requestId }),
      play: (quanta) => {
        const out = new Float32Array(quanta * QUANTUM);
        for (let at = 0; at < out.length; at += QUANTUM) mixer.mix(out.subarray(at, at + QUANTUM));
        return out;
      },
    };
  }

  const rms = (signal: Float32Array): number => Math.sqrt(signal.reduce((sum, x) => sum + x * x, 0) / signal.length);

  function largestStep(signal: Float32Array): number {
    let max = 0;
    for (let i = 1; i < signal.length; i++) max = Math.max(max, Math.abs(signal[i] - signal[i - 1]));
    return max;
  }

  /** The steepest step a sine at [hz] can take at [level] times one tone's amplitude. */
  const sineStep = (hz: number, level: number): number => (level * TONE_AMPLITUDE * 2 * Math.PI * hz) / SAMPLE_RATE;

  it('doubles the ison under a tone on its φθόγγος, whenever that starts and in every timbre (1amndjnxxwj)', () => {
    for (const timbre of TIMBRES) {
      const alone = setUp();
      alone.start('ison', PA, timbre);
      const ison = alone.play(260);
      // Every start a little further along the ison's wave, of 194 samples: 41 of them go all around it.
      for (let after = 100; after < 141; after++) {
        const { start, play } = setUp();
        start('ison', PA, timbre);
        play(after);
        start('syllable', PA, timbre);
        play(5); // past the 12 ms attack
        const both = play(100);
        const same = ison.subarray((after + 5) * QUANTUM, (after + 105) * QUANTUM);
        expect(rms(both) / rms(same), `${timbre} after ${after}`).toBeCloseTo(2, 4);
      }
    }
  });

  it('follows the ison to the φθόγγος a glide took it to', () => {
    const { mixer, start, play } = setUp();
    start('ison', VOU);
    play(37);
    mixer.handle({ type: 'retune', id: 'ison', frequency: PA });
    const alone = rms(play(100).subarray(50 * QUANTUM));
    start('syllable', PA);
    play(5);
    expect(rms(play(100)) / alone).toBeCloseTo(2, 2);
  });

  it('leaves a tone on another φθόγγος as it is alone', () => {
    const { start, play } = setUp();
    start('ison', PA);
    const ison = new ToneVoice(PA, 'CLEAN', SAMPLE_RATE);
    const syllable = new ToneVoice(VOU, 'CLEAN', SAMPLE_RATE);
    ison.render(play(50), TONE_AMPLITUDE);
    start('syllable', VOU);
    const both = play(50);
    const [a, b] = [new Float32Array(both.length), new Float32Array(both.length)];
    ison.render(a, TONE_AMPLITUDE);
    syllable.render(b, TONE_AMPLITUDE);
    both.forEach((sample, i) => expect(sample).toBeCloseTo(a[i] + b[i], 6));
  });

  it('keeps two syllables in a row on the φθόγγος of the ison above it, without a jump', () => {
    const { mixer, start, play } = setUp();
    start('ison', PA);
    play(37);
    const alone = rms(play(100));
    start('first', PA);
    play(50);
    start('second', PA);
    mixer.handle({ type: 'stop', id: 'first' });
    const over = play(50);
    expect(largestStep(over)).toBeLessThan(sineStep(PA, 3.1));
    // One turn of the wave at a time, so that a short hole shows too.
    const turn = Math.round(SAMPLE_RATE / PA);
    for (let at = 0; at + turn < over.length; at += turn) {
      expect(rms(over.subarray(at, at + turn)) / alone).toBeGreaterThan(1.9);
    }
  });

  it('fades a stopped tone to silence in 40 ms without a jump, then drops it', () => {
    for (const timbre of TIMBRES) {
      const { mixer, start, play } = setUp();
      start('tone', PA, timbre);
      const before = play(37);
      const steepest = largestStep(play(20));
      mixer.handle({ type: 'stop', id: 'tone' });
      play(3);
      // A second stop does not begin the fade again.
      mixer.handle({ type: 'stop', id: 'tone' });
      const fade = play(20);
      expect(rms(before)).toBeGreaterThan(0);
      expect(largestStep(fade), timbre).toBeLessThanOrEqual(steepest * 1.01);
      const end = (SAMPLE_RATE * RELEASE_MS) / 1000 - 3 * QUANTUM;
      expect(rms(fade.subarray(0, end - QUANTUM))).toBeGreaterThan(0);
      expect(fade.subarray(end).every((sample) => sample === 0)).toBe(true);
      expect(mixer.size).toBe(0);
    }
  });

  it('crosses the ison over to a new timbre without a jump or a hole, whenever it changes (1amndjny690)', () => {
    const turn = Math.round(SAMPLE_RATE / PA);
    for (const from of TIMBRES) {
      for (const to of TIMBRES.filter((timbre) => timbre !== from)) {
        // Every change a little further along the ison's wave, of 194 samples: 41 of them go all around it.
        for (let after = 100; after < 141; after++) {
          const { mixer, start, play } = setUp();
          start('ison', PA, from);
          const before = play(after).subarray(-20 * QUANTUM);
          start('ison', PA, to);
          const change = Float32Array.from([...before.subarray(-turn), ...play(10)]);
          const then = play(20);
          const which = `${from} to ${to} after ${after}`;
          expect(largestStep(change), which).toBeLessThan(1.02 * Math.max(largestStep(before), largestStep(then)));
          // One turn of the wave at a time, against the quieter and the louder of the two timbres.
          const levels = [rms(before), rms(then)];
          for (let at = 0; at + turn <= change.length; at += turn / 2) {
            const level = rms(change.subarray(at, at + turn));
            expect(level, which).toBeGreaterThan(0.95 * Math.min(...levels));
            expect(level, which).toBeLessThan(1.05 * Math.max(...levels));
          }
          expect(mixer.size).toBe(1);
        }
      }
    }
  });

  it('keeps the level of an ison that changes its timbre in the middle of a glide', () => {
    const turn = Math.round(SAMPLE_RATE / PA);
    for (let after = 100; after < 141; after++) {
      const { mixer, start, play } = setUp();
      start('ison', PA, 'CLEAN');
      const before = rms(play(after));
      mixer.handle({ type: 'retune', id: 'ison', frequency: VOU });
      play(4);
      start('ison', VOU, 'SOFT');
      const change = play(8);
      const then = rms(play(20));
      for (let at = 0; at + turn <= change.length; at += turn / 2) {
        const level = rms(change.subarray(at, at + turn));
        // The two part a little as they cross, each at its own pitch: 84% at worst. Begun on its own wave, 20%.
        expect(level, `after ${after}, at ${at}`).toBeGreaterThan(0.8 * Math.min(before, then));
      }
    }
  });

  it('starts a voice again while it fades out without cutting the fade', () => {
    const { mixer, start, play } = setUp();
    start('ison', PA);
    play(37);
    mixer.handle({ type: 'stop', id: 'ison' });
    const fading = play(3);
    start('ison', VOU);
    const again = play(20);
    expect(Math.abs(again[0] - fading[fading.length - 1])).toBeLessThan(sineStep(PA, 1));
    expect(largestStep(again)).toBeLessThan(sineStep(VOU, 2));
    expect(mixer.size).toBe(1);
  });

  it('tells once that a voice sounds, and refuses a pitch it cannot play', () => {
    const { mixer, rendering, start, play } = setUp();
    start('ison', Number.NaN);
    expect(mixer.size).toBe(0);
    start('ison', PA);
    expect(rendering).not.toHaveBeenCalled();
    // Started again before it sounded: only the later start is heard.
    start('ison', PA);
    play(3);
    expect(rendering.mock.calls).toEqual([['ison', 3]]);
    expect(mixer.size).toBe(1);
  });
});
