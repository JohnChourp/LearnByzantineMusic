import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { Subject, of } from 'rxjs';

import { BackgroundIson } from '../audio/background-ison';
import { backgroundIsonCall } from '../audio/background-ison-call';
import type { BackgroundIsonRequest } from '../audio/native/background-ison';
import { TouchTones } from '../audio/touch-tones';
import greek from '../i18n/strings/el.json';
import { sameIson } from '../logic/lectern/background-sync';
import { type IsonRequest, heldIson } from '../logic/modes/ison-drone';
import { modeOf } from '../logic/music/mode';
import { Phthong } from '../logic/music/phthong';
import {
  EightModesPrefs,
  GLOBAL_BASE_SHIFT_KEY,
  ISON_IN_BACKGROUND_KEY,
  baseShiftKey,
} from '../modes/eight-modes-prefs';

import { LecternDrone, LecternIson } from './lectern-ison';
import { LecternPages, lecternPagesKey } from './lectern-pages';

const SHA = 'a'.repeat(64);

describe('LecternIson (native LecternReaderViewModel)', () => {
  const drone = { hold: vi.fn(), sounds: true };
  const tones = { start: vi.fn((..._asked: unknown[]) => 0), stop: vi.fn(), close: vi.fn() };
  const strings = greek as unknown as Record<string, string>;
  const background = {
    available: true,
    playing: signal<BackgroundIsonRequest | null>(null),
    refusals: new Subject<void>(),
    play: vi.fn((_call: BackgroundIsonRequest) => Promise.resolve(true)),
    stop: vi.fn(),
  };

  const ison = (key: string, baseShiftMoria = 0, choice: Phthong | null = null): IsonRequest => ({
    mode: modeOf(key),
    baseShiftMoria,
    choice,
  });
  const hz = (request: IsonRequest): number => heldIson(request)!.frequencyHz;
  const callOf = (request: IsonRequest): BackgroundIsonRequest =>
    backgroundIsonCall(request, 'CLEAN', (key) => strings[key])!;
  const map = (...pages: [pageIndex: number, mode: string, shiftMoria?: number][]): string =>
    JSON.stringify({
      schemaVersion: 1,
      assignments: pages.map(([pageIndex, mode, shiftMoria = 0]) => ({ pageIndex, mode, shiftMoria })),
    });
  /** What the reader itself sounds now. */
  const heard = (): unknown => drone.hold.mock.lastCall?.[0] ?? null;
  const publish = (call: BackgroundIsonRequest | null): void => {
    background.playing.set(call);
    TestBed.tick();
  };
  const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

  async function open(
    stored: string | null,
    prefs: Record<string, string> = {},
    playing: BackgroundIsonRequest | null = null,
  ): Promise<{ bar: LecternIson; data: Record<string, string> }> {
    vi.clearAllMocks();
    background.playing.set(playing);
    const data: Record<string, string> = { ...prefs, ...(stored && { [lecternPagesKey(SHA)]: stored }) };
    const store = {
      get: ({ key }: { key: string }) => Promise.resolve({ value: data[key] ?? null }),
      set: ({ key, value }: { key: string; value: string }) => {
        data[key] = value;
        return Promise.resolve();
      },
    };
    TestBed.configureTestingModule({
      providers: [
        LecternIson,
        { provide: LecternDrone, useValue: drone },
        { provide: TouchTones, useValue: tones },
        { provide: BackgroundIson, useValue: background },
        {
          provide: TranslocoService,
          useValue: { translate: (key: string) => strings[key] ?? key, load: () => of(strings) },
        },
      ],
    });
    TestBed.inject(EightModesPrefs).useStore(store);
    TestBed.inject(LecternPages).useStore(store);
    const bar = TestBed.inject(LecternIson);
    TestBed.tick();
    bar.enter();
    await bar.open(SHA, 0);
    await settle();
    return { bar, data };
  }

  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('sounds the page’s setting, follows the pages, and falls silent when it is left', async () => {
    const { bar } = await open(map([1, 'first'], [3, 'plagal_first', -3]), { [GLOBAL_BASE_SHIFT_KEY]: '2' });
    // No ήχος holds on the first page: nothing to turn on.
    bar.setOn(true);
    expect([bar.sounding(), bar.on()]).toEqual([null, false]);

    bar.turnedTo(2);
    bar.setOn(true);
    expect(heard()).toBe(hz(ison('first', 2)));
    expect(bar.setOnPage()).toBe(false);
    bar.turnedTo(3);
    expect(heard()).toBe(hz(ison('plagal_first', -1)));
    bar.turnedTo(0);
    expect(heard()).toBeNull();
    // Still on: the next page with a setting sounds.
    bar.turnedTo(1);
    expect(heard()).toBe(hz(ison('first', 2)));

    bar.leave();
    expect(heard()).toBeNull();
    bar.enter();
    await settle();
    expect(heard()).toBe(hz(ison('first', 2)));
    expect(background.play).not.toHaveBeenCalled();
  });

  it('stores every change under the PDF’s own name, and a new ήχος starts at its shift on the 8 Ήχοι page', async () => {
    const { bar, data } = await open(null, { [baseShiftKey('second')]: '5' });
    const stored = () => JSON.parse(data[lecternPagesKey(SHA)]).assignments;
    bar.turnedTo(2);
    bar.chooseMode(modeOf('second'));
    expect(stored()).toEqual([{ pageIndex: 2, mode: 'second', shiftMoria: 5 }]);
    bar.setOn(true);
    bar.turnedTo(4);
    bar.chooseIson(new Phthong('PA'));
    expect(heard()).toBe(hz(ison('second', 5, new Phthong('PA'))));
    bar.chooseShift(-1);
    expect(stored()).toEqual([
      { pageIndex: 2, mode: 'second', shiftMoria: 5 },
      { pageIndex: 4, mode: 'second', shiftMoria: -1, ison: { phthong: 'PA', octave: 0 } },
    ]);
    bar.clear();
    expect(stored()).toHaveLength(1);
    expect(heard()).toBe(hz(ison('second', 5)));
  });

  it('shows nothing for a newer app’s map, and never writes over it', async () => {
    const newer = map([0, 'first']).replace('"schemaVersion":1', '"schemaVersion":2');
    const { bar, data } = await open(newer);
    expect([bar.readOnly(), bar.sounding()]).toEqual([true, null]);
    bar.chooseMode(modeOf('second'));
    expect(data[lecternPagesKey(SHA)]).toBe(newer);
  });

  it('a map that could not be read is never saved over: it is read again for the next try', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stored = map([3, 'varys']);
    const load = vi.spyOn(LecternPages.prototype, 'load').mockRejectedValueOnce(new Error('busy'));
    const { bar, data } = await open(stored);
    const notKept = vi.fn();
    bar.notKept.subscribe(notKept);
    bar.chooseMode(modeOf('second'));
    expect([data[lecternPagesKey(SHA)], bar.sounding(), notKept.mock.calls.length]).toEqual([stored, null, 1]);
    await settle();
    bar.chooseMode(modeOf('second'));
    expect(data[lecternPagesKey(SHA)]).toBe(map([0, 'second'], [3, 'varys']));
    expect([load.mock.calls.length, notKept.mock.calls.length]).toEqual([2, 1]);
    load.mockRestore();
    quiet.mockRestore();
  });

  it('says when a change was not stored', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { bar } = await open(null);
    const notKept = vi.fn();
    bar.notKept.subscribe(notKept);
    const save = vi.spyOn(LecternPages.prototype, 'save').mockRejectedValueOnce(new Error('full'));
    bar.chooseMode(modeOf('second'));
    await settle();
    expect([notKept.mock.calls.length, bar.sounding()]).toEqual([1, ison('second')]);
    save.mockRestore();
    quiet.mockRestore();
  });

  it('plays the απήχημα on its own, and a page turn cuts it', async () => {
    const { bar } = await open(map([0, 'first']));
    vi.useFakeTimers();
    bar.toggleApichima();
    expect(bar.apichima.index()).toBe(0);
    vi.advanceTimersByTime(520);
    expect(bar.apichima.index()).toBe(1);
    expect(tones.start.mock.calls.map(([tone]) => tone)).toEqual(bar.apichimaTones()!.slice(0, 2));
    // With the reader's own ison, which it plays itself.
    expect(tones.start.mock.calls.every(([, , under]) => under === 'page')).toBe(true);
    bar.turnedTo(1);
    expect([bar.apichima.index(), tones.stop.mock.calls.length]).toEqual([-1, 1]);
    vi.advanceTimersByTime(5000);
    expect(tones.start).toHaveBeenCalledTimes(2);
  });

  describe('with «Συνέχισε στο παρασκήνιο»', () => {
    const on = { [ISON_IN_BACKGROUND_KEY]: 'true' };
    const sent = (): BackgroundIsonRequest | undefined => background.play.mock.lastCall?.[0];

    it('the service plays it, page after page, and goes on after the reader', async () => {
      const { bar } = await open(map([0, 'first'], [1, 'varys', 4]), on);
      bar.setOn(true);
      expect(sent()).toEqual(callOf(ison('first')));
      publish(sent()!);
      bar.turnedTo(1);
      expect(sent()).toEqual(callOf(ison('varys', 4)));
      publish(sent()!);
      bar.leave();
      expect(background.stop).not.toHaveBeenCalled();
      expect(background.play).toHaveBeenCalledTimes(2);
      expect(drone.hold.mock.calls.every(([tone]) => tone === null)).toBe(true);
      bar.enter();
      await settle();
      bar.setOn(false);
      expect(background.stop).toHaveBeenCalledTimes(1);
    });

    it('a φθόγγος moved from the notification shows until a page with its own ήχος, and is never stored', async () => {
      const { bar, data } = await open(map([0, 'first'], [2, 'varys']), on);
      const before = data[lecternPagesKey(SHA)];
      bar.setOn(true);
      publish(sent()!);
      publish(callOf(ison('first', 0, new Phthong('DI'))));
      expect(heldIson(bar.sounding()!)!.phthong.label).toBe('Δι');
      expect(bar.moved()).not.toBeNull();
      expect(background.play).toHaveBeenCalledTimes(1);
      bar.usePageSetting();
      expect([bar.moved(), sent()]).toEqual([null, callOf(ison('first'))]);
      expect(data[lecternPagesKey(SHA)]).toBe(before);

      publish(sent()!);
      publish(null);
      expect(bar.on()).toBe(false);
    });

    it('opened over an ison the 8 Ήχοι page left playing, it shows that one until a page has its own', async () => {
      const left = ison('fourth', 3, new Phthong('VOU'));
      const { bar } = await open(map([2, 'varys']), on, callOf(left));
      expect([bar.on(), bar.sounding()]).toEqual([true, left]);
      bar.turnedTo(1);
      expect(bar.sounding()).toEqual(left);
      expect(background.play).not.toHaveBeenCalled();
      bar.turnedTo(2);
      expect(sent()).toEqual(callOf(ison('varys')));
    });

    it('keeps a χρόα the 8 Ήχοι page left on the ison, until a page has its own ήχος, without it (1amndjnu38p)', async () => {
      const left: IsonRequest = { ...ison('first', 0, new Phthong('PA')), chroa: 'ZYGOS' };
      const { bar } = await open(map([2, 'first']), on, callOf(left));
      expect(sameIson(bar.sounding(), left)).toBe(true);
      expect(bar.sounding()?.baseShiftMoria).toBe(0);
      expect(background.play).not.toHaveBeenCalled();
      bar.turnedTo(2);
      expect(sent()).toEqual(callOf(ison('first')));
    });

    it('a refused service leaves it to the reader, until the service sounds one after all', async () => {
      const { bar } = await open(map([0, 'first'], [1, 'varys']), on);
      bar.setOn(true);
      background.refusals.next();
      publish(null);
      expect([bar.on(), heard()]).toEqual([true, hz(ison('first'))]);

      background.play.mockResolvedValueOnce(false);
      bar.turnedTo(1);
      expect(heard()).toBeNull();
      await settle();
      expect(heard()).toBe(hz(ison('varys')));
      publish(callOf(ison('varys')));
      expect([bar.on(), heard()]).toEqual([true, null]);
    });
  });
});
