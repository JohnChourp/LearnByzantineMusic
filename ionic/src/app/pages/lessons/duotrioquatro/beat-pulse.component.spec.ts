import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BeatMetronome, HapticBeatVibrator } from '../../../audio/beat-metronome';
import { BEAT_GROUPINGS } from '../../../audio/metronome-beats';
import { MetronomePrefs } from '../../../audio/metronome-prefs';
import type { KeyValueStore } from '../../../settings/app-language';

import { BeatPulseComponent } from './beat-pulse.component';

function memoryStore(initial: Record<string, string>): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    get: ({ key }) => Promise.resolve({ value: key in data ? data[key] : null }),
    set: ({ key, value }) => {
      data[key] = value;
      return Promise.resolve();
    },
  };
}

describe('BeatPulseComponent (review of PR 213)', () => {
  const end = vi.fn();

  function setUp(store = memoryStore({})): BeatPulseComponent {
    end.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: BeatMetronome, useValue: { run: () => Promise.resolve({ end, handPhase: () => 0 }) } }],
    });
    TestBed.inject(MetronomePrefs).useStore(store);
    const component = TestBed.runInInjectionContext(() => new BeatPulseComponent());
    // No template sets the input here: the effects read this one.
    (component as unknown as { grouping: () => unknown }).grouping = signal(BEAT_GROUPINGS[1]);
    return component;
  }

  /** Starts a run as the effect would, without the template. */
  async function playing(component: BeatPulseComponent): Promise<void> {
    component.playing.set(true);
    await (component as unknown as { restart(p: boolean, b: number, bpm: number): Promise<void> }).restart(true, 3, 80);
  }

  it('ends the run at once on stop, before any effect runs', async () => {
    const component = setUp();
    await playing(component);
    component.stop();
    expect(end).toHaveBeenCalledTimes(1);
    expect(component.playing()).toBe(false);
  });

  it('ends the run at once when a cell is tapped, and lights that cell', async () => {
    const component = setUp();
    await playing(component);
    component.pick(3);
    expect(end).toHaveBeenCalledTimes(1);
    expect(component.activeBeat()).toBe(3);
  });

  it('keeps the other stored switches when one is flipped before they are read', async () => {
    const store = memoryStore({ metronome_vibrate: 'true', metronome_silent: 'true', metronome_foot_mode: 'true' });
    const component = setUp(store);
    component.choose({ foot: false });
    await vi.waitFor(() => expect(store.data['metronome_foot_mode']).toBe('false'));
    expect(store.data['metronome_silent']).toBe('true');
    expect(component.options()).toEqual({ vibrate: true, silent: true, foot: false });
  });

  it('shows no vibration switch and lets no «Σιωπηλά» mute a device until it says it can vibrate', () => {
    const component = setUp(memoryStore({ metronome_silent: 'true' }));
    expect(component.canVibrate()).toBe(false);
    expect(component.effective().silent).toBe(false);
  });
});

describe('HapticBeatVibrator', () => {
  it('counts as absent until the device answers, and as absent when the question fails', async () => {
    const yes = new HapticBeatVibrator(() => Promise.resolve(true));
    expect(yes.available).toBe(false);
    expect(await yes.detect()).toBe(true);
    expect(yes.available).toBe(true);
    expect(await new HapticBeatVibrator(() => Promise.resolve(false)).detect()).toBe(false);
    expect(await new HapticBeatVibrator(() => Promise.reject(new Error('no plugin'))).detect()).toBe(false);
  });
  it('on Android plays the native app\'s own pulse, strong on the θέση and light on the άρση', async () => {
    const pulse = vi.fn(() => Promise.resolve());
    const vibrator = new HapticBeatVibrator(() => Promise.resolve(true), true, pulse);
    vibrator.pulse('STRONG');
    vibrator.pulse('LIGHT');
    expect(pulse.mock.calls).toEqual([[true], [false]]);
    // A pulse that fails is a missed beat, not an error.
    pulse.mockReturnValueOnce(Promise.reject(new Error('no vibrator')));
    expect(() => vibrator.pulse('STRONG')).not.toThrow();
  });
});

