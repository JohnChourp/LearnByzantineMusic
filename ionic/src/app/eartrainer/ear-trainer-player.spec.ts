import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from '../audio/audio-poc-engine';
import { PHRASE_LAST_NOTE_MILLIS, PHRASE_NOTE_MILLIS, phraseIson, phraseRungs } from '../logic/eartrainer/ear-trainer';
import { chroaPhraseRungs } from '../logic/eartrainer/ear-trainer-chroa';
import { modeOf } from '../logic/music/mode';

import { EarTrainerPlayer, ISON_LEAD_MILLIS, PHRASE_ISON_VOICE, PHRASE_VOICE } from './ear-trainer-player';

/** The engine calls, in order, with the fake clock's time. */
class FakeEngine {
  readonly calls: string[] = [];
  starting: Promise<AudioContext> = Promise.resolve({} as AudioContext);
  ensureStarted(): Promise<AudioContext> {
    return this.starting;
  }
  startTone(id: string, frequency: number, timbre: string): number {
    this.calls.push(`${Date.now()} start ${id} ${frequency.toFixed(2)} ${timbre}`);
    return 1;
  }
  retuneTone(id: string, frequency: number): void {
    this.calls.push(`${Date.now()} retune ${id} ${frequency.toFixed(2)}`);
  }
  stopTone(id: string): void {
    this.calls.push(`${Date.now()} stop ${id}`);
  }
}

describe('EarTrainerPlayer (native EarTrainerActivity.play)', () => {
  let engine: FakeEngine;
  let player: EarTrainerPlayer;

  beforeEach(() => {
    vi.useFakeTimers({ now: 0 });
    engine = new FakeEngine();
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    player = TestBed.inject(EarTrainerPlayer);
  });

  afterEach(() => vi.useRealTimers());

  /** The phrase's notes as the engine should get them, from [start] ms on: a start, then a glide to each next rung. */
  function notes(mode: string, start: number): string[] {
    let at = start;
    const rungs = phraseRungs(modeOf(mode));
    return rungs.map((rung, index) => {
      const call =
        index === 0
          ? `${at} start ${PHRASE_VOICE} ${rung.frequencyHz.toFixed(2)} SOFT`
          : `${at} retune ${PHRASE_VOICE} ${rung.frequencyHz.toFixed(2)}`;
      at += index === rungs.length - 1 ? PHRASE_LAST_NOTE_MILLIS : PHRASE_NOTE_MILLIS;
      return call;
    });
  }

  /** Calls after the first [from], the play's own stop of whatever sounded before. */
  const after = (from: number): string[] => engine.calls.slice(from);

  it('plays the ison, then after 700 ms the eleven notes, 450 ms each and 900 the last, then silence', async () => {
    let ended = 0;
    await player.play(modeOf('first'), true, () => ended++);
    await vi.advanceTimersByTimeAsync(20_000);
    const end = ISON_LEAD_MILLIS + 10 * PHRASE_NOTE_MILLIS + PHRASE_LAST_NOTE_MILLIS;
    expect(end).toBe(6100);
    expect(after(2)).toEqual([
      `0 start ${PHRASE_ISON_VOICE} ${phraseIson(modeOf('first')).frequencyHz.toFixed(2)} SOFT`,
      ...notes('first', ISON_LEAD_MILLIS),
      `${end} stop ${PHRASE_VOICE}`,
      `${end} stop ${PHRASE_ISON_VOICE}`,
    ]);
    expect(ended).toBe(1);
  });

  it('without the ison, starts with the first note at once', async () => {
    let ended = 0;
    await player.play(modeOf('varys'), false, () => ended++);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(after(2)).toEqual([...notes('varys', 0), `5400 stop ${PHRASE_VOICE}`, `5400 stop ${PHRASE_ISON_VOICE}`]);
    expect(ended).toBe(1);
  });

  it('a stop is final: no note, nor the end, comes after it', async () => {
    let ended = 0;
    await player.play(modeOf('second'), true, () => ended++);
    await vi.advanceTimersByTimeAsync(1000);
    player.stop();
    const stopped = engine.calls.length;
    expect(after(stopped - 2)).toEqual([`1000 stop ${PHRASE_VOICE}`, `1000 stop ${PHRASE_ISON_VOICE}`]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(engine.calls).toHaveLength(stopped);
    expect(ended).toBe(0);
  });

  it('a new phrase cuts the one before, whose end never comes', async () => {
    const ends: string[] = [];
    await player.play(modeOf('first'), true, () => ends.push('first'));
    await vi.advanceTimersByTimeAsync(1000);
    await player.play(modeOf('fourth'), true, () => ends.push('fourth'));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(ends).toEqual(['fourth']);
    expect(engine.calls.filter((call) => call.includes(' start ')).map((call) => call.split(' ')[0])).toEqual([
      '0',
      '700',
      '1000',
      '1700',
    ]);
  });

  it('a stop while the audio starts drops the phrase', async () => {
    let started: (context: AudioContext) => void = () => undefined;
    engine.starting = new Promise((resolve) => (started = resolve));
    let ended = 0;
    const playing = player.play(modeOf('first'), true, () => ended++);
    player.stop();
    started({} as AudioContext);
    await playing;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(engine.calls.some((call) => call.includes(' start '))).toBe(false);
    expect(ended).toBe(0);
  });

  it('with no audio, a stop before the start gives up still keeps its end from coming', async () => {
    let refuse: (error: Error) => void = () => undefined;
    engine.starting = new Promise((_, reject) => (refuse = reject));
    let ended = 0;
    const playing = player.play(modeOf('first'), true, () => ended++);
    player.stop();
    refuse(new Error('no audio'));
    await playing;
    expect(ended).toBe(0);
  });

  it('with no audio, ends at once', async () => {
    engine.starting = Promise.reject(new Error('no audio'));
    let ended = 0;
    await player.play(modeOf('first'), true, () => ended++);
    expect(ended).toBe(1);
    expect(engine.calls.some((call) => call.includes(' start '))).toBe(false);
  });

  it('plays the χρόα phrase over the plain Πα, the ison of the ήχος exercise, even under Ζυγός (1amndjnu39p)', async () => {
    let ended = 0;
    await player.playChroa('ZYGOS', () => ended++);
    await vi.advanceTimersByTimeAsync(20_000);
    let at = ISON_LEAD_MILLIS;
    const rungs = chroaPhraseRungs('ZYGOS');
    const phrase = rungs.map((rung, index) => {
      const call =
        index === 0
          ? `${at} start ${PHRASE_VOICE} ${rung.frequencyHz.toFixed(2)} SOFT`
          : `${at} retune ${PHRASE_VOICE} ${rung.frequencyHz.toFixed(2)}`;
      at += index === rungs.length - 1 ? PHRASE_LAST_NOTE_MILLIS : PHRASE_NOTE_MILLIS;
      return call;
    });
    expect(at).toBe(ISON_LEAD_MILLIS + 8 * PHRASE_NOTE_MILLIS + PHRASE_LAST_NOTE_MILLIS);
    expect(after(2)).toEqual([
      `0 start ${PHRASE_ISON_VOICE} ${phraseIson(modeOf('first')).frequencyHz.toFixed(2)} SOFT`,
      ...phrase,
      `${at} stop ${PHRASE_VOICE}`,
      `${at} stop ${PHRASE_ISON_VOICE}`,
    ]);
    expect(ended).toBe(1);
  });
});
