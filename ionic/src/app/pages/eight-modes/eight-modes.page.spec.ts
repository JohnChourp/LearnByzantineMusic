import { ChangeDetectorRef, ElementRef, type WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { Subject, of } from 'rxjs';

import { BackgroundIson } from '../../audio/background-ison';
import { backgroundIsonCall } from '../../audio/background-ison-call';
import type { BackgroundIsonRequest } from '../../audio/native/background-ison';
import { PageIson } from '../../audio/page-ison';
import { PitchMirror } from '../../audio/pitch-mirror';
import { TouchTones } from '../../audio/touch-tones';
import { formatAndroid } from '../../i18n/android-format';
import greek from '../../i18n/strings/el.json';
import { ISON_AT_BASE } from '../../learning/lesson-screens';
import { choiceAt } from '../../logic/modes/background-ison';
import { EIGHT_MODES } from '../../logic/modes/eight-modes';
import { isonBase } from '../../logic/modes/ison-drone';
import { misfitOnPlagalSecond } from '../../logic/modes/misfit-scale.testing';
import { modeLadder, scaleOf } from '../../logic/modes/scales';
import { modeOf } from '../../logic/music/mode';
import { Phthong } from '../../logic/music/phthong';
import {
  EightModesPrefs,
  GLOBAL_BASE_SHIFT_KEY,
  ISON_IN_BACKGROUND_KEY,
  SELECTED_MODE_KEY,
  TOUR_SHOWN_KEY,
  VOICE_RANGE_OFFERED_KEY,
  baseShiftKey,
} from '../../modes/eight-modes-prefs';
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
  const tones = { start: vi.fn((..._asked: unknown[]) => 0), stop: vi.fn(), close: vi.fn() };
  const navigation = { showMenu: vi.fn(() => Promise.resolve()) };
  const ison = { hold: vi.fn(), sounds: false };
  const mirror = {
    heard: signal<number | null>(null),
    denied: signal(false),
    start: vi.fn(() => Promise.resolve(true)),
    stop: vi.fn(),
  };
  const strings = greek as unknown as Record<string, string>;
  const transloco = {
    translate: (key: string, params?: { args?: readonly unknown[] }) =>
      params?.args ? formatAndroid(strings[key], params.args) : (strings[key] ?? key),
    getActiveLang: () => 'el',
    langChanges$: of('el'),
    load: () => of(strings),
  };
  /** «Συνέχισε στο παρασκήνιο»'s service, on a phone when [available]. */
  const background = {
    available: false,
    playing: signal<BackgroundIsonRequest | null>(null),
    refusals: new Subject<void>(),
    current: vi.fn((): Promise<BackgroundIsonRequest | null> => Promise.resolve(null)),
    play: vi.fn((_request: BackgroundIsonRequest) => Promise.resolve(true)),
    stop: vi.fn(),
    forget: vi.fn(),
    askNotificationsOnce: vi.fn(() => Promise.resolve()),
  };
  /** The flags of a page already past its first run, so the tour stays out of the way. */
  const seen = { [VOICE_RANGE_OFFERED_KEY]: 'true', [TOUR_SHOWN_KEY]: 'true' };

  /** The page the last test opened: destroyed before the next, so its document listeners answer nothing. */
  let opened: EightModesPage | undefined;

  async function open(
    initial: Record<string, string> = {},
    mode?: string,
    phone: { available?: boolean; current?: BackgroundIsonRequest | null; isonAt?: string; openedAt?: string } = {},
    /** Runs on the new page before its preferences are read. */
    beforeLoad?: (page: EightModesPage) => void,
  ): Promise<{
    page: EightModesPage;
    data: Record<string, string>;
    inputs: { ison: WritableSignal<string | undefined>; opened: WritableSignal<string | undefined> };
  }> {
    opened?.ngOnDestroy();
    vi.clearAllMocks();
    ison.sounds = false;
    TestBed.resetTestingModule();
    mirror.heard.set(null);
    mirror.denied.set(false);
    background.available = phone.available ?? false;
    background.playing.set(phone.current ?? null);
    background.current.mockResolvedValue(phone.current ?? null);
    background.refusals = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [
        { provide: TouchTones, useValue: tones },
        { provide: TheoryNavigation, useValue: navigation },
        { provide: PageIson, useValue: ison },
        { provide: PitchMirror, useValue: mirror },
        { provide: BackgroundIson, useValue: background },
        { provide: TranslocoService, useValue: transloco },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        { provide: ChangeDetectorRef, useValue: { detectChanges: () => undefined } },
      ],
    });
    const store = memoryStore({ ...seen, ...initial });
    TestBed.inject(EightModesPrefs).useStore(store);
    const page = TestBed.runInInjectionContext(() => new EightModesPage());
    opened = page;
    (page as unknown as { mode: () => string | undefined }).mode = signal(mode);
    const inputs = { ison: signal(phone.isonAt), opened: signal<string | undefined>(phone.openedAt) };
    Object.assign(page, inputs);
    beforeLoad?.(page);
    await vi.waitFor(() => expect(page.selected()).not.toBeNull());
    return { page, data: store.data, inputs };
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

  it('«Πληκτρολόγιο» plays the same ladder, and a change of view cuts a held tone (869f4tqcn)', async () => {
    const { page } = await open();
    expect(page.view()).toBe('ladder');
    page.touch(4);
    page.chooseView('keyboard');
    expect(page.view()).toBe('keyboard');
    expect(page.activeIndex()).toBe(-1);
    expect(tones.stop).toHaveBeenCalledTimes(1);

    page.touch(10);
    expect(tones.start).toHaveBeenLastCalledWith(page.ladder().frequencies[10], 'CLEAN');
    page.chooseView('keyboard');
    expect(tones.stop).toHaveBeenCalledTimes(1);

    // The octave chosen on the keyboard outlives a switch to the ladder and back.
    page.keyboardOctave.set(2);
    page.chooseView('ladder');
    page.chooseView('keyboard');
    expect(page.keyboardOctave()).toBe(2);
  });

  describe('«Φθορά» (1amndjnwyan)', () => {
    const labelled = (page: EightModesPage, label: string): number => page.ladder().labels.indexOf(label);

    it('Νη on Γα on Α΄ lowers Κε 2 and Ζω 4, names every rung by what it is taken as, and is kept', async () => {
      const { page, data } = await open({ [SELECTED_MODE_KEY]: 'first' });
      expect(page.phthora()).toBeNull();
      expect(page.phthoraSummary().key).toBe('phthora_summary_none');

      // On its own φθόγγος first: Νη is Νη already, so nothing moves and no rung has a second name.
      page.choosePhthora('DIATONIC_NI');
      expect(page.phthora()).toEqual({ phthora: 'DIATONIC_NI', on: 'NI' });
      expect(page.phthoraSummary()).toEqual({ key: 'phthora_summary_same', args: ['Διατονική φθορά (Νη)', 'Νη'] });
      expect(page.labels()).toEqual(page.ladder().labels);

      page.placePhthora('GA');
      await Promise.resolve();
      expect(data['eight_modes_phthora_first']).toBe('DIATONIC_NI:GA');
      expect(page.phthoraSummary()).toEqual({
        key: 'phthora_summary',
        args: ['Διατονική φθορά (Νη)', 'Γα', 'Κε −2, Ζω −4'],
      });
      expect(page.labels()[labelled(page, 'Γα')]).toBe('Γα ως Νη');
      expect(page.labels()[labelled(page, 'Πα΄')]).toBe('Πα΄ ως Κε');
      const marks = page.chroaMarks()!;
      expect([...marks.centres].map((i) => page.ladder().labels[i])).toEqual(['Γα΄', 'Γα', 'Γα,']);
      expect(marks.name).toBeNull();
      expect(marks.sign.codePointAt(0)).toBe(0x1d0c1);
      expect(marks.moved[labelled(page, 'Ζω')]).toBe(-4);
      expect(marks.moved[labelled(page, 'Γα')]).toBe(0);
      page.touch(labelled(page, 'Γα'));
      expect(page.nowPlaying()).toBe('Γα ως Νη');
    });

    it('a φθορά takes the χρόα off and a χρόα the φθορά, in what is kept too', async () => {
      const { page, data } = await open({ [SELECTED_MODE_KEY]: 'first', eight_modes_chroa_first: 'KLITON' });
      expect(page.chroa()?.name).toBe('KLITON');
      page.choosePhthora('ENHARMONIC');
      await Promise.resolve();
      expect([page.chroa(), page.phthora()?.phthora]).toEqual([null, 'ENHARMONIC']);
      expect(page.chroaSummary().key).toBe('chroa_summary_none_phthora');
      expect([data['eight_modes_chroa_first'], data['eight_modes_phthora_first']]).toEqual(['', 'ENHARMONIC:GA']);
      // «Καμία» of the other card is what it already shows: it takes nothing off.
      page.chooseChroa(null);
      expect(page.phthora()?.phthora).toBe('ENHARMONIC');

      page.chooseChroa('ZYGOS');
      await Promise.resolve();
      expect([page.chroa()?.name, page.phthora()]).toEqual(['ZYGOS', null]);
      expect(page.phthoraSummary().key).toBe('phthora_summary_none_chroa');
      expect([data['eight_modes_chroa_first'], data['eight_modes_phthora_first']]).toEqual(['ZYGOS', '']);
      page.choosePhthora(null);
      expect(page.chroa()?.name).toBe('ZYGOS');
    });

    it('is kept per mode, opens as it was left, and «Επαναφορά» clears it', async () => {
      const { page, data } = await open({
        [SELECTED_MODE_KEY]: 'first',
        eight_modes_phthora_fourth: 'PLAGAL_SECOND_PA:PA',
        // Both only by a file from elsewhere: the φθορά is the one shown.
        eight_modes_chroa_fourth: 'KLITON',
      });
      expect(page.phthora()).toBeNull();
      page.pick(EIGHT_MODES.findIndex((row) => row.mode.key === 'fourth'));
      expect(page.phthora()).toEqual({ phthora: 'PLAGAL_SECOND_PA', on: 'PA' });
      expect(page.chroa()).toBeNull();
      // The ladder is of the φθορά's γένος, the mode still of its own.
      expect(page.scale().genus).toBe('HARD_CHROMATIC');
      expect(page.accent().name).not.toBe(page.modeAccent().name);
      page.resetShift();
      await Promise.resolve();
      expect([page.phthora(), page.chroa()]).toEqual([null, null]);
      expect([data['eight_modes_phthora_fourth'], data['eight_modes_chroa_fourth']]).toEqual(['', '']);
      expect(page.accent()).toEqual(page.modeAccent());
    });

    it('cuts a held tone; the ison keeps its φθόγγος and follows its pitch, in the background too', async () => {
      const { page } = await open(
        { [SELECTED_MODE_KEY]: 'plagal_fourth', [ISON_IN_BACKGROUND_KEY]: 'true' },
        undefined,
        { available: true },
      );
      const offered = page.isonByPitch().map((step) => step.phthong.label);
      // The Ζω that «Ίσον σε…» offers: the one just under the base, Νη.
      page.chooseIson(new Phthong('ZO', -1));
      page.setDrone(true);
      const before = page.isonState()!.held.frequencyHz;
      page.touch(3);
      page.choosePhthora('DIATONIC_NI');
      expect(page.activeIndex()).toBe(-1);
      page.placePhthora('GA');
      expect(1200 * Math.log2(page.isonState()!.held.frequencyHz / before)).toBeCloseTo(-66.67, 1);
      expect(page.isonByPitch().map((step) => step.phthong.label)).toEqual(offered);
      const request = page.backgroundRequest()!;
      expect(request.choices[request.index].label).toBe('Ζω,');
      expect(request.choices[request.index].frequencyHz).toBe(page.isonState()!.held.frequencyHz);
    });

    it('«Πού είμαι» names the φθόγγος as the ladder does, and the απήχημα stays the mode’s own', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'first' });
      await vi.waitFor(() => expect(page.apichimaTones()).not.toBeNull());
      const plain = page.apichimaTones();
      page.choosePhthora('DIATONIC_NI');
      page.placePhthora('GA');
      expect(page.apichimaTones()).toEqual(plain);
      page.setListening(true);
      mirror.heard.set(page.ladder().frequencies[labelled(page, 'Γα')]);
      expect(page.mirrorMessage()).toEqual({ key: 'eight_modes_mirror_on_pitch', args: ['Γα ως Νη'], inTune: true });
      mirror.heard.set(null);
    });

    it('«Άκου τη διαφορά» goes an octave from its φθόγγος, up from a base and down from a top', async () => {
      vi.useFakeTimers();
      try {
        const { page } = await open({ [SELECTED_MODE_KEY]: 'first' });
        const plain = page.ladder().frequencies;
        const from = (label: string, way: 1 | -1): number[] =>
          Array.from({ length: 8 }, (_, i) => plain[page.ladder().labels.indexOf(label) - way * i]);
        for (const [name, on, expected] of [
          ['DIATONIC_NI', 'GA', from('Γα', 1)],
          ['PLAGAL_SECOND_DI', 'DI', from('Δι', -1)],
          // No octave under the middle Νη on this ladder: from the one above.
          ['SECOND_NI', 'NI', from('Νη΄', -1)],
        ] as const) {
          page.choosePhthora(name);
          page.placePhthora(on);
          tones.start.mockClear();
          page.playPhthoraDemo();
          await vi.runAllTimersAsync();
          const played = tones.start.mock.calls.map(([hz]) => hz as number);
          expect(played, name).toHaveLength(16);
          expected.forEach((hz, i) => expect(played[i], `${name} ${i}`).toBeCloseTo(hz, 9));
          expect(played[8], name).toBeCloseTo(played[0], 9);
          expect(played.slice(8), name).not.toEqual(played.slice(0, 8));
        }
        // Closing the sheet cuts it.
        tones.start.mockClear();
        page.phthoraSheetOpen.set(true);
        page.playPhthoraDemo();
        page.closePhthoraSheet();
        await vi.runAllTimersAsync();
        expect(page.phthoraSheetOpen()).toBe(false);
        expect(tones.start).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('«Χρόα» (1amndjnu38p)', () => {
    const hzOf = (page: EightModesPage, label: string): number =>
      page.ladder().steps.find((step) => step.phthong.label === label)!.frequencyHz;

    it('Κλιτόν on Α΄ raises Βου 4 and Γα 8, keeps Δι, says so and marks the ladder', async () => {
      const { page, data } = await open({ [SELECTED_MODE_KEY]: 'first' });
      expect(page.chroa()).toBeNull();
      expect(page.chroaMarks()).toBeNull();
      expect(page.chroaSummary().key).toBe('chroa_summary_none');
      const di = hzOf(page, 'Δι');
      const ga = hzOf(page, 'Γα');

      page.chooseChroa('KLITON');
      await Promise.resolve();
      expect(data['eight_modes_chroa_first']).toBe('KLITON');
      expect(page.scale().intervals).toEqual([14, 12, 4, 12, 10, 8, 12]);
      expect(hzOf(page, 'Δι')).toBeCloseTo(di, 9);
      expect(1200 * Math.log2(hzOf(page, 'Γα') / ga)).toBeCloseTo(133.33, 1);
      expect(page.chroaSummary()).toEqual({ key: 'chroa_summary', args: ['Κλιτόν', 'Δι', 'Βου +4, Γα +8'] });
      const marks = page.chroaMarks()!;
      const labels = page.ladder().labels;
      expect([...marks.centres].map((i) => labels[i])).toEqual(['Δι΄', 'Δι', 'Δι,']);
      expect(marks.moved[labels.indexOf('Γα')]).toBe(8);
      expect(marks.moved[labels.indexOf('Κε')]).toBe(0);
      expect(marks.changed.size).toBe(9);
    });

    it('keeps a χρόα per mode, and «Επαναφορά» clears it with the shift', async () => {
      const { page, data } = await open({ [SELECTED_MODE_KEY]: 'first', eight_modes_chroa_fourth: 'ZYGOS' });
      expect(page.chroa()).toBeNull();
      page.pick(EIGHT_MODES.findIndex((row) => row.mode.key === 'fourth'));
      expect(page.chroa()?.name).toBe('ZYGOS');
      page.moveShift(6);
      page.resetShift();
      await Promise.resolve();
      expect(page.chroa()).toBeNull();
      expect(page.ownShift()).toBe(0);
      expect(data['eight_modes_chroa_fourth']).toBe('');
    });

    it('offers all three on Πλ. Β΄, and opens with a stored Σπάθη there', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'plagal_second', eight_modes_chroa_plagal_second: 'SPATHI' });
      expect(page.chroa()?.name).toBe('SPATHI');
      expect(page.chroaOptions().map((option) => option.fits)).toEqual([true, true, true]);
    });

    it('offers a χρόα that does not fit the ήχος disabled, and reads a stored one there as none', async () => {
      onTestFinished(misfitOnPlagalSecond());
      const { page } = await open({ [SELECTED_MODE_KEY]: 'plagal_second', eight_modes_chroa_plagal_second: 'SPATHI' });
      expect(page.chroa()).toBeNull();
      expect(page.chroaOptions().map((option) => option.fits)).toEqual([true, true, false]);
      expect(page.chroaSummary().key).toBe('chroa_summary_none');
    });

    it('a χρόα cuts a held tone, and the ison on a moved φθόγγος sounds its new pitch', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'first' });
      page.touch(3);
      const ga = page.ladder().stepFor(page.ladder().steps.find((step) => step.phthong.label === 'Γα')!.phthong)!;
      page.chooseIson(ga.phthong);
      page.setDrone(true);
      page.chooseChroa('KLITON');
      expect(page.activeIndex()).toBe(-1);
      expect(tones.stop).toHaveBeenCalled();
      expect(page.isonState()!.held.frequencyHz).toBeCloseTo(hzOf(page, 'Γα'), 9);
      expect(page.isonState()!.held.frequencyHz).toBeGreaterThan(ga.frequencyHz);
    });

    it('no χρόα takes the φθόγγος held off «Ίσον σε…», so the background ison never stops', async () => {
      const { page } = await open({ [ISON_IN_BACKGROUND_KEY]: 'true' }, undefined, { available: true });
      page.setDrone(true);
      for (const [index, row] of EIGHT_MODES.entries()) {
        page.pick(index);
        page.chooseChroa(null);
        const offered = page.isonByPitch().map((step) => step.phthong.label);
        for (const step of page.isonByPitch()) {
          page.chooseIson(step.phthong);
          for (const { chroa, fits } of page.chroaOptions()) {
            if (!fits) continue;
            page.chooseChroa(chroa.name);
            const request = page.backgroundRequest();
            const at = `${row.mode.key} ${chroa.name} ${step.phthong.label}`;
            expect(request?.choices[request.index].label, at).toBe(step.phthong.label);
            expect(request?.choices[request.index].frequencyHz, at).toBe(page.isonState()!.held.frequencyHz);
            expect(page.isonByPitch().map((s) => s.phthong.label)).toEqual(offered);
          }
          page.chooseChroa(null);
        }
      }
    });

    it('the απήχημα stays the mode’s own', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'first' });
      await vi.waitFor(() => expect(page.apichimaTones()).not.toBeNull());
      const plain = page.apichimaTones();
      page.chooseChroa('ZYGOS');
      expect(page.apichimaTones()).toEqual(plain);
    });

    it('«Άκου τη διαφορά» plays Δι Γα Βου Πα Νη without the χρόα, then with it', async () => {
      vi.useFakeTimers();
      try {
        const { page } = await open({ [SELECTED_MODE_KEY]: 'first' });
        page.playChroaDemo('KLITON');
        await vi.runAllTimersAsync();
        const played = tones.start.mock.calls.map(([hz]) => hz as number);
        expect(played.length).toBe(10);
        expect(played[0]).toBeCloseTo(played[5], 9);
        expect(played[1]).toBeLessThan(played[6]);
        expect(tones.stop).toHaveBeenCalled();

        // Closing the sheet cuts it.
        tones.start.mockClear();
        page.chroaSheetOpen.set(true);
        page.playChroaDemo('KLITON');
        page.closeChroaSheet();
        await vi.runAllTimersAsync();
        expect(page.chroaSheetOpen()).toBe(false);
        expect(tones.start).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('«Κλίμακα» (1amndjnwyb3, 8, 55, 56)', () => {
    const hzOf = (page: EightModesPage, label: string): number =>
      page.ladder().steps.find((step) => step.phthong.label === label)!.frequencyHz;
    const base = (page: EightModesPage): string[] => [...page.tonics()].map((i) => page.ladder().labels[i]);

    it('is offered in Πλ. Α΄, Πλ. Β΄ and Βαρύς alone, and opens on the mode’s own', async () => {
      const { page } = await open();
      const offered = EIGHT_MODES.filter((_, i) => {
        page.pick(i);
        expect(page.onSecondScale()).toBe(false);
        expect(page.scale()).toBe(scaleOf(page.row().mode));
        return page.secondScale() !== null;
      }).map((row) => row.mode.key);
      expect(offered).toEqual(['plagal_first', 'varys', 'plagal_second']);
      // On a mode of one scale there is nothing to choose.
      page.pick(EIGHT_MODES.findIndex((row) => row.mode.key === 'first'));
      page.chooseScale(true);
      expect(page.onSecondScale()).toBe(false);
    });

    it('the mixed scale of Πλ. Β΄ moves only what is over Κε, and is kept for the mode', async () => {
      const { page, data } = await open({ [SELECTED_MODE_KEY]: 'plagal_second' });
      const own = Object.fromEntries(['Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω'].map((label) => [label, hzOf(page, label)]));
      page.touch(3);
      page.chooseScale(true);
      await Promise.resolve();
      expect(page.activeIndex()).toBe(-1);
      expect(page.scale().intervals).toEqual([6, 20, 4, 12, 10, 8, 12]);
      for (const label of ['Πα', 'Βου', 'Γα', 'Δι', 'Κε']) expect(hzOf(page, label), label).toBeCloseTo(own[label], 9);
      expect(72 * Math.log2(hzOf(page, 'Ζω') / own['Ζω'])).toBeCloseTo(4, 9);
      expect(base(page)).toEqual(['Πα΄΄', 'Πα΄', 'Πα', 'Πα,'].filter((label) => page.ladder().labels.includes(label)));
      expect(data['eight_modes_second_scale_plagal_second']).toBe('true');

      // «Επαναφορά» is back to the mode as it was.
      page.resetShift();
      await Promise.resolve();
      expect(page.scale()).toBe(scaleOf(modeOf('plagal_second')));
      expect(data['eight_modes_second_scale_plagal_second']).toBe('false');
    });

    it('the diatonic Βαρύς takes its base, its ison and its colour to the diatonic Ζω', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'varys' });
      page.setDrone(true);
      page.chooseIson(page.isonState()!.choices.dominants[0]);
      page.chooseScale(true);
      // The φθόγγος chosen on the other scale is not carried over: the ison is on the new base.
      expect(page.isonState()!.held.phthong.label).toBe('Ζω,');
      expect(page.isonState()!.held.moriaFromNi).toBe(-8);
      expect(page.isonState()!.choices.dominants.map((phthong) => phthong.label)).toEqual(['Πα', 'Γα', 'Δι']);
      expect(new Set(base(page).map((label) => label.slice(0, 2)))).toEqual(new Set(['Ζω']));
      expect(page.accent().accent).toBe('gold');
      expect(page.pickerGenus()).toBe('mode_genus_diatonic');
      page.chooseScale(false);
      expect(page.pickerGenus()).toBe('mode_genus_enharmonic');
      expect(page.isonState()!.held.phthong.label).toBe('Γα');
      expect(page.accent().accent).toBe('orange');
    });

    it('opens on the stored scale, with its χρόα, and the background ison sounds it', async () => {
      const { page } = await open(
        {
          [SELECTED_MODE_KEY]: 'plagal_first',
          eight_modes_second_scale_plagal_first: 'true',
          eight_modes_chroa_plagal_first: 'KLITON',
          [ISON_IN_BACKGROUND_KEY]: 'true',
        },
        undefined,
        { available: true },
      );
      expect(page.onSecondScale()).toBe(true);
      expect(page.scale().intervals).toEqual([14, 12, 4, 12, 6, 12, 12]);
      page.setDrone(true);
      for (const step of page.isonByPitch()) {
        page.chooseIson(step.phthong);
        const request = page.backgroundRequest()!;
        expect(request.choices[request.index].frequencyHz, step.phthong.label).toBe(step.frequencyHz);
      }
    });

    /** Βαρύς on its own scale with the ison on Γα, as the lectern sends it to the service. */
    const varysOnGa = (): BackgroundIsonRequest =>
      backgroundIsonCall({ mode: modeOf('varys'), baseShiftMoria: 0 }, 'CLEAN', (key) => strings[key])!;
    const onSecond = {
      [SELECTED_MODE_KEY]: 'varys',
      eight_modes_second_scale_varys: 'true',
      [ISON_IN_BACKGROUND_KEY]: 'true',
    };

    it('opens over a background ison on the scale that sounds, and never moves it (review of #349)', async () => {
      const call = varysOnGa();
      const { page, data } = await open(onSecond, 'varys:own', { available: true, current: call });
      TestBed.tick();
      expect(page.onSecondScale()).toBe(false);
      expect(page.isonState()!.held.phthong.label).toBe('Γα');
      expect(page.backgroundRequest()!.choices[page.backgroundRequest()!.index].frequencyHz).toBe(
        call.choices[call.index].frequencyHz,
      );
      expect(background.play).not.toHaveBeenCalled();
      // For this opening only: the scale chosen here before is still the one kept.
      expect(data['eight_modes_second_scale_varys']).toBe('true');
      // A tap on the chip that is already on keeps it.
      page.chooseScale(false);
      await Promise.resolve();
      expect(data['eight_modes_second_scale_varys']).toBe('false');
    });

    it('«Αναπαραγωγή» sounds the φθόγγος the notification named, whatever scale was chosen meanwhile', async () => {
      const call = varysOnGa();
      const { page } = await open(onSecond, call.modeKey, { available: true, isonAt: String(call.index) });
      TestBed.tick();
      expect(page.isonState()!.held.phthong.label).toBe('Γα');
      expect(background.play.mock.lastCall![0].modeKey).toBe('varys:own');
    });

    it('follows the service to the other scale, and a plain opening keeps the scale chosen', async () => {
      const { page } = await open(onSecond, 'varys', { available: true });
      expect(page.onSecondScale()).toBe(true);
      page.setDrone(true);
      TestBed.tick();
      expect(background.play.mock.lastCall![0].modeKey).toBe('varys:second');
      background.play.mockClear();
      background.playing.set(varysOnGa());
      TestBed.tick();
      expect(page.onSecondScale()).toBe(false);
      expect(page.isonState()!.held.phthong.label).toBe('Γα');
      expect(background.play).not.toHaveBeenCalled();
    });

    it('a tap on a stopped notification that changes the scale or the ήχος starts the ison on its base', async () => {
      const { page, inputs } = await open(onSecond, 'varys', { available: true });
      const asked = page as unknown as { mode: () => string | undefined };
      const low = page.isonByPitch()[0];
      expect(low.phthong.label).toBe('Κε,');
      page.chooseIson(low.phthong);
      asked.mode = signal('varys:own');
      inputs.opened.set('1');
      TestBed.tick();
      expect(page.onSecondScale()).toBe(false);
      page.setDrone(true);
      TestBed.tick();
      expect(page.isonState()!.onBase).toBe(true);
      expect(background.play.mock.lastCall![0]).toMatchObject({ modeKey: 'varys:own', index: 3 });

      page.setDrone(false);
      page.chooseIson(page.isonByPitch()[0].phthong);
      asked.mode = signal('first');
      inputs.opened.set('2');
      TestBed.tick();
      expect(page.row().mode.key).toBe('first');
      expect(page.isonState()!.onBase).toBe(true);
    });

    it('the απήχημα stays on the mode’s own scale', async () => {
      const { page } = await open({ [SELECTED_MODE_KEY]: 'varys' });
      await vi.waitFor(() => expect(page.apichimaTones()).not.toBeNull());
      const own = page.apichimaTones();
      page.chooseScale(true);
      expect(page.apichimaTones()).toEqual(own);
    });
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

  it('holds the ison on the mode’s base, moves it with «Ίσον σε…», and a new ήχος starts on its own base', async () => {
    const { page } = await open();
    TestBed.tick();
    expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');

    page.setDrone(true);
    TestBed.tick();
    const base = page.ladder().stepFor(isonBase(modeOf('first')));
    expect(ison.hold).toHaveBeenLastCalledWith(base?.frequencyHz, 'CLEAN');
    expect(page.isonState()?.onBase).toBe(true);

    const dominant = page.isonState()!.choices.dominants[0];
    page.chooseIson(dominant);
    TestBed.tick();
    expect(ison.hold).toHaveBeenLastCalledWith(page.ladder().stepFor(dominant)?.frequencyHz, 'CLEAN');
    expect(page.isonState()?.onBase).toBe(false);

    page.pick(6);
    TestBed.tick();
    expect(page.isonChoice()).toBeNull();
    expect(ison.hold).toHaveBeenLastCalledWith(page.ladder().stepFor(isonBase(modeOf('second')))?.frequencyHz, 'CLEAN');
  });

  it('silences the ison and releases the microphone off screen, and brings both back', async () => {
    const { page } = await open();
    page.setDrone(true);
    page.setListening(true);
    TestBed.tick();
    expect(mirror.start).toHaveBeenCalledTimes(1);

    page.ionViewWillLeave();
    TestBed.tick();
    expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');
    expect(mirror.stop).toHaveBeenCalled();
    expect(page.droneOn()).toBe(true);

    page.ionViewWillEnter();
    TestBed.tick();
    expect(ison.hold).toHaveBeenLastCalledWith(page.isonState()?.held.frequencyHz, 'CLEAN');
    expect(mirror.start).toHaveBeenCalledTimes(2);
  });

  it('keeps the ison and the microphone off when the app returns while another page is in front', async () => {
    const { page } = await open();
    page.setDrone(true);
    page.setListening(true);
    TestBed.tick();
    page.ionViewWillLeave();
    TestBed.tick();
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    try {
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');
      expect(mirror.start).toHaveBeenCalledTimes(1);
    } finally {
      visibility.mockRestore();
    }
  });

  it('«Πού είμαι» reads the voice in μόρια against the mode’s own ladder', async () => {
    const { page } = await open();
    expect(page.mirrorMessage().key).toBe('eight_modes_mirror_hint');
    page.setListening(true);
    expect(page.mirrorMessage().key).toBe('eight_modes_mirror_listening');

    const pa = page.ladder().stepFor(isonBase(modeOf('first')))!;
    mirror.heard.set(pa.frequencyHz);
    expect(page.mirrorMessage()).toEqual({
      key: 'eight_modes_mirror_on_pitch',
      args: [pa.phthong.label],
      inTune: true,
    });

    // Four μόρια above Πα (72 to the octave), and four below.
    mirror.heard.set(pa.frequencyHz * 2 ** (4 / 72));
    expect(page.mirrorMessage()).toEqual({ key: 'eight_modes_mirror_sharp', args: [pa.phthong.label, 4] });
    mirror.heard.set(pa.frequencyHz * 2 ** (-4 / 72));
    expect(page.mirrorMessage()).toEqual({ key: 'eight_modes_mirror_flat', args: [pa.phthong.label, 4] });

    mirror.denied.set(true);
    TestBed.tick();
    expect(page.listening()).toBe(false);
    expect(page.mirrorMessage().key).toBe('eight_modes_mirror_denied');
  });

  it('warns of the speaker’s ison only while it listens, the ison sounds, and both use the speaker', async () => {
    const { page } = await open();
    page.onPhoneSpeaker.set(true);
    page.setListening(true);
    expect(page.speakerIsonHint()).toBe(false);
    page.setDrone(true);
    expect(page.speakerIsonHint()).toBe(true);
    page.onPhoneSpeaker.set(false);
    expect(page.speakerIsonHint()).toBe(false);
  });

  it('plays the απήχημα step by step, lighting each syllable, and stops on a new mode', async () => {
    const { page } = await open();
    await vi.waitFor(() => expect(page.apichimaSteps().length).toBeGreaterThan(0));
    const tonesOf = page.apichimaTones()!;
    vi.useFakeTimers();
    try {
      page.toggleApichima();
      expect(page.apichima.index()).toBe(0);
      expect(tones.start).toHaveBeenLastCalledWith(tonesOf[0], 'CLEAN', null);
      // The page's own ison comes on: the next syllable sounds with it.
      ison.sounds = true;
      vi.advanceTimersByTime(520);
      expect(page.apichima.index()).toBe(1);
      expect(tones.start).toHaveBeenLastCalledWith(tonesOf[1], 'CLEAN', 'page');
      vi.advanceTimersByTime(520 * tonesOf.length);
      expect(page.apichima.index()).toBe(-1);
      expect(tones.stop).toHaveBeenCalled();

      page.playApichima('SLOW');
      vi.advanceTimersByTime(1_099);
      expect(page.apichima.index()).toBe(0);
      page.pick(4);
      expect(page.apichima.index()).toBe(-1);

      // A new «Μεταφορά βάσης» stops it rather than sound the old base's pitches.
      page.toggleApichima();
      expect(page.apichima.index()).toBe(0);
      page.moveShift(page.ownShift() + 4);
      expect(page.apichima.index()).toBe(-1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('gives the απήχημα exactly the pitch of the ison where they meet, so that the two sound in step', async () => {
    const { page } = await open();
    await vi.waitFor(() => expect(page.apichimaSteps().length).toBeGreaterThan(0));
    for (const shift of [0, 7]) {
      const together = EIGHT_MODES.map((_, index) => {
        page.pick(index);
        page.moveShift(shift);
        return page.apichimaTones()!.filter((hz) => hz === page.isonState()!.held.frequencyHz).length;
      });
      // Βαρύς alone holds a φθόγγος that is not in its απήχημα.
      expect(together, `shift ${shift}`).toEqual([2, 2, 3, 3, 2, 0, 2, 3]);
    }
  });

  it('offers «Βρες τη φωνή σου» first, then the five-stop tour, each once and marked however it ends', async () => {
    const { page, data } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' });
    expect(page.voiceOffer()).toBe(true);
    expect(page.touring()).toBe(false);

    page.endVoiceOffer();
    expect(page.voiceOffer()).toBe(false);
    await Promise.resolve();
    expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('true');
    expect(page.touring()).toBe(true);
    expect(page.isTourStop('mode')).toBe(true);
    // The modal's own dismissal after a button closed it changes nothing.
    page.tourNext();
    page.endVoiceOffer();
    expect(page.isTourStop('diagram')).toBe(true);
    page.tourNext();
    expect(page.isTourStop('chroa')).toBe(true);
    page.tourNext();
    page.tourNext();
    expect(page.isTourStop('mirror')).toBe(true);
    page.tourNext();
    expect(page.touring()).toBe(false);
    await Promise.resolve();
    expect(data[TOUR_SHOWN_KEY]).toBe('true');

    const again = await open({ [TOUR_SHOWN_KEY]: 'true' });
    expect(again.page.voiceOffer()).toBe(false);
    expect(again.page.touring()).toBe(false);
  });

  it('offers the voice test alone once the tour has been shown', async () => {
    const { page, data } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'true' });
    expect(page.voiceOffer()).toBe(true);
    page.endVoiceOffer();
    await Promise.resolve();
    expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('true');
    expect(page.touring()).toBe(false);
  });

  it('shares the microphone between the voice test and «Πού είμαι», and releases it when the offer ends', async () => {
    const { page } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false' });
    // The dialog says at once that it does not listen yet: nothing to do.
    page.setVoiceListening(false);
    expect(mirror.start).not.toHaveBeenCalled();
    expect(mirror.stop).not.toHaveBeenCalled();

    page.setVoiceListening(true);
    expect(mirror.start).toHaveBeenCalledTimes(1);
    // «Πού είμαι» turned off does not close it under the test.
    page.setListening(false);
    expect(mirror.stop).not.toHaveBeenCalled();

    // A refusal turns «Πού είμαι» off; the test keeps listening, and says so.
    mirror.denied.set(true);
    TestBed.tick();
    expect(page.listening()).toBe(false);
    expect(page.micDenied()).toBe(true);

    // The offer ends: the microphone goes with it, «Πού είμαι» being off.
    page.endVoiceOffer();
    expect(mirror.stop).toHaveBeenCalledTimes(1);
  });

  it('sets the offer aside, unanswered, while another page is over this one, and shows it again on return', async () => {
    const { page, data } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' });
    page.setVoiceListening(true);
    page.ionViewWillLeave();
    expect(page.voiceOffer()).toBe(false);
    expect(mirror.stop).toHaveBeenCalled();
    // The modal's own dismissal that follows answers nothing.
    page.endVoiceOffer();
    await Promise.resolve();
    expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
    expect(page.touring()).toBe(false);

    mirror.start.mockClear();
    page.ionViewWillEnter();
    expect(page.voiceOffer()).toBe(true);
    // It starts over: the microphone waits for «Ξεκίνα».
    expect(mirror.start).not.toHaveBeenCalled();
    page.endVoiceOffer();
    await Promise.resolve();
    expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('true');
    expect(page.touring()).toBe(true);
  });

  it('keeps the offer for the return when another page opened before the preferences were read', async () => {
    const { page } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false' }, undefined, {}, (fresh) =>
      fresh.ionViewWillLeave(),
    );
    expect(page.voiceOffer()).toBe(false);
    page.ionViewWillEnter();
    expect(page.voiceOffer()).toBe(true);
  });

  it('«Εφαρμογή» sets the global shift for every ladder, saved and clamped', async () => {
    const { page, data } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [baseShiftKey('first')]: '4' });
    page.applyGlobalShift(-7);
    expect(page.globalShift()).toBe(-7);
    expect(page.ladder()).toEqual(modeLadder(scaleOf(modeOf('first')), -3));
    await Promise.resolve();
    expect(data[GLOBAL_BASE_SHIFT_KEY]).toBe('-7');

    page.applyGlobalShift(40);
    expect(page.globalShift()).toBe(36);
    await Promise.resolve();
    expect(data[GLOBAL_BASE_SHIFT_KEY]).toBe('36');
  });

  describe('«Συνέχισε στο παρασκήνιο» (native IsonPlaybackService)', () => {
    const onPhone = { available: true };

    it('is offered on a phone only', async () => {
      expect((await open()).page.backgroundAvailable).toBe(false);
      expect((await open({}, undefined, onPhone)).page.backgroundAvailable).toBe(true);
    });

    it('hands every change to the service from the first moment, and leaving the page hands nothing over', async () => {
      const { page, data } = await open({}, undefined, onPhone);
      page.setInBackground(true);
      expect(data['ison_in_background']).toBe('true');
      expect(background.askNotificationsOnce).toHaveBeenCalled();
      page.setDrone(true);
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');
      const sent = background.play.mock.lastCall![0];
      expect(sent.modeKey).toBe('first');
      expect(sent.choices[sent.index].label).toBe(page.isonState()!.held.phthong.label);
      expect(sent.choices[sent.baseIndex].label).toBe(page.isonState()!.choices.base.label);
      expect(sent.modeName).toBe(greek.mode_first);
      expect(sent.texts.title).toBe(greek.eight_modes_ison_notification_title);
      // Ordered by pitch, for the notification's −/+.
      const pitches = sent.choices.map((choice) => choice.frequencyHz);
      expect(pitches).toEqual([...pitches].sort((a, b) => a - b));

      page.ionViewWillLeave();
      TestBed.tick();
      expect(background.stop).not.toHaveBeenCalled();

      page.setDrone(false);
      TestBed.tick();
      expect(background.stop).toHaveBeenCalled();
    });

    it('follows −/+ and «Στάση» from the notification without sending them back', async () => {
      const { page } = await open({ ison_in_background: 'true' }, undefined, onPhone);
      page.setDrone(true);
      TestBed.tick();
      const sent = background.play.mock.lastCall![0];
      background.play.mockClear();

      const higher = sent.index + 1;
      background.playing.set({ ...sent, index: higher });
      TestBed.tick();
      expect(page.isonState()!.held.phthong.label).toBe(sent.choices[higher].label);
      expect(background.play).not.toHaveBeenCalled();

      background.playing.set(null);
      TestBed.tick();
      expect(page.droneOn()).toBe(false);
      expect(background.stop).not.toHaveBeenCalled();
    });

    it('gives the service the new pitches when only the φθόγγος held keeps its own (review of #392)', async () => {
      const { page } = await open({ ison_in_background: 'true' }, 'plagal_fourth', onPhone);
      page.setDrone(true);
      TestBed.tick();
      const plain = background.play.mock.lastCall![0];
      const pitchOf = (request: BackgroundIsonRequest, label: string): number =>
        request.choices.find((choice) => choice.label.startsWith(label))!.frequencyHz;

      // Νη on Γα moves Κε and Ζω, not Νη, the base; Κλιτόν moves Βου and Γα.
      page.choosePhthora('DIATONIC_NI');
      page.placePhthora('GA');
      TestBed.tick();
      const changed = background.play.mock.lastCall![0];
      expect(changed.choices[changed.index].frequencyHz).toBeCloseTo(plain.choices[plain.index].frequencyHz, 6);
      expect(72 * Math.log2(pitchOf(changed, 'Κε') / pitchOf(plain, 'Κε'))).toBeCloseTo(-2, 6);

      page.chooseChroa('KLITON');
      TestBed.tick();
      const kliton = background.play.mock.lastCall![0];
      expect(72 * Math.log2(pitchOf(kliton, 'Γα') / pitchOf(plain, 'Γα'))).toBeCloseTo(8, 6);
    });

    it('plays the ison itself when the platform refuses the service', async () => {
      const { page } = await open({ ison_in_background: 'true' }, undefined, onPhone);
      page.setDrone(true);
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');
      // The service sounds it, then fails (a new timbre it cannot start).
      background.playing.set(background.play.mock.lastCall![0]);
      TestBed.tick();
      background.refusals.next();
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN');
      // The refused service then reports silence as it goes: the ison stays on, here.
      background.playing.set(null);
      TestBed.tick();
      expect(page.droneOn()).toBe(true);
      expect(ison.hold).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN');
    });

    it('falls silent again when the service sounds a later request after a refusal', async () => {
      const { page } = await open({ ison_in_background: 'true' }, undefined, onPhone);
      page.setDrone(true);
      TestBed.tick();
      const sent = background.play.mock.lastCall![0];
      background.refusals.next();
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN');
      // A newer request the page had sent meanwhile starts after all.
      background.playing.set({ ...sent });
      TestBed.tick();
      expect(ison.hold).toHaveBeenLastCalledWith(null, 'CLEAN');
      expect(page.droneOn()).toBe(true);
    });

    it('opened over the ison in another language, sends it the words of the language shown', async () => {
      const first = await open({ ison_in_background: 'true' }, 'second', onPhone);
      first.page.setDrone(true);
      TestBed.tick();
      const shown = background.play.mock.lastCall![0];
      const sounding = {
        ...shown,
        modeName: 'Second mode',
        texts: { ...shown.texts, playing: 'Holds %1$s' },
      };

      const { page } = await open({ ison_in_background: 'true' }, undefined, { available: true, current: sounding });
      TestBed.tick();
      expect(page.droneOn()).toBe(true);
      const sent = background.play.mock.lastCall![0];
      expect(sent.index).toBe(sounding.index);
      expect(sent.modeName).toBe(shown.modeName);
      expect(sent.texts.playing).toBe(shown.texts.playing);
    });

    it('sounds the απήχημα where the ison sounds: in the service, or here once it is turned off (1amndjnxxwj)', async () => {
      const { page } = await open({ ison_in_background: 'true' }, undefined, onPhone);
      await vi.waitFor(() => expect(page.apichimaTones()).not.toBeNull());
      page.setDrone(true);
      TestBed.tick();
      background.playing.set(background.play.mock.lastCall![0]);
      TestBed.tick();
      page.playApichima('SHORT');
      expect(tones.start).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN', 'background');
      page.stopApichima();
      page.setInBackground(false);
      background.playing.set(null);
      ison.sounds = true;
      TestBed.tick();
      page.playApichima('SHORT');
      expect(tones.start).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN', 'page');
      page.stopApichima();
    });

    it('turned off, forgets the service and plays the ison here', async () => {
      const { page, data } = await open({ ison_in_background: 'true' }, undefined, onPhone);
      page.setDrone(true);
      TestBed.tick();
      page.setInBackground(false);
      TestBed.tick();
      expect(data['ison_in_background']).toBe('false');
      expect(background.forget).toHaveBeenCalled();
      expect(ison.hold).toHaveBeenLastCalledWith(page.isonState()!.held.frequencyHz, 'CLEAN');
    });

    it('opens over a sounding background ison on its mode and φθόγγος, with no tour and no echo', async () => {
      const first = await open({ ison_in_background: 'true' }, 'second', onPhone);
      first.page.setDrone(true);
      TestBed.tick();
      const sounding = { ...background.play.mock.lastCall![0], index: 0 };

      const { page } = await open(
        { ison_in_background: 'true', [VOICE_RANGE_OFFERED_KEY]: 'true', [TOUR_SHOWN_KEY]: 'false' },
        undefined,
        { available: true, current: sounding },
      );
      TestBed.tick();
      expect(page.row().mode.key).toBe('second');
      expect(page.droneOn()).toBe(true);
      expect(page.isonState()!.held.phthong.label).toBe(sounding.choices[0].label);
      expect(page.touring()).toBe(false);
      expect(background.play).not.toHaveBeenCalled();
    });

    it('the shortcut «Ίσο» opens the last mode with the ison on its base, and no tour', async () => {
      const { page } = await open(
        { [SELECTED_MODE_KEY]: 'varys', [VOICE_RANGE_OFFERED_KEY]: 'true', [TOUR_SHOWN_KEY]: 'false' },
        undefined,
        { isonAt: ISON_AT_BASE },
      );
      TestBed.tick();
      expect(page.row().mode.key).toBe('varys');
      expect(page.droneOn()).toBe(true);
      expect(page.isonChoice()).toBeNull();
      expect(page.isonState()!.held.phthong.label).toBe(page.isonState()!.choices.base.label);
      expect(page.touring()).toBe(false);
      expect(page.listening()).toBe(false);
    });

    it('the daily session’s voice step opens on its mode, the ison on its base and «Πού είμαι» listening', async () => {
      const { page, data } = await open(
        { [SELECTED_MODE_KEY]: 'first', [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' },
        'varys',
        { isonAt: ISON_AT_BASE },
        (opening) => Object.assign(opening, { listen: signal('1') }),
      );
      TestBed.tick();
      expect(page.row().mode.key).toBe('varys');
      expect(page.droneOn()).toBe(true);
      expect(page.isonState()!.held.phthong.label).toBe(page.isonState()!.choices.base.label);
      // Asked for and opened as a tap on «Πού είμαι» does; nothing offered over it, nothing marked, no mode saved.
      expect(page.listening()).toBe(true);
      expect(mirror.start).toHaveBeenCalledTimes(1);
      expect(page.voiceOffer()).toBe(false);
      expect(page.touring()).toBe(false);
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
      expect(data[SELECTED_MODE_KEY]).toBe('first');
    });

    it('an opening only to listen is busy too: nothing offered over it, nothing marked, the ison silent', async () => {
      const { page, data } = await open(
        { [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' },
        undefined,
        {},
        (opening) => Object.assign(opening, { listen: signal('1') }),
      );
      TestBed.tick();
      expect(page.listening()).toBe(true);
      expect(page.droneOn()).toBe(false);
      expect(page.voiceOffer()).toBe(false);
      expect(page.touring()).toBe(false);
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
      expect(data[TOUR_SHOWN_KEY]).toBe('false');
    });

    it('offers nothing over an opening to sound the ison, and marks nothing', async () => {
      const { page, data } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' }, undefined, {
        isonAt: ISON_AT_BASE,
      });
      TestBed.tick();
      expect(page.voiceOffer()).toBe(false);
      expect(page.touring()).toBe(false);
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
    });

    it('the shortcut «Ίσο» during a recording opens the page silent, and no tour', async () => {
      const { page } = await open(
        { [SELECTED_MODE_KEY]: 'varys', [VOICE_RANGE_OFFERED_KEY]: 'true', [TOUR_SHOWN_KEY]: 'false' },
        undefined,
        { openedAt: '1' },
      );
      TestBed.tick();
      expect(page.row().mode.key).toBe('varys');
      expect(page.droneOn()).toBe(false);
      expect(page.touring()).toBe(false);
    });

    it('the shortcut «Ίσο» on a page already open moves the ison back to the base and sounds it', async () => {
      const { page, inputs } = await open({ [SELECTED_MODE_KEY]: 'varys', [TOUR_SHOWN_KEY]: 'true' });
      TestBed.tick();
      const base = page.isonState()!.choices.base;
      page.isonChoice.set(choiceAt(page.isonByPitch(), base, 1) ?? null);
      expect(page.isonChoice()).not.toBeNull();
      expect(page.droneOn()).toBe(false);
      inputs.ison.set(ISON_AT_BASE);
      inputs.opened.set('1');
      TestBed.tick();
      expect(page.row().mode.key).toBe('varys');
      expect(page.droneOn()).toBe(true);
      expect(page.isonChoice()).toBeNull();
      expect(page.isonState()!.held.phthong.label).toBe(base.label);
    });

    it('the shortcut «Ίσο» over the voice test’s offer closes it unanswered, and its microphone', async () => {
      const { page, data, inputs } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false', [TOUR_SHOWN_KEY]: 'false' });
      page.setVoiceListening(true);
      inputs.ison.set(ISON_AT_BASE);
      inputs.opened.set('1');
      TestBed.tick();
      expect(page.voiceOffer()).toBe(false);
      expect(page.droneOn()).toBe(true);
      expect(mirror.stop).toHaveBeenCalled();
      // The modal's own dismissal that follows answers nothing.
      page.endVoiceOffer();
      await Promise.resolve();
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
      expect(page.touring()).toBe(false);
    });

    it('the shortcut «Ίσο» over a page that set the offer aside does not bring it back over the ison', async () => {
      const { page, data, inputs } = await open({ [VOICE_RANGE_OFFERED_KEY]: 'false' });
      page.ionViewWillLeave();
      inputs.ison.set(ISON_AT_BASE);
      inputs.opened.set('1');
      TestBed.tick();
      page.ionViewWillEnter();
      expect(page.voiceOffer()).toBe(false);
      expect(page.droneOn()).toBe(true);
      await Promise.resolve();
      expect(data[VOICE_RANGE_OFFERED_KEY]).toBe('false');
    });

    it('«Αναπαραγωγή» opens the page sounding the same φθόγγος again', async () => {
      const { page } = await open({ ison_in_background: 'true' }, 'first', { available: true, isonAt: '0' });
      TestBed.tick();
      expect(page.droneOn()).toBe(true);
      expect(page.isonState()!.held.phthong.label).toBe(page.isonByPitch()[0].phthong.label);
      expect(background.play.mock.lastCall![0].index).toBe(0);
    });
  });
});
