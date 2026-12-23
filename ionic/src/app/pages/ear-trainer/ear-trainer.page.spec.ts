import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { BackgroundIson } from '../../audio/background-ison';
import type { BackgroundIsonRequest } from '../../audio/native/background-ison';
import { EarTrainerPlayer } from '../../eartrainer/ear-trainer-player';
import {
  EAR_TRAINER_CHROA_SCORES_KEY,
  EAR_TRAINER_LEVEL_KEY,
  EAR_TRAINER_SCORES_KEY,
  EarTrainerPrefs,
} from '../../eartrainer/ear-trainer-prefs';
import { provideAppTransloco } from '../../i18n/transloco';
import { modeOf } from '../../logic/music/mode';
import type { KeyValueStore } from '../../settings/app-language';
import { MATERIAL_ICONS } from '../../theme/material-icons';

import { EarTrainerPage, chroaMovesText, modeFacts } from './ear-trainer.page';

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

/** The native `EarTrainerActivity` and `EarTrainerScreen`, on the page's own state and its template. */
describe('EarTrainerPage (native EarTrainerActivity, EarTrainerScreen)', () => {
  let fixture: ComponentFixture<EarTrainerPage>;
  let page: EarTrainerPage;
  let data: Record<string, string>;
  let played: { mode: string; withIson: boolean; end: () => void }[];
  let playedChroa: { answer: string; end: () => void }[];
  /** The phrase's starts and the background ison's stops, in order. */
  let events: string[];
  let stops: number;
  let background: { playing: ReturnType<typeof signal<BackgroundIsonRequest | null>>; stop: ReturnType<typeof vi.fn> };

  async function open(
    stored: Record<string, string> = {},
    lang = 'el',
    change: (store: KeyValueStore) => void = () => undefined,
  ): Promise<void> {
    played = [];
    playedChroa = [];
    events = [];
    stops = 0;
    background = {
      playing: signal<BackgroundIsonRequest | null>(null),
      stop: vi.fn(() => events.push('background stop')),
    };
    const player = {
      play: (mode: { key: string }, withIson: boolean, end: () => void) => {
        played.push({ mode: mode.key, withIson, end });
        events.push(`play ${mode.key}`);
        return Promise.resolve();
      },
      playChroa: (answer: string, end: () => void) => {
        playedChroa.push({ answer, end });
        events.push(`play chroa ${answer}`);
        return Promise.resolve();
      },
      stop: () => stops++,
    };
    TestBed.configureTestingModule({
      imports: [EarTrainerPage],
      providers: [
        provideAppTransloco(),
        { provide: EarTrainerPlayer, useValue: player },
        { provide: BackgroundIson, useValue: background },
        { provide: NavController, useValue: { back: vi.fn(), navigateRoot: vi.fn() } },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    const store = memoryStore(stored);
    change(store);
    data = store.data;
    TestBed.inject(EarTrainerPrefs).useStore(store);
    fixture = TestBed.createComponent(EarTrainerPage);
    page = fixture.componentInstance;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => root().textContent!.replace(/\s+/g, ' ').trim();
  const byId = (id: string): HTMLButtonElement => root().querySelector(`[data-testid="${id}"]`)!;

  function tap(id: string): void {
    byId(id).click();
    fixture.detectChanges();
  }

  /** The answer buttons, by mode key: their label, whether they can be pressed, and their colours. */
  function answers(): { key: string; label: string; enabled: boolean; look: string }[] {
    return [...root().querySelectorAll<HTMLButtonElement>('[data-testid^="ear-answer-"]')]
      .filter((button) => button.tagName === 'BUTTON')
      .map((button) => ({
        key: button.dataset['testid']!.slice('ear-answer-'.length),
        label: button.textContent!.trim(),
        enabled: !button.disabled,
        look: ['right', 'wrong'].filter((look) => button.classList.contains(`outlined--${look}`)).join(' '),
      }));
  }

  it('opens on the first level, with nothing to answer until the phrase is heard', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    expect(text()).toContain('Μάντεψε τον ήχο');
    expect(byId('ear-level-kyrioi').getAttribute('aria-pressed')).toBe('true');
    expect(byId('ear-level-all').getAttribute('aria-pressed')).toBe('false');
    expect(byId('ear-level-kyrioi').classList.contains('level--selected')).toBe(true);
    expect(byId('ear-level-all').classList.contains('level--selected')).toBe(false);
    expect(page.asked().key).toBe('first');
    expect(text()).toContain('Πάνω στο ίσο ακούς την κλίμακα του ήχου');
    expect(byId('ear-play').textContent!.trim()).toBe('Άκου');
    expect(byId('ear-listen-first').textContent!.trim()).toBe('Άκου πρώτα και μετά διάλεξε ήχο.');
    expect(answers()).toEqual([
      { key: 'first', label: 'Α’ Ήχος', enabled: false, look: '' },
      { key: 'second', label: 'Β’ Ήχος', enabled: false, look: '' },
      { key: 'third', label: 'Γ’ Ήχος', enabled: false, look: '' },
      { key: 'fourth', label: 'Δ’ Ήχος', enabled: false, look: '' },
    ]);
    // Two to a row, as on the native screen.
    expect([...root().querySelectorAll('.answers')].map((row) => row.children.length)).toEqual([2, 2]);
    expect(text()).toContain('Α’ Ήχος: καμία απάντηση ακόμη');
    expect(root().querySelector('[data-testid="ear-answer-card"]')).toBeNull();
  });

  it('reads the saved level and scores, asks from that level, and lists the scores of its ήχοι', async () => {
    // The last of the eight; the first level's last would be Δ΄.
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await open({
      [EAR_TRAINER_LEVEL_KEY]: 'all_without_ison',
      [EAR_TRAINER_SCORES_KEY]: '{"schemaVersion":1,"modes":[{"mode":"varys","answered":5,"correct":3}]}',
    });
    expect(byId('ear-level-all_without_ison').getAttribute('aria-pressed')).toBe('true');
    expect(page.asked().key).toBe('plagal_fourth');
    expect(text()).toContain('Ακούς την κλίμακα του ήχου γύρω από τη βάση του, χωρίς ίσο');
    expect(answers().map((a) => a.label)).toEqual([
      'Α’ Ήχος',
      'Β’ Ήχος',
      'Γ’ Ήχος',
      'Δ’ Ήχος',
      'Πλ. Α’',
      'Πλ. Β’',
      'Βαρύς',
      'Πλ. Δ’',
    ]);
    expect(text()).toContain('Βαρύς: 3 σωστά από 5');
    expect(text()).toContain('Πλάγιος του Α’: καμία απάντηση ακόμη');
    expect(root().querySelectorAll('[data-testid="ear-scores"] li')).toHaveLength(8);
  });

  it('«Άκου» plays the asked ήχος over its ison, then lets it be answered; «Σταμάτα» stops it', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    const icon = (): string => (byId('ear-play').querySelector('ion-icon') as unknown as { name: string }).name;
    expect(icon()).toBe('md-play-arrow');
    tap('ear-play');
    expect(played.map((p) => [p.mode, p.withIson])).toEqual([['first', true]]);
    expect(byId('ear-play').textContent!.trim()).toBe('Σταμάτα');
    expect(icon()).toBe('md-stop');
    expect(MATERIAL_ICONS['md-stop']).toContain("<path d='M6 6h12v12H6z'/>");
    expect(root().querySelector('[data-testid="ear-listen-first"]')).toBeNull();
    expect(answers().every((a) => a.enabled)).toBe(true);

    tap('ear-play');
    expect(stops).toBeGreaterThan(0);
    expect(byId('ear-play').textContent!.trim()).toBe('Άκου');
    expect(icon()).toBe('md-play-arrow');
    // Heard once is enough.
    expect(answers().every((a) => a.enabled)).toBe(true);
  });

  it('shows «Άκου» again once the phrase ends by itself', async () => {
    await open();
    tap('ear-play');
    played[0].end();
    fixture.detectChanges();
    expect(byId('ear-play').textContent!.trim()).toBe('Άκου');
  });

  it('stops a background ison before the phrase, and only one that plays', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    tap('ear-play');
    expect(background.stop).not.toHaveBeenCalled();
    tap('ear-play');
    background.playing.set({ frequencyHz: 220 } as unknown as BackgroundIsonRequest);
    tap('ear-play');
    expect(events).toEqual(['play first', 'background stop', 'play first']);
  });

  it('a right answer: green, counted and saved, and the asked ήχος explained', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    tap('ear-play');
    tap('ear-answer-first');
    expect(answers().map((a) => [a.key, a.enabled, a.look])).toEqual([
      ['first', false, 'right'],
      ['second', false, ''],
      ['third', false, ''],
      ['fourth', false, ''],
    ]);
    expect(text()).toContain('Σωστά: Α’ Ήχος');
    expect(text()).toContain('Διατονικό · βάση Πα');
    expect(text()).toContain('Από τη βάση, σε μόρια: −20 −12 0 10 18 30');
    expect(text()).toContain('Δεσπόζοντες: Πα, Δι, Γα');
    expect(root().querySelector('[data-testid="ear-facts-second"]')).toBeNull();
    expect(text()).toContain('Α’ Ήχος: 1 σωστά από 1');
    expect(data[EAR_TRAINER_SCORES_KEY]).toBe(
      '{"schemaVersion":1,"modes":[{"mode":"first","answered":1,"correct":1}]}',
    );
  });

  it('a wrong answer: crimson, counted against the asked ήχος, and both explained and playable', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    tap('ear-play');
    tap('ear-answer-fourth');
    expect(answers().map((a) => a.look)).toEqual(['right', '', '', 'wrong']);
    expect(text()).toContain('Ήταν Α’ Ήχος, όχι Δ’ Ήχος');
    expect(text()).toContain('Διατονικό · βάση Δι');
    expect(text()).toContain('Από τη βάση, σε μόρια: −20 −12 0 12 22 30');
    expect(text()).toContain('Α’ Ήχος: 0 σωστά από 1');
    expect(data[EAR_TRAINER_SCORES_KEY]).toBe(
      '{"schemaVersion":1,"modes":[{"mode":"first","answered":1,"correct":0}]}',
    );

    // The asked one sounds already: its own button stops it; the other plays its phrase.
    expect(byId('ear-play-first').textContent!.trim()).toBe('Σταμάτα');
    expect(byId('ear-play-fourth').textContent!.trim()).toBe('Άκου: Δ’ Ήχος');
    tap('ear-play-fourth');
    expect(played.at(-1)?.mode).toBe('fourth');
    expect(byId('ear-play-fourth').textContent!.trim()).toBe('Σταμάτα');
    expect(byId('ear-play').textContent!.trim()).toBe('Άκου');
    expect(byId('ear-play-first').textContent!.trim()).toBe('Άκου: Α’ Ήχος');

    // Its «Σταμάτα» stops it, and plays nothing.
    const before = stops;
    tap('ear-play-fourth');
    expect(stops).toBe(before + 1);
    expect(played.at(-1)?.mode).toBe('fourth');
    expect(byId('ear-play-fourth').textContent!.trim()).toBe('Άκου: Δ’ Ήχος');
  });

  it('with the saved scores unreadable, still works, and writes nothing over them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const saved = '{"schemaVersion":1,"modes":[{"mode":"first","answered":40,"correct":30}]}';
    await open({ [EAR_TRAINER_SCORES_KEY]: saved }, 'el', (store) => {
      store.get = () => Promise.reject(new Error('unreadable'));
    });
    expect(byId('ear-level-kyrioi').getAttribute('aria-pressed')).toBe('true');
    tap('ear-play');
    tap('ear-answer-first');
    expect(text()).toContain('Α’ Ήχος: 1 σωστά από 1');
    expect(data[EAR_TRAINER_SCORES_KEY]).toBe(saved);
  });

  it('counts one answer per question, however many taps', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    page.answer(modeOf('first'));
    expect(page.chosen()).toBeNull();
    tap('ear-play');
    page.answer(modeOf('first'));
    page.answer(modeOf('second'));
    fixture.detectChanges();
    expect(page.chosen()?.key).toBe('first');
    expect(text()).toContain('Α’ Ήχος: 1 σωστά από 1');
  });

  it('shows no card until what it keeps is read', async () => {
    let read: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (read = resolve));
    await open({ [EAR_TRAINER_LEVEL_KEY]: 'all' }, 'el', (store) => {
      const get = store.get;
      store.get = (options) => gate.then(() => get(options));
    });
    expect(root().querySelector('[data-testid="ear-level-all"]')).toBeNull();
    expect(root().querySelector('[data-testid="ear-play"]')).toBeNull();
    read();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(byId('ear-level-all').getAttribute('aria-pressed')).toBe('true');
  });

  it('a new level asks another ήχος than the one just asked', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    expect(page.asked().key).toBe('first');
    tap('ear-level-all');
    expect(page.asked().key).toBe('second');
  });

  it('«Επόμενη ερώτηση» asks another ήχος of the level and plays it at once', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open();
    tap('ear-play');
    tap('ear-answer-first');
    tap('ear-next');
    expect(page.asked().key).toBe('second');
    expect(played.at(-1)).toMatchObject({ mode: 'second', withIson: true });
    expect(root().querySelector('[data-testid="ear-answer-card"]')).toBeNull();
    expect(answers().every((a) => a.enabled && a.look === '')).toBe(true);
  });

  it('another level: saved, the phrase stopped, a new question of its ήχοι, not yet heard', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    await open();
    expect(page.asked().key).toBe('fourth');
    tap('ear-play');
    tap('ear-answer-fourth');
    const stopsBefore = stops;
    tap('ear-level-all_without_ison');
    expect(data[EAR_TRAINER_LEVEL_KEY]).toBe('all_without_ison');
    expect(stops).toBeGreaterThan(stopsBefore);
    expect(page.asked().key).toBe('plagal_fourth');
    expect(page.chosen()).toBeNull();
    expect(byId('ear-listen-first')).not.toBeNull();
    expect(answers()).toHaveLength(8);
    expect(answers().every((a) => !a.enabled)).toBe(true);
    expect(played).toHaveLength(1);

    tap('ear-play');
    expect(played.at(-1)).toMatchObject({ mode: 'plagal_fourth', withIson: false });

    // The level in force again changes nothing.
    const playedBefore = played.length;
    tap('ear-level-all_without_ison');
    expect(page.chosen()).toBeNull();
    expect(byId('ear-play').textContent!.trim()).toBe('Σταμάτα');
    expect(played).toHaveLength(playedBefore);
  });

  it('stops when the page leaves, hides, or goes', async () => {
    await open();
    tap('ear-play');
    let before = stops;
    page.ionViewWillLeave();
    expect(stops).toBe(before + 1);
    expect(page.sounding()).toBeNull();

    before = stops;
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(stops).toBe(before + 1);

    before = stops;
    fixture.destroy();
    expect(stops).toBe(before + 1);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(stops).toBe(before + 1);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('writes the φθόγγοι in Greek and the words in the language shown', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await open({}, 'en');
    tap('ear-play');
    tap('ear-answer-second');
    expect(text()).toContain('· base Πα');
    expect(modeFacts(modeOf('plagal_second')).moria).toMatch(/^−\d/);
    expect(['first', 'second', 'third', 'plagal_second'].map((key) => modeFacts(modeOf(key)).genus)).toEqual([
      'eight_modes_genus_diatonic',
      'eight_modes_genus_soft_chromatic',
      'eight_modes_genus_enharmonic',
      'eight_modes_genus_hard_chromatic',
    ]);
  });

  it('names the dominants the Committee does not call rare (§ 67)', () => {
    expect(['first', 'second', 'third'].map((key) => modeFacts(modeOf(key)).dominants)).toEqual([
      'Πα, Δι, Γα',
      'Πα, Δι, Βου',
      'Γα, Κε',
    ]);
  });

  describe('«Ποια χρόα ακούς;» (1amndjnu39p)', () => {
    function chroaAnswers(): { key: string; label: string; enabled: boolean; look: string }[] {
      return [...root().querySelectorAll<HTMLButtonElement>('button[data-testid^="ear-chroa-answer-"]')].map(
        (button) => ({
          key: button.dataset['testid']!.slice('ear-chroa-answer-'.length),
          label: button.textContent!.trim(),
          enabled: !button.disabled,
          look: ['right', 'wrong'].filter((look) => button.classList.contains(`outlined--${look}`)).join(' '),
        }),
      );
    }

    it('names what each answer moves on the Α΄ ήχος, with a real minus', () => {
      expect(chroaMovesText('NONE')).toBe('');
      expect(chroaMovesText('ZYGOS')).toBe('Πα +6, Γα +8');
      expect(chroaMovesText('KLITON')).toBe('Βου +4, Γα +8');
      expect(chroaMovesText('SPATHI')).toBe('Δι +8, Ζω −6');
    });

    it('opens on the ήχος exercise; the χρόα one swaps the cards and stops what sounds', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      await open();
      expect(byId('ear-exercise-mode').getAttribute('aria-pressed')).toBe('true');
      expect(byId('ear-exercise-chroa').getAttribute('aria-pressed')).toBe('false');
      expect(root().querySelector('[data-testid="ear-chroa-play"]')).toBeNull();
      tap('ear-play');
      const before = stops;
      tap('ear-exercise-chroa');
      expect(stops).toBeGreaterThan(before);
      expect(byId('ear-exercise-chroa').getAttribute('aria-pressed')).toBe('true');
      expect(root().querySelector('[data-testid="ear-play"]')).toBeNull();
      expect(root().querySelector('[data-testid="ear-level-kyrioi"]')).toBeNull();
      expect(text()).toContain('Ποια χρόα ακούς;');
      expect(text()).toContain('Πάνω στο ίσο του Πα ακούς τον Α΄ ήχο, από τον Πα ως τον Κε και πίσω.');
      expect(byId('ear-chroa-listen-first').textContent!.trim()).toBe('Άκου πρώτα και μετά διάλεξε χρόα.');
      expect(chroaAnswers()).toEqual([
        { key: 'NONE', label: 'Καμία', enabled: false, look: '' },
        { key: 'ZYGOS', label: 'Ζυγός', enabled: false, look: '' },
        { key: 'KLITON', label: 'Κλιτόν', enabled: false, look: '' },
        { key: 'SPATHI', label: 'Σπάθη', enabled: false, look: '' },
      ]);
      expect(root().querySelectorAll('[data-testid="ear-chroa-scores"] li')).toHaveLength(4);
      expect(text()).toContain('Κλιτόν: καμία απάντηση ακόμη');
      // Back: the ήχος question is the one it was.
      const asked = page.asked().key;
      tap('ear-exercise-mode');
      expect(page.asked().key).toBe(asked);
      expect(byId('ear-play')).not.toBeNull();
    });

    it('plays the asked χρόα, stopping a background ison, and only then lets it be answered', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.99);
      await open();
      tap('ear-exercise-chroa');
      expect(page.chroaAsked()).toBe('SPATHI');
      background.playing.set({ frequencyHz: 220 } as unknown as BackgroundIsonRequest);
      tap('ear-chroa-play');
      expect(events).toEqual(['background stop', 'play chroa SPATHI']);
      expect(byId('ear-chroa-play').textContent!.trim()).toBe('Σταμάτα');
      expect(chroaAnswers().every((a) => a.enabled)).toBe(true);
      playedChroa[0].end();
      fixture.detectChanges();
      expect(byId('ear-chroa-play').textContent!.trim()).toBe('Άκου');
    });

    it('a wrong answer: counted once and saved, both χρόες explained and playable, then the next question', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      await open({ [EAR_TRAINER_SCORES_KEY]: 'kept' });
      tap('ear-exercise-chroa');
      expect(page.chroaAsked()).toBe('KLITON');
      tap('ear-chroa-play');
      tap('ear-chroa-answer-ZYGOS');
      tap('ear-chroa-answer-KLITON');
      expect(chroaAnswers().map((a) => [a.key, a.enabled, a.look])).toEqual([
        ['NONE', false, ''],
        ['ZYGOS', false, 'wrong'],
        ['KLITON', false, 'right'],
        ['SPATHI', false, ''],
      ]);
      expect(byId('ear-chroa-answer-card').querySelector('h2')!.textContent!.trim()).toBe('Ήταν Κλιτόν, όχι Ζυγός');
      expect(byId('ear-chroa-facts-KLITON').textContent).toContain('Μετακινεί, σε μόρια: Βου +4, Γα +8');
      expect(byId('ear-chroa-facts-ZYGOS').textContent).toContain('Μετακινεί, σε μόρια: Πα +6, Γα +8');
      expect(text()).toContain('Κλιτόν: 0 σωστά από 1');
      await fixture.whenStable();
      expect(data[EAR_TRAINER_CHROA_SCORES_KEY]).toBe(
        '{"schemaVersion":1,"chroai":[{"chroa":"KLITON","answered":1,"correct":0}]}',
      );
      expect(data[EAR_TRAINER_SCORES_KEY]).toBe('kept');
      tap('ear-chroa-play-ZYGOS');
      expect(playedChroa.map((p) => p.answer)).toEqual(['KLITON', 'ZYGOS']);
      expect(byId('ear-chroa-play-ZYGOS').textContent!.trim()).toBe('Σταμάτα');

      tap('ear-chroa-next');
      expect(page.chroaAsked()).not.toBe('KLITON');
      expect(playedChroa.at(-1)!.answer).toBe(page.chroaAsked());
      expect(root().querySelector('[data-testid="ear-chroa-answer-card"]')).toBeNull();
      expect(chroaAnswers().every((a) => a.enabled && a.look === '')).toBe(true);
    });

    it('«Καμία» right: green, and explained as the scale as it is', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      await open({
        [EAR_TRAINER_CHROA_SCORES_KEY]: '{"schemaVersion":1,"chroai":[{"chroa":"NONE","answered":2,"correct":1}]}',
      });
      tap('ear-exercise-chroa');
      expect(text()).toContain('Καμία: 1 σωστά από 2');
      tap('ear-chroa-play');
      tap('ear-chroa-answer-NONE');
      expect(byId('ear-chroa-answer-card').querySelector('h2')!.textContent!.trim()).toBe('Σωστά: Καμία');
      expect(byId('ear-chroa-facts-NONE').textContent).toContain('Χωρίς χρόα: η σκάλα του ήχου όπως είναι.');
      expect(root().querySelector('[data-testid="ear-chroa-facts-ZYGOS"]')).toBeNull();
      expect(text()).toContain('Καμία: 2 σωστά από 3');
    });

    it('if only the χρόα scores cannot be read, the ήχος scores stay and no χρόα answer writes over them', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0);
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      await open(
        {
          [EAR_TRAINER_SCORES_KEY]: '{"schemaVersion":1,"modes":[{"mode":"first","answered":2,"correct":2}]}',
          [EAR_TRAINER_CHROA_SCORES_KEY]: 'stored',
        },
        'el',
        (store) => {
          const get = store.get.bind(store);
          store.get = (options) =>
            options.key === EAR_TRAINER_CHROA_SCORES_KEY ? Promise.reject(new Error('unreadable')) : get(options);
        },
      );
      expect(text()).toContain('Α’ Ήχος: 2 σωστά από 2');
      tap('ear-exercise-chroa');
      tap('ear-chroa-play');
      tap('ear-chroa-answer-NONE');
      await fixture.whenStable();
      expect(text()).toContain('Καμία: 1 σωστά από 1');
      expect(data[EAR_TRAINER_CHROA_SCORES_KEY]).toBe('stored');
      // The ήχος answers still save.
      tap('ear-exercise-mode');
      tap('ear-play');
      tap('ear-answer-first');
      await fixture.whenStable();
      expect(data[EAR_TRAINER_SCORES_KEY]).toContain('"answered":3');
    });
  });
});
