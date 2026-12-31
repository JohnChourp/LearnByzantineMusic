import { TestBed } from '@angular/core/testing';

import { AudioPocEngine } from './audio-poc-engine';
import { ISON_VOICE, PageIson } from './page-ison';

describe('PageIson', () => {
  function setUp(): {
    ison: PageIson;
    engine: Record<'ensureStarted' | 'startTone' | 'retuneTone' | 'stopTone', ReturnType<typeof vi.fn>>;
  } {
    const engine = {
      ensureStarted: vi.fn(() => Promise.resolve({})),
      startTone: vi.fn(),
      retuneTone: vi.fn(),
      stopTone: vi.fn(),
      ctx: {},
    };
    TestBed.configureTestingModule({ providers: [{ provide: AudioPocEngine, useValue: engine }] });
    return { ison: TestBed.inject(PageIson), engine };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('starts a silent ison, glides a sounding one, and restarts it on a new timbre', async () => {
    const { ison, engine } = setUp();
    ison.hold(220, 'CLEAN');
    expect(ison.sounds).toBe(false);
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledWith(ISON_VOICE, 220, 'CLEAN'));
    expect(ison.sounds).toBe(true);
    ison.hold(247.5, 'CLEAN');
    expect(engine.retuneTone).toHaveBeenCalledWith(ISON_VOICE, 247.5);
    expect(engine.startTone).toHaveBeenCalledTimes(1);
    ison.hold(247.5, 'SOFT');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenLastCalledWith(ISON_VOICE, 247.5, 'SOFT'));
    ison.hold(null, 'SOFT');
    expect(engine.stopTone).toHaveBeenCalledWith(ISON_VOICE);
    expect(ison.sounds).toBe(false);
  });

  it('drops a start still waiting for its context when it is silenced', async () => {
    const { ison, engine } = setUp();
    ison.hold(220, 'CLEAN');
    ison.hold(null, 'CLEAN');
    await Promise.resolve();
    await Promise.resolve();
    expect(engine.startTone).not.toHaveBeenCalled();
  });

  it('starts a change made while the context starts on the latest pitch, never retuning a voice not yet started', async () => {
    const { ison, engine } = setUp();
    ison.hold(220, 'CLEAN');
    ison.hold(247.5, 'CLEAN');
    await vi.waitFor(() => expect(engine.startTone).toHaveBeenCalledWith(ISON_VOICE, 247.5, 'CLEAN'));
    expect(engine.startTone).toHaveBeenCalledTimes(1);
    expect(engine.retuneTone).not.toHaveBeenCalled();
    ison.hold(264, 'CLEAN');
    expect(engine.retuneTone).toHaveBeenCalledWith(ISON_VOICE, 264);
  });
});
