import { TestBed } from '@angular/core/testing';

import type { RhythmCue } from '../logic/music/rhythm-timeline';
import { TIME_EQUATIONS } from '../logic/theory/time-characters';
import { equationCues } from '../logic/theory/time-example-playback';

import { AudioPocEngine } from './audio-poc-engine';
import { BeatMetronomeRun } from './beat-metronome';
import { DEFAULT_METRONOME_OPTIONS, type BeatEvent } from './metronome-beats';
import { TimeExamplePlayer } from './time-example-player';

/** The engine calls, in order, with the fake clock's time. */
class FakeEngine {
  readonly calls: string[] = [];
  readonly context = { currentTime: 0, state: 'running' } as unknown as AudioContext;
  /** When the engine was last told it is in use. */
  awakeAt = -1;
  keepAwake(): void {
    this.awakeAt = Date.now();
  }
  ensureStarted(): Promise<AudioContext> {
    return Promise.resolve(this.context);
  }
  startTone(id: string, frequency: number): number {
    this.calls.push(`${Date.now()} start ${id} ${Math.round(frequency)}`);
    return 1;
  }
  stopTone(id: string): void {
    this.calls.push(`${Date.now()} stop ${id}`);
  }
  scheduleClick(time: number, downbeat: boolean): AudioBufferSourceNode {
    this.calls.push(`${Date.now()} click ${downbeat ? 'accent' : 'beat'} @${time.toFixed(3)}`);
    return { stop: () => this.calls.push('cut'), onended: null } as unknown as AudioBufferSourceNode;
  }
}

describe('TimeExamplePlayer (native TimeExamplePlayer, TimePageStopsWhenItLeavesTheScreenTest)', () => {
  let engine: FakeEngine;
  let player: TimeExamplePlayer;

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    engine = new FakeEngine();
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    player = TestBed.inject(TimeExamplePlayer);
  });

  afterEach(() => vi.useRealTimers());

  const listener = (log: string[]) => ({
    onNote: (note: number) => log.push(`note ${note}`),
    onBeat: (beat: number) => log.push(`beat ${beat}`),
    onFinished: () => log.push('finished'),
  });

  it('plays every cue at its own time from one origin, the notes on two voices in turn', async () => {
    const log: string[] = [];
    // Γοργόν at 60: two halves in one χρόνος.
    await player.play(equationCues(TIME_EQUATIONS['gorgo'], 60), listener(log));
    await vi.advanceTimersByTimeAsync(2000);
    expect(log).toEqual(['note 0', 'beat 0', 'note 1', 'finished']);
    const starts = engine.calls.filter((call) => call.includes(' start '));
    expect(starts.map((call) => call.split(' ').slice(0, 3).join(' '))).toEqual([
      '0 start time-example-a',
      '500 start time-example-b',
    ]);
  });

  it('is silent and dark after stop: nothing of the stopped example comes later', async () => {
    const log: string[] = [];
    await player.play(equationCues(TIME_EQUATIONS['argo'], 60), listener(log));
    await vi.advanceTimersByTimeAsync(600);
    player.stop();
    const heard = engine.calls.length;
    const seen = log.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(log.length).toBe(seen);
    expect(engine.calls.slice(heard).some((call) => call.includes('start') || call.includes('click'))).toBe(false);
  });

  it('stops the example before it when another plays', async () => {
    const first: string[] = [];
    const second: string[] = [];
    await player.play(equationCues(TIME_EQUATIONS['triargo'], 60), listener(first));
    await player.play(equationCues(TIME_EQUATIONS['gorgo'], 60), listener(second));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(first).toEqual([]);
    expect(second.at(-1)).toBe('finished');
  });

  it('plays nothing for no cues', async () => {
    const log: string[] = [];
    await player.play([] as RhythmCue[], listener(log));
    await vi.advanceTimersByTimeAsync(1000);
    expect(log).toEqual([]);
  });
});

describe('BeatMetronomeRun (native MetronomeOneScheduleTest)', () => {
  beforeEach(() => vi.useFakeTimers({ now: 0 }));
  afterEach(() => vi.useRealTimers());

  it('queues each click at its absolute context time ahead of it and lights the beat on its own time', async () => {
    const engine = new FakeEngine();
    const context = engine.context as unknown as { currentTime: number };
    const seen: string[] = [];
    const pulses: string[] = [];
    const zone = { run: (f: () => void) => f() };
    const run = new BeatMetronomeRun(
      engine as unknown as AudioPocEngine,
      engine.context,
      zone as never,
      120,
      2,
      () => DEFAULT_METRONOME_OPTIONS,
      { available: true, pulse: (strength) => pulses.push(`${Date.now()} ${strength}`) },
      (event: BeatEvent) => seen.push(`${Date.now()} ${event.beatInGrouping}`),
    );
    // The run starts 0.1 s on; with 0.3 s look-ahead the first beat is queued at once, ahead of its time.
    expect(run.start).toBeCloseTo(0.1);
    expect(engine.calls).toEqual(['0 click accent @0.100']);
    for (let t = 0; t < 1100; t += 25) {
      context.currentTime = t / 1000;
      await vi.advanceTimersByTimeAsync(25);
    }
    run.end();
    // Beats every 0.5 s from 0.1: θέση, άρση, θέση, each queued once, within 0.3 s of the clock.
    expect(engine.calls.filter((c) => c.includes('click')).map((c) => c.split(' ').slice(2).join(' '))).toEqual([
      'accent @0.100',
      'beat @0.600',
      'accent @1.100',
    ]);
    // The third θέση was still ahead when the run ended: queued, never lit.
    expect(seen.map((s) => s.split(' ')[1])).toEqual(['1', '2']);
    expect(Number(seen[0].split(' ')[0])).toBe(100);
    expect(pulses.slice(0, 2).map((p) => p.split(' ')[1])).toEqual(['STRONG', 'LIGHT']);
  });

  it('keeps the engine awake while «Σιωπηλά» counts without a sound, and no longer once it ends', async () => {
    const engine = new FakeEngine();
    const context = engine.context as unknown as { currentTime: number };
    const run = new BeatMetronomeRun(
      engine as unknown as AudioPocEngine,
      engine.context,
      { run: (f: () => void) => f() } as never,
      40,
      2,
      () => ({ ...DEFAULT_METRONOME_OPTIONS, silent: true }),
      { available: true, pulse: () => undefined },
      () => undefined,
    );
    for (let t = 25; t <= 15_000; t += 25) {
      context.currentTime = t / 1000;
      await vi.advanceTimersByTimeAsync(25);
    }
    expect(engine.calls).toEqual([]);
    expect(engine.awakeAt).toBe(15_000);
    run.end();
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.awakeAt).toBe(15_000);
  });

  it('cuts the queued clicks and lights nothing after end', async () => {
    const engine = new FakeEngine();
    const seen: number[] = [];
    const run = new BeatMetronomeRun(
      engine as unknown as AudioPocEngine,
      engine.context,
      { run: (f: () => void) => f() } as never,
      80,
      3,
      () => DEFAULT_METRONOME_OPTIONS,
      { available: false, pulse: () => undefined },
      (event) => seen.push(event.index),
    );
    run.end();
    await vi.advanceTimersByTimeAsync(5000);
    expect(seen).toEqual([]);
    expect(engine.calls).toContain('cut');
  });
});
