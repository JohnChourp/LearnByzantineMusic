import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import type { PlannedNoteEvent } from '../logic/trainer/playback-planner';

import { MELODY_VOICES, MelodyTrainerPlayer } from './melody-trainer-player';

const [A, B] = MELODY_VOICES;

/** The engine calls, in order, with the fake clock's time. */
class FakeEngine {
  readonly calls: string[] = [];
  starting: Promise<AudioContext> = Promise.resolve({} as AudioContext);
  ensureStarted(): Promise<AudioContext> {
    return this.starting;
  }
  startTone(id: string, frequency: number, timbre: string): number {
    this.calls.push(`${Date.now()} start ${id} ${frequency} ${timbre}`);
    return 1;
  }
  stopTone(id: string): void {
    this.calls.push(`${Date.now()} stop ${id}`);
  }
}

/** Three notes: 500 ms, 250 ms, then 1000 ms. */
const PLAN: PlannedNoteEvent[] = [
  { index: 0, phthong: 'NI', frequencyHz: 220, startMillis: 0, durationMillis: 500 },
  { index: 1, phthong: 'PA', frequencyHz: 247.5, startMillis: 500, durationMillis: 250 },
  { index: 2, phthong: 'VOU', frequencyHz: 275, startMillis: 750, durationMillis: 1000 },
];

describe('MelodyTrainerPlayer (native MelodySequencePlayer.play)', () => {
  let engine: FakeEngine;
  let player: MelodyTrainerPlayer;
  let notes: string[];
  let ends: number[];

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    engine = new FakeEngine();
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    player = TestBed.inject(MelodyTrainerPlayer);
    notes = [];
    ends = [];
  });

  afterEach(() => vi.useRealTimers());

  const play = (plan: readonly PlannedNoteEvent[] = PLAN): Promise<void> =>
    player.play(
      plan,
      (event) => notes.push(`${Date.now()} ${event.phthong}`),
      () => ends.push(Date.now()),
    );

  /** Calls after the play's own stop of both voices. */
  const sounded = (): string[] => engine.calls.slice(2);

  it('starts each note at its planned time on the two voices in turn, the one before fading, then ends once', async () => {
    await play();
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.calls.slice(0, 2)).toEqual([`0 stop ${A}`, `0 stop ${B}`]);
    expect(sounded()).toEqual([
      `0 start ${A} 220 SOFT`,
      `0 stop ${B}`,
      `500 start ${B} 247.5 SOFT`,
      `500 stop ${A}`,
      `750 start ${A} 275 SOFT`,
      `750 stop ${B}`,
      `1750 stop ${A}`,
      `1750 stop ${B}`,
    ]);
    expect(notes).toEqual(['0 NI', '500 PA', '750 VOU']);
    expect(ends).toEqual([1750]);
  });

  it('keeps every note on one origin, however late the audio starts', async () => {
    let start!: (context: AudioContext) => void;
    engine.starting = new Promise((resolve) => (start = resolve));
    const playing = play();
    await vi.advanceTimersByTimeAsync(300);
    start({} as AudioContext);
    await playing;
    await vi.advanceTimersByTimeAsync(5000);
    expect(notes).toEqual(['300 NI', '800 PA', '1050 VOU']);
    expect(ends).toEqual([2050]);
  });

  it('stops at once: nothing of the melody, nor its end, comes after', async () => {
    await play();
    await vi.advanceTimersByTimeAsync(600);
    const before = engine.calls.length;
    player.stop();
    expect(engine.calls.slice(before)).toEqual([`600 stop ${A}`, `600 stop ${B}`]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.calls.length).toBe(before + 2);
    expect(notes).toEqual(['0 NI', '500 PA']);
    expect(ends).toEqual([]);
  });

  it('a stop while the audio starts plays nothing and ends nothing', async () => {
    let start!: (context: AudioContext) => void;
    engine.starting = new Promise((resolve) => (start = resolve));
    const playing = play();
    player.stop();
    start({} as AudioContext);
    await playing;
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.calls.filter((call) => call.includes('start'))).toEqual([]);
    expect(notes).toEqual([]);
    expect(ends).toEqual([]);
  });

  it('a stop is final even when the audio then fails to start: nothing ends after it', async () => {
    let fail!: (error: Error) => void;
    engine.starting = new Promise((_, reject) => (fail = reject));
    const playing = play();
    player.stop();
    fail(new Error('no audio'));
    await playing;
    expect(ends).toEqual([]);
  });

  it('a new play replaces the one before: the old one neither sounds nor ends again', async () => {
    await play();
    await vi.advanceTimersByTimeAsync(600);
    await play([PLAN[2]]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(notes).toEqual(['0 NI', '500 PA', '1350 VOU']);
    expect(ends).toEqual([2350]);
  });

  it('ends at once when there is nothing to play, or no audio', async () => {
    await play([]);
    expect(ends).toEqual([0]);
    engine.starting = Promise.reject(new Error('no audio'));
    await play();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ends).toEqual([0, 0]);
    expect(notes).toEqual([]);
  });
});
