import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import { MelodySequence, MelodyTempo } from '../logic/trainer/melody-sequence';
import { type PlannedNoteEvent, type PlannedRound, planRound } from '../logic/trainer/playback-planner';
import { singAlongVolumes } from '../logic/trainer/sing-along';
import { trainerNote } from '../logic/trainer/trainer-note';

import { MELODY_VOICES, MelodyTrainerPlayer, SING_ALONG_ISON_VOICE, clickGain } from './melody-trainer-player';

const [A, B] = MELODY_VOICES;
const ISON = SING_ALONG_ISON_VOICE;

/** The engine calls, in order, with the fake clock's time; a level only where one is given. */
class FakeEngine {
  readonly calls: string[] = [];
  starting: Promise<AudioContext> = Promise.resolve({} as AudioContext);
  ctx: AudioContext | undefined = { currentTime: 0 } as AudioContext;
  ensureStarted(): Promise<AudioContext> {
    return this.starting;
  }
  startTone(id: string, frequency: number, timbre: string, volume?: number): number {
    this.calls.push(
      `${Date.now()} start ${id} ${frequency} ${timbre}${volume === undefined ? '' : ` ${volume.toFixed(2)}`}`,
    );
    return 1;
  }
  stopTone(id: string): void {
    this.calls.push(`${Date.now()} stop ${id}`);
  }
  setToneVolume(id: string, volume: number): void {
    this.calls.push(`${Date.now()} volume ${id} ${volume.toFixed(2)}`);
  }
  scheduleClick(time: number, downbeat: boolean, volume = 1): undefined {
    this.calls.push(`${Date.now()} click ${downbeat ? 'downbeat' : 'beat'} ${volume.toFixed(2)}`);
    return undefined;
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

describe('MelodyTrainerPlayer.playLoop (native MelodySequencePlayer.playLoop, «Ψάλλε μαζί»)', () => {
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

  /** Νη for a χρόνος and Πα for half, at 60 a minute: each round two χρόνοι, the second half of the last one a rest. */
  const NI_PA = new MelodySequence([trainerNote('NI', 0), trainerNote('PA', 0, 0.5)]);
  const HZ: Record<string, number> = { NI: 220, PA: 247.5, VOU: 275 };
  const rounds =
    (sequence = NI_PA) =>
    (round: number): PlannedRound =>
      planRound(sequence, MelodyTempo.of(60), round, (note) => HZ[note.phthong]);

  const loop = (isonHz: number | null = 110, sequence = NI_PA): Promise<void> =>
    player.playLoop(
      rounds(sequence),
      isonHz,
      (round, event) => notes.push(`${Date.now()} ${round.index} ${event.phthong}`),
      () => ends.push(Date.now()),
    );

  /** Calls after the loop's own stop of both voices. */
  const sounded = (): string[] => engine.calls.slice(2);

  it('loops at the planned times: the ison first, a click a χρόνος, the guide full, half, then silent', async () => {
    await loop();
    await vi.advanceTimersByTimeAsync(5999);
    expect(engine.calls.slice(0, 2)).toEqual([`0 stop ${A}`, `0 stop ${B}`]);
    expect(sounded()).toEqual([
      `0 start ${ISON} 110 CLEAN 0.60`,
      '0 click downbeat 0.10',
      `0 start ${A} 220 SOFT 1.00`,
      `0 stop ${B}`,
      '1000 click beat 0.10',
      `1000 start ${B} 247.5 SOFT 1.00`,
      `1000 stop ${A}`,
      // The rest to the next whole χρόνος: the last note stops at its own end.
      `1500 stop ${B}`,
      '2000 click downbeat 0.10',
      `2000 start ${A} 220 SOFT 0.50`,
      `2000 stop ${B}`,
      '3000 click beat 0.10',
      `3000 start ${B} 247.5 SOFT 0.50`,
      `3000 stop ${A}`,
      `3500 stop ${B}`,
      // Silent: no note starts, and the one before still fades.
      '4000 click downbeat 0.10',
      `4000 stop ${B}`,
      '5000 click beat 0.10',
      `5000 stop ${A}`,
      `5500 stop ${B}`,
    ]);
    // Every note is still reported, so the line stays lit while the guide is silent.
    expect(notes).toEqual(['0 0 NI', '1000 0 PA', '2000 1 NI', '3000 1 PA', '4000 2 NI', '5000 2 PA']);
    expect(ends).toEqual([]);
  });

  it('counts the two voices over the whole loop, so one round’s last note and the next one’s first never share one', async () => {
    const vou = new MelodySequence([trainerNote('VOU', 0)]);
    await loop(null, vou);
    await vi.advanceTimersByTimeAsync(2500);
    expect(sounded()).toEqual([
      '0 click downbeat 0.10',
      `0 start ${A} 275 SOFT 1.00`,
      `0 stop ${B}`,
      '1000 click downbeat 0.10',
      `1000 start ${B} 275 SOFT 0.50`,
      `1000 stop ${A}`,
      // Silent from the third round: the note before it, on the other voice, still fades.
      '2000 click downbeat 0.10',
      `2000 stop ${B}`,
    ]);
  });

  it('keeps every round on one origin, however late the audio starts', async () => {
    let start!: (context: AudioContext) => void;
    engine.starting = new Promise((resolve) => (start = resolve));
    const playing = loop();
    await vi.advanceTimersByTimeAsync(300);
    start({} as AudioContext);
    await playing;
    await vi.advanceTimersByTimeAsync(3999);
    expect(notes).toEqual(['300 0 NI', '1300 0 PA', '2300 1 NI', '3300 1 PA']);
  });

  it('takes a level at once on the ison, from the next note on the melody, from the next click on the metronome', async () => {
    await loop();
    await vi.advanceTimersByTimeAsync(500);
    const before = engine.calls.length;
    player.setVolumes(singAlongVolumes(0.4, 0.2, 0));
    expect(engine.calls.slice(before)).toEqual([`500 volume ${ISON} 0.20`]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.calls.slice(before + 1)).toEqual([
      `1000 start ${B} 247.5 SOFT 0.40`,
      `1000 stop ${A}`,
      `1500 stop ${B}`,
    ]);
  });

  it('sends a volume to no ison that is not sounding', async () => {
    player.setVolumes(singAlongVolumes(1, 0.2, 1));
    await loop(null);
    player.setVolumes(singAlongVolumes(1, 0.3, 1));
    player.stop();
    expect(engine.calls.some((call) => call.includes(ISON))).toBe(false);
  });

  it('stops at once: the voices and the ison, and no note or click comes after', async () => {
    await loop();
    await vi.advanceTimersByTimeAsync(2100);
    const before = engine.calls.length;
    player.stop();
    expect(engine.calls.slice(before)).toEqual([`2100 stop ${A}`, `2100 stop ${B}`, `2100 stop ${ISON}`]);
    await vi.advanceTimersByTimeAsync(10000);
    expect(engine.calls.length).toBe(before + 3);
    expect(notes.length).toBe(3);
    // A second stop stops the voices again, but no ison any more.
    player.stop();
    expect(engine.calls.slice(before + 3)).toEqual([`12100 stop ${A}`, `12100 stop ${B}`]);
  });

  it('a stop while the audio starts sounds nothing, and ends nothing', async () => {
    let start!: (context: AudioContext) => void;
    engine.starting = new Promise((resolve) => (start = resolve));
    const playing = loop();
    player.stop();
    start({} as AudioContext);
    await playing;
    await vi.advanceTimersByTimeAsync(5000);
    expect(engine.calls.filter((call) => / (start|click) /.test(call))).toEqual([]);
    expect([notes, ends]).toEqual([[], []]);
  });

  it('ends at once when there is nothing to play, or no audio, and sounds nothing', async () => {
    await loop(110, new MelodySequence([]));
    expect(ends).toEqual([0]);
    engine.starting = Promise.reject(new Error('no audio'));
    await loop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(ends).toEqual([0, 0]);
    expect(engine.calls.filter((call) => / (start|click) /.test(call))).toEqual([]);
  });

  it('clicks nothing without a context, nor at a level of 0', async () => {
    engine.ctx = undefined;
    await loop();
    await vi.advanceTimersByTimeAsync(1500);
    engine.ctx = { currentTime: 0 } as AudioContext;
    player.setVolumes(singAlongVolumes(1, 0.6, 0));
    await vi.advanceTimersByTimeAsync(2000);
    expect(engine.calls.filter((call) => call.includes('click'))).toEqual([]);
  });

  it('a new loop replaces the one before, and so does a play', async () => {
    await loop();
    await vi.advanceTimersByTimeAsync(500);
    await loop(null);
    await vi.advanceTimersByTimeAsync(1000);
    await player.play(
      [{ index: 0, phthong: 'VOU', frequencyHz: 275, startMillis: 0, durationMillis: 100 }],
      () => {
        notes.push(`${Date.now()} play`);
      },
      () => ends.push(Date.now()),
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(notes).toEqual(['0 0 NI', '500 0 NI', '1500 0 PA', '1500 play']);
    expect(ends).toEqual([1600]);
  });

  it('holds no fired timer, however long it loops', async () => {
    await loop();
    await vi.advanceTimersByTimeAsync(60000);
    expect((player as unknown as { timers: Set<unknown> }).timers.size).toBeLessThan(20);
  });

  it('sounds the ison alone for «Παραλλαγή με αναμονή», at the loop’s level, until a stop', async () => {
    player.setVolumes(singAlongVolumes(1, 0.3, 0.6));
    await player.ison(110);
    expect(sounded()).toEqual([`0 start ${ISON} 110 CLEAN 0.30`]);
    player.setVolumes(singAlongVolumes(1, 0.5, 0.6));
    player.stop();
    expect(sounded().slice(1)).toEqual([`0 volume ${ISON} 0.50`, `0 stop ${A}`, `0 stop ${B}`, `0 stop ${ISON}`]);

    // Stopped while the audio starts: it never sounds.
    let started!: (context: AudioContext) => void;
    engine.starting = new Promise((resolve) => (started = resolve));
    const calls = engine.calls.length;
    const sounding = player.ison(110);
    player.stop();
    started({} as AudioContext);
    await sounding;
    expect(engine.calls.slice(calls).filter((call) => call.includes('start'))).toEqual([]);
  });
});

describe('clickGain (native MetronomeClicker, ToneGenerator)', () => {
  it('is half a decibel less a whole percent from the full click, and nothing at 0', () => {
    expect([0, 0.004, 0.005, 0.6, 0.8, 1, 1.5].map((volume) => Number(clickGain(volume).toFixed(4)))).toEqual([
      0, 0, 0.0033, 0.1, 0.3162, 1, 1,
    ]);
  });
});
