import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from './audio-poc-engine';
import { BackgroundIson } from './background-ison';
import type { TouchTonePlayerPlugin } from './native/touch-tone-player';
import type { ToneTimbreName } from './tone-voice';
import { TOUCH_VOICES, TouchTones } from './touch-tones';

describe('TouchTones', () => {
  function setUp(): {
    tones: TouchTones;
    engine: {
      ensureStarted: ReturnType<typeof vi.fn>;
      startTone: ReturnType<typeof vi.fn>;
      stopTone: ReturnType<typeof vi.fn>;
      heardInMs: ReturnType<typeof vi.fn>;
      ctx: unknown;
    };
    native: TouchTonePlayerPlugin & {
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      close: ReturnType<typeof vi.fn>;
    };
    background: { tone: ReturnType<typeof vi.fn>; endTone: ReturnType<typeof vi.fn> };
  } {
    const engine = {
      ensureStarted: vi.fn(() => Promise.resolve({})),
      startTone: vi.fn(),
      stopTone: vi.fn(),
      heardInMs: vi.fn(() => 370),
      ctx: {},
    };
    const background = { tone: vi.fn((): Promise<number | null> => Promise.resolve(90)), endTone: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioPocEngine, useValue: engine },
        { provide: BackgroundIson, useValue: background },
      ],
    });
    const native = {
      start: vi.fn((_options: { frequency: number; timbre: ToneTimbreName }) => Promise.resolve()),
      stop: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
    };
    return { tones: TestBed.inject(TouchTones), engine, native, background };
  }

  it('plays through the native player in the app', () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    tones.start(220, 'SOFT');
    tones.stop();
    tones.close();
    expect(native.start).toHaveBeenCalledWith({ frequency: 220, timbre: 'SOFT' });
    expect(native.stop).toHaveBeenCalledTimes(2);
    expect(native.close).toHaveBeenCalledTimes(1);
    expect(engine.startTone).not.toHaveBeenCalled();
  });

  it('plays through the worklet in a browser, and a stop drops a start still waiting for its context', async () => {
    const { tones, engine } = setUp();
    tones.useNative(null);
    tones.start(220, 'CLEAN');
    tones.stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(engine.startTone).not.toHaveBeenCalled();

    tones.start(330, 'CRYSTAL');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledWith(TOUCH_VOICES[0], 330, 'CRYSTAL'));
    tones.stop();
    expect(engine.stopTone).toHaveBeenCalledWith(TOUCH_VOICES[0]);
  });

  it("plays over the page's own ison in the worklet in the app too, each tone fading out under the next", async () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    // It says how late it is heard, which the native player does not.
    expect(tones.start(247, 'SOFT', 'page')).toBe(370);
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenLastCalledWith(TOUCH_VOICES[0], 247, 'SOFT'));
    expect(engine.stopTone).not.toHaveBeenCalled();
    tones.start(277, 'SOFT', 'page');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenLastCalledWith(TOUCH_VOICES[1], 277, 'SOFT'));
    expect(engine.stopTone.mock.calls).toEqual([[TOUCH_VOICES[0]]]);
    expect(native.start).not.toHaveBeenCalled();
    tones.stop();
    expect(engine.stopTone).toHaveBeenLastCalledWith(TOUCH_VOICES[1]);
  });

  it('leaves no tone behind when the ison comes on or goes off in the middle of the απήχημα', async () => {
    const { tones, engine, native } = setUp();
    tones.useNative(native);
    expect(tones.start(247, 'CLEAN')).toBe(0);
    expect(native.stop).not.toHaveBeenCalled();
    tones.start(277, 'CLEAN', 'page');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledTimes(1));
    expect(native.stop).toHaveBeenCalledTimes(1);
    tones.start(247, 'CLEAN');
    expect(engine.stopTone.mock.calls).toEqual([[TOUCH_VOICES[0]]]);
    expect(native.start).toHaveBeenCalledTimes(2);
  });

  it("plays over the background ison in that ison's own player, and ends its tone there", async () => {
    const { tones, engine, native, background } = setUp();
    tones.useNative(native);
    expect(await tones.start(247, 'SOFT', 'background')).toBe(90);
    expect(await tones.start(277, 'SOFT', 'background')).toBe(90);
    expect(background.tone.mock.calls).toEqual([[247], [277]]);
    // The next one fades it out there by itself.
    expect(background.endTone).not.toHaveBeenCalled();
    expect(native.start).not.toHaveBeenCalled();
    expect(engine.startTone).not.toHaveBeenCalled();
    tones.stop();
    expect(background.endTone).toHaveBeenCalledTimes(1);
    // A stop with nothing there asks nothing of it.
    tones.stop();
    expect(background.endTone).toHaveBeenCalledTimes(1);
  });

  it('plays as without an ison when the background one has just gone silent, unless it was stopped meanwhile', async () => {
    const { tones, native, background } = setUp();
    tones.useNative(native);
    background.tone.mockResolvedValue(null);
    expect(await tones.start(247, 'SOFT', 'background')).toBe(0);
    expect(native.start).toHaveBeenCalledWith({ frequency: 247, timbre: 'SOFT' });
    const late = tones.start(277, 'SOFT', 'background');
    tones.stop();
    await late;
    expect(native.start).toHaveBeenCalledTimes(1);
  });

  it('leaves no tone in the background player when the page takes the ison over', async () => {
    const { tones, engine, native, background } = setUp();
    tones.useNative(native);
    await tones.start(247, 'CLEAN', 'background');
    tones.start(277, 'CLEAN', 'page');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledTimes(1));
    expect(background.endTone).toHaveBeenCalledTimes(1);
  });

  it('never plays a pitch that is not one', () => {
    const { tones, native } = setUp();
    tones.useNative(native);
    tones.start(Number.NaN, 'CLEAN');
    tones.start(0, 'CLEAN');
    expect(native.start).not.toHaveBeenCalled();
  });
});
