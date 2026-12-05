import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TouchTones } from '../../audio/touch-tones';
import { modeLadder, scaleOf } from '../../logic/modes/scales';
import { modeOf } from '../../logic/music/mode';
import { EightModesPrefs, GLOBAL_BASE_SHIFT_KEY, SELECTED_MODE_KEY, baseShiftKey } from '../../modes/eight-modes-prefs';
import { TheoryNavigation } from '../../modes/theory-navigation';
import type { KeyValueStore } from '../../settings/app-language';

import { EightModesPage } from './eight-modes.page';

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

describe('EightModesPage (native EightModesActivity, EightModesScreen)', () => {
  const tones = { start: vi.fn(), stop: vi.fn(), close: vi.fn() };
  const navigation = { showMenu: vi.fn(() => Promise.resolve()) };

  async function open(
    initial: Record<string, string> = {},
    mode?: string,
  ): Promise<{ page: EightModesPage; data: Record<string, string> }> {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: TouchTones, useValue: tones },
        { provide: TheoryNavigation, useValue: navigation },
      ],
    });
    const store = memoryStore(initial);
    TestBed.inject(EightModesPrefs).useStore(store);
    const page = TestBed.runInInjectionContext(() => new EightModesPage());
    (page as unknown as { mode: () => string | undefined }).mode = signal(mode);
    await vi.waitFor(() => expect(page.selected()).not.toBeNull());
    return { page, data: store.data };
  }

  afterEach(() => TestBed.resetTestingModule());

  it('opens on the mode last picked here, with its saved shift and timbre', async () => {
    const { page } = await open({
      [SELECTED_MODE_KEY]: 'varys',
      selected_tone_timbre: 'SOFT',
      [baseShiftKey('varys')]: '6',
    });
    expect(page.row().mode.key).toBe('varys');
    expect(page.timbre()).toBe('SOFT');
    expect(page.ownShift()).toBe(6);
    expect(page.accent().accent).toBe('orange');
  });

  it('opens on a passed mode for this opening only, and saves a mode only when one is tapped', async () => {
    const { page, data } = await open({ [SELECTED_MODE_KEY]: 'varys' }, 'second');
    expect(page.row().mode.key).toBe('second');
    expect(data[SELECTED_MODE_KEY]).toBe('varys');

    page.pick(0);
    await Promise.resolve();
    expect(data[SELECTED_MODE_KEY]).toBe('first');
    expect(tones.stop).toHaveBeenCalled();
  });

  it('builds the ladder with the mode’s shift plus the voice’s, but shows and saves only the mode’s own', async () => {
    const { page, data } = await open({ [GLOBAL_BASE_SHIFT_KEY]: '4', [baseShiftKey('first')]: '2' });
    const expected = modeLadder(scaleOf(modeOf('first')), 6);
    expect(page.ladder().frequencies).toEqual(expected.frequencies);
    expect(page.globalShift()).toBe(4);

    page.moveShift(40);
    await Promise.resolve();
    expect(page.ownShift()).toBe(36);
    expect(data[baseShiftKey('first')]).toBe('36');
    page.resetShift();
    await Promise.resolve();
    expect(page.ownShift()).toBe(0);
  });

  it('sounds the φθόγγος under the finger at the chosen timbre, and lets it go', async () => {
    const { page } = await open({ selected_tone_timbre: 'CRYSTAL' });
    page.touch(3);
    expect(tones.start).toHaveBeenCalledWith(page.ladder().frequencies[3], 'CRYSTAL');
    expect(page.nowPlaying()).toBe(page.ladder().labels[3]);
    page.touch(-1);
    expect(tones.stop).toHaveBeenCalled();
    expect(page.nowPlaying()).toBeNull();
  });

  it('a new timbre or a hidden page cuts a held tone; leaving closes the native stream', async () => {
    const { page, data } = await open();
    page.touch(2);
    page.chooseTimbre('SOFT');
    expect(page.activeIndex()).toBe(-1);
    expect(tones.stop).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(data['selected_tone_timbre']).toBe('SOFT');

    page.ionViewWillLeave();
    expect(tones.close).toHaveBeenCalled();
  });

  it('a screen reader’s activation pulses the tone for a moment', async () => {
    vi.useFakeTimers();
    try {
      const { page } = await open();
      page.pulse(5);
      expect(tones.start).toHaveBeenCalledWith(page.ladder().frequencies[5], 'CLEAN');
      vi.advanceTimersByTime(649);
      expect(tones.stop).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(tones.stop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the ☰ opens the pages menu with no page ticked and no way back to itself', async () => {
    const { page } = await open();
    page.openMenu();
    expect(navigation.showMenu).toHaveBeenCalledWith(null, false);
  });
});
