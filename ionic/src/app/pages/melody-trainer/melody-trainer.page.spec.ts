import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { AudioPocEngine } from '../../audio/audio-poc-engine';
import { provideAppTransloco } from '../../i18n/transloco';
import { modeOf } from '../../logic/music/mode';
import { modeNameKey } from '../../logic/music/mode-resources';
import { Phthong, type PhthongName } from '../../logic/music/phthong';
import { ExerciseBook } from '../../logic/trainer/exercise-book';
import { decodeMelodyString, encodeMelodyString, trainerMelody } from '../../logic/trainer/trainer-melody';
import { noteHasGorgo, trainerNote } from '../../logic/trainer/trainer-note';
import { TrainerScale } from '../../logic/trainer/trainer-scale';
import { EightModesPrefs, GLOBAL_BASE_SHIFT_KEY, baseShiftKey } from '../../modes/eight-modes-prefs';
import type { KeyValueStore } from '../../settings/app-language';
import { MATERIAL_ICONS } from '../../theme/material-icons';
import { MELODY_VOICES } from '../../trainer/melody-trainer-player';
import { TRAINER_EXERCISES_KEY, TRAINER_LAST_MELODY_KEY, TrainerPrefs } from '../../trainer/trainer-prefs';

import { MelodyTrainerPage } from './melody-trainer.page';
import { TrainerExercisesCardComponent } from './trainer-exercises-card.component';
import { TrainerScaleCardComponent } from './trainer-scale-card.component';
import { TrainerTempoCardComponent } from './trainer-tempo-card.component';

/** A melody as the native app writes it (`trainer-codec.json`): two notes with syllables, Β΄ Ήχος, 133 bpm. */
const NATIVE_TEXT =
  '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"syllable":"Κύ","length":1,"phthong":"PA"},' +
  '{"octave":-1,"signs":["fraction","gorgo"],"syllable":"ρι","length":0.5,"phthong":"VOU"}],"baseShift":-4,"bpm":133}';

/** «Οι ασκήσεις μου» as the native app writes them: [names], newest first, each holding NATIVE_TEXT's melody. */
function exercisesText(...names: string[]): string {
  const entries = names.map(
    (name, i) => `{"name":${JSON.stringify(name)},"savedAt":${1000 - i},"melody":${NATIVE_TEXT}}`,
  );
  return `{"schemaVersion":1,"exercises":[${entries.join(',')}]}`;
}

/** A melody of [phthongs], a χρόνος each, at [bpm] on [scale], as the page keeps it. */
function melodyText(bpm: number, phthongs: PhthongName[], scale = TrainerScale.DIATONIC): string {
  return encodeMelodyString(
    trainerMelody(
      phthongs.map((name) => trainerNote(name, 0)),
      bpm,
      scale,
    ),
  );
}

/** The audio engine: its calls in order, with the fake clock's time. */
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
  stopTone(id: string): void {
    this.calls.push(`${Date.now()} stop ${id}`);
  }
}

function memoryStore(initial: Record<string, string>): KeyValueStore & { data: Record<string, string>; sets: number } {
  const store = {
    data: { ...initial },
    sets: 0,
    get: ({ key }: { key: string }) => Promise.resolve({ value: key in store.data ? store.data[key] : null }),
    set: ({ key, value }: { key: string; value: string }) => {
      store.data[key] = value;
      store.sets++;
      return Promise.resolve();
    },
  };
  return store;
}

/**
 * The native `MelodyTrainerActivity`'s editing, «Οι ασκήσεις μου», its ήχος and its playing, and `MelodyTrainerScreen`'s
 * cards down to «Αναπαραγωγή».
 */
describe('MelodyTrainerPage (native MelodyTrainerActivity, MelodyTrainerScreen): writing, keeping and playing the melody', () => {
  let fixture: ComponentFixture<MelodyTrainerPage>;
  let store: ReturnType<typeof memoryStore>;
  let engine: FakeEngine;

  async function open(
    stored: Record<string, string> = {},
    lang = 'el',
    change: (store: KeyValueStore) => void = () => undefined,
  ): Promise<void> {
    engine = new FakeEngine();
    TestBed.configureTestingModule({
      imports: [MelodyTrainerPage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: { back: vi.fn() } },
        { provide: AudioPocEngine, useValue: engine },
      ],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    store = memoryStore(stored);
    change(store);
    TestBed.inject(TrainerPrefs).useStore(store);
    TestBed.inject(EightModesPrefs).useStore(store);
    fixture = TestBed.createComponent(MelodyTrainerPage);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    fixture?.destroy();
    vi.restoreAllMocks();
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => root().textContent!.replace(/\s+/g, ' ').trim();
  const byId = (id: string): HTMLButtonElement => root().querySelector(`[data-testid="${id}"]`)!;
  const clean = (element: Element): string => element.textContent!.replace(/\s+/g, ' ').trim();
  const stored = () => decodeMelodyString(store.data[TRAINER_LAST_MELODY_KEY]);
  const page = (): MelodyTrainerPage => fixture.componentInstance;
  const savedNames = (): string[] =>
    ExerciseBook.decode(store.data[TRAINER_EXERCISES_KEY]).exercises.map((e) => e.name);
  const shownNames = (): string[] =>
    [...root().querySelectorAll('.exercise__name')].map((name) => name.textContent!.trim());
  const translate = (key: string): string => TestBed.inject(TranslocoService).translate(key);

  /** A call on the page, then its card drawn again. */
  function act(call: (page: MelodyTrainerPage) => void): void {
    call(page());
    fixture.detectChanges();
  }

  function tap(id: string, times = 1): void {
    for (let i = 0; i < times; i++) {
      byId(id).click();
      fixture.detectChanges();
    }
  }

  /** The note rows as the learner sees them. */
  function rows(): { label: string; detail: string; beats: string; length: string; gorgo: string }[] {
    return [...root().querySelectorAll<HTMLElement>('[data-testid^="trainer-note-"]')]
      .filter((row) => /^trainer-note-\d+$/.test(row.dataset['testid']!))
      .map((row, index) => {
        const gorgo = byId(`trainer-gorgo-${index}`);
        // Natively − and + turn on and off together.
        const off = [byId(`trainer-shorter-${index}`).disabled, byId(`trainer-longer-${index}`).disabled];
        return {
          label: clean(row.querySelector('.note__label')!),
          detail: clean(row.querySelector('[data-testid="trainer-note-detail"]')!),
          beats: clean(byId(`trainer-beats-${index}`)),
          length: off.every(Boolean) ? 'fixed' : off.some(Boolean) ? 'mixed' : 'free',
          gorgo: gorgo.disabled ? 'not allowed' : gorgo.getAttribute('aria-checked') === 'true' ? 'on' : 'off',
        };
      });
  }

  it('opens empty: the rules with the rules’ own numbers, the seven φθόγγοι, octave 0 and no notes', async () => {
    await open();
    expect(text()).toContain('Γυμναστής Μελωδίας — Χρόνος & Φθόγγοι');
    expect(text()).toContain('Κάθε φθόγγος κρατάει 1 χρόνο.');
    expect(text()).toContain('Ο φθόγγος γίνεται μισός χρόνος (0,5) και «τραβάει» 0,5 από τον προηγούμενο');
    expect(text()).toContain('Προσθέτει 1 ολόκληρο χρόνο στον φθόγγο.');
    const rules = [...root().querySelectorAll<HTMLElement>('.rule')];
    expect(rules.map((rule) => clean(rule.querySelector('p')!))).toEqual([
      'Προεπιλογή',
      'Γοργόν',
      'Κλάσμα (απλή)',
      'Ταχύτητα',
    ]);
    expect(rules.map((rule) => (rule.querySelector('ion-icon') as unknown as { name: string }).name)).toEqual([
      'md-music-note',
      'md-bolt',
      'md-add',
      'md-speed',
    ]);
    const tiles = rules.map((rule) => rule.querySelector<HTMLElement>('.rule__badge')!.style);
    expect(tiles.map((tile) => [tile.background, tile.color])).toEqual([
      ['var(--lbm-primary-container)', 'var(--lbm-brown)'],
      ['var(--lbm-accent-purple-container)', 'var(--lbm-accent-purple-content)'],
      ['var(--lbm-accent-green-container)', 'var(--lbm-accent-green-content)'],
      ['var(--lbm-accent-blue-container)', 'var(--lbm-accent-blue-content)'],
    ]);
    expect(clean(root().querySelector('.lesson-hero__subtitle')!)).toBe('Χρόνος & Φθόγγοι');
    expect((root().querySelector('.lesson-hero__badge ion-icon') as unknown as { name: string }).name).toBe(
      'md-graphic-eq',
    );

    const pills = [...root().querySelectorAll<HTMLButtonElement>('[data-testid^="trainer-add-"]')];
    expect(pills.map((pill) => [clean(pill), pill.disabled])).toEqual(
      ['Νη', 'Πα', 'Βου', 'Γα', 'Δι', 'Κε', 'Ζω'].map((name) => [name, false]),
    );
    expect(clean(byId('trainer-octave'))).toBe('Οκτάβα: 0');
    expect(clean(byId('trainer-total'))).toBe('Σύνολο: 0 χρόνοι');
    expect(byId('trainer-empty')).not.toBeNull();
    expect(root().querySelector('[data-testid="trainer-limit"]')).toBeNull();
    expect(store.sets).toBe(0);
  });

  it('adds φθόγγοι at the octave chosen, from −1 to +1, and keeps the melody at once', async () => {
    await open();
    tap('trainer-add-NI');
    expect(rows()).toEqual([{ label: 'Νη', detail: '1 χρ.', beats: '1', length: 'free', gorgo: 'not allowed' }]);
    expect(byId('trainer-empty')).toBeNull();
    expect(clean(byId('trainer-total'))).toBe('Σύνολο: 1 χρόνοι');

    tap('trainer-octave-up');
    expect(clean(byId('trainer-octave'))).toBe('Οκτάβα: +1');
    expect(byId('trainer-octave-up').disabled).toBe(true);
    tap('trainer-add-PA');
    tap('trainer-octave-down', 2);
    expect(clean(byId('trainer-octave'))).toBe('Οκτάβα: -1');
    expect(byId('trainer-octave-down').disabled).toBe(true);
    expect(byId('trainer-octave-up').disabled).toBe(false);
    tap('trainer-add-DI');

    expect(rows().map((row) => row.label)).toEqual(['Νη', new Phthong('PA', 1).label, new Phthong('DI', -1).label]);
    expect(rows().map((row) => row.label)).toEqual(['Νη', 'Πα΄', 'Δι,']);
    expect(stored()!.notes.map((note) => [note.phthong, note.octaveShift])).toEqual([
      ['NI', 0],
      ['PA', 1],
      ['DI', -1],
    ]);
    expect(store.sets).toBe(3);
  });

  it('changes a note’s length half a χρόνος a press, from ½ to 4, and writes nothing that did not change', async () => {
    await open();
    tap('trainer-add-NI');
    tap('trainer-longer-0');
    expect(rows()[0]).toMatchObject({ detail: '1,5 χρ.', beats: '1,5' });
    expect(clean(byId('trainer-total'))).toBe('Σύνολο: 1,5 χρόνοι');
    tap('trainer-longer-0', 5);
    expect(rows()[0].beats).toBe('4');
    const sets = store.sets;
    tap('trainer-longer-0');
    expect(rows()[0].beats).toBe('4');
    expect(store.sets).toBe(sets);

    tap('trainer-shorter-0', 7);
    expect(rows()[0].beats).toBe('0,5');
    tap('trainer-shorter-0');
    expect(rows()[0].beats).toBe('0,5');
    expect(stored()!.notes[0].baseDurationBeats).toBe(0.5);
  });

  it('the γοργόν: never on the first note; on, it halves the note, takes half from the one before, and fixes the length', async () => {
    await open();
    tap('trainer-add-NI');
    tap('trainer-add-PA');
    expect(rows().map((row) => row.gorgo)).toEqual(['not allowed', 'off']);

    tap('trainer-gorgo-1');
    expect(rows()).toEqual([
      { label: 'Νη', detail: '0,5 χρ.', beats: '0,5', length: 'free', gorgo: 'not allowed' },
      { label: 'Πα', detail: '0,5 χρ.', beats: '0,5', length: 'fixed', gorgo: 'on' },
    ]);
    expect(byId('trainer-gorgo-1').classList).toContain('gorgo--on');
    expect(clean(byId('trainer-total'))).toBe('Σύνολο: 1 χρόνοι');
    expect(noteHasGorgo(stored()!.notes[1])).toBe(true);

    // The ± of a γοργόν note do nothing, even if pressed.
    fixture.componentInstance.changeLength(1, true);
    expect(rows()[1].beats).toBe('0,5');

    tap('trainer-gorgo-1');
    expect(rows().map((row) => [row.beats, row.gorgo])).toEqual([
      ['1', 'not allowed'],
      ['1', 'off'],
    ]);
    expect(noteHasGorgo(stored()!.notes[1])).toBe(false);
  });

  it('puts no γοργόν on the first note, even when asked directly', async () => {
    await open();
    tap('trainer-add-NI');
    tap('trainer-add-PA');
    const sets = store.sets;
    fixture.componentInstance.toggleGorgo(0);
    fixture.detectChanges();
    expect(rows()[0].gorgo).toBe('not allowed');
    expect(noteHasGorgo(stored()!.notes[0])).toBe(false);
    expect(store.sets).toBe(sets);
  });

  it('keeps the octave from −1 to +1, even when asked directly', async () => {
    await open();
    fixture.componentInstance.changeOctave(1);
    fixture.componentInstance.changeOctave(1);
    fixture.detectChanges();
    expect(clean(byId('trainer-octave'))).toBe('Οκτάβα: +1');
    fixture.componentInstance.changeOctave(-1);
    fixture.componentInstance.changeOctave(-1);
    fixture.componentInstance.changeOctave(-1);
    fixture.detectChanges();
    expect(clean(byId('trainer-octave'))).toBe('Οκτάβα: -1');
  });

  it('names each control for a screen reader, as natively', async () => {
    await open();
    tap('trainer-add-NI');
    const label = (id: string): string | null => byId(id).getAttribute('aria-label');
    expect(
      ['trainer-octave-down', 'trainer-octave-up', 'trainer-shorter-0', 'trainer-longer-0', 'trainer-remove-0'].map(
        label,
      ),
    ).toEqual(['Οκτάβα κάτω', 'Οκτάβα πάνω', 'Λιγότερος χρόνος', 'Περισσότερος χρόνος', 'Αφαίρεση φθόγγου']);
    expect(byId('trainer-gorgo-0').getAttribute('role')).toBe('switch');
  });

  it('removes the note pressed, not another', async () => {
    await open();
    tap('trainer-add-NI');
    tap('trainer-add-PA');
    tap('trainer-add-VOU');
    tap('trainer-remove-1');
    expect(rows().map((row) => row.label)).toEqual(['Νη', 'Βου']);
    expect(stored()!.notes.map((note) => note.phthong)).toEqual(['NI', 'VOU']);
  });

  it('removes a note: the rest move up, and a γοργόν left on the first note comes off', async () => {
    await open();
    tap('trainer-add-NI');
    tap('trainer-add-PA');
    tap('trainer-add-VOU');
    tap('trainer-gorgo-1');
    tap('trainer-remove-0');
    expect(rows().map((row) => [row.label, row.gorgo])).toEqual([
      ['Πα', 'not allowed'],
      ['Βου', 'off'],
    ]);
    expect([...root().querySelectorAll('.note__number')].map(clean)).toEqual(['1', '2']);
    expect(stored()!.notes.map((note) => [note.phthong, noteHasGorgo(note)])).toEqual([
      ['PA', false],
      ['VOU', false],
    ]);

    tap('trainer-remove-1');
    tap('trainer-remove-0');
    expect(byId('trainer-empty')).not.toBeNull();
    expect(stored()!.notes).toEqual([]);
  });

  it('stops adding at 100 φθόγγοι, and says why', async () => {
    const ninetyNine = trainerMelody(Array.from({ length: 99 }, () => trainerNote('NI')));
    await open({ [TRAINER_LAST_MELODY_KEY]: encodeMelodyString(ninetyNine) });
    expect(root().querySelector('[data-testid="trainer-limit"]')).toBeNull();
    tap('trainer-add-KE');
    expect(rows()).toHaveLength(100);
    expect(
      [...root().querySelectorAll<HTMLButtonElement>('[data-testid^="trainer-add-"]')].every((b) => b.disabled),
    ).toBe(true);
    expect(clean(byId('trainer-limit'))).toBe('Έως 100 φθόγγοι σε μία μελωδία.');
    fixture.componentInstance.add('ZO');
    expect(stored()!.notes).toHaveLength(100);

    tap('trainer-remove-0');
    expect(byId('trainer-add-NI').disabled).toBe(false);
    expect(root().querySelector('[data-testid="trainer-limit"]')).toBeNull();
  });

  it('brings back the last melody with its syllables, writes nothing on opening, and keeps its tempo and ήχος', async () => {
    await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT });
    expect(rows().map((row) => [row.label, row.detail])).toEqual([
      // Βου, carries a γοργόν: it takes half of Πα's χρόνος.
      ['Πα', '0,5 χρ. · Κύ'],
      // Its κλάσμα adds a whole χρόνος to the γοργόν's half.
      ['Βου,', '1,5 χρ. · ρι'],
    ]);
    expect(root().querySelector('[data-testid="trainer-note-0"] .note__text')!.getAttribute('aria-label')).toBe(
      'Φθόγγος 1: Πα, συλλαβή «Κύ», 0,5 χρόνοι',
    );
    expect(store.sets).toBe(0);

    tap('trainer-add-NI');
    const melody = stored()!;
    expect([melody.bpm, melody.scale.mode?.key, melody.scale.baseShiftMoria]).toEqual([133, 'second', -4]);
    expect(melody.notes.map((note) => note.syllable)).toEqual(['Κύ', 'ρι', null]);
    expect(root().querySelector('[data-testid="trainer-note-2"] .note__text')!.getAttribute('aria-label')).toBe(
      'Φθόγγος 3: Νη, 1 χρόνοι',
    );
  });

  it('writes nothing for a press that leaves the melody it opened with as it was', async () => {
    // At its own tempo and ήχος, which the comparison must hold too.
    await open({
      [TRAINER_LAST_MELODY_KEY]:
        '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"length":4,"phthong":"NI"}],"baseShift":-4,"bpm":133}',
    });
    tap('trainer-longer-0');
    expect(rows()[0].beats).toBe('4');
    expect(store.sets).toBe(0);
  });

  it('opens empty on a melody it cannot read, and the first change writes over it, as natively', async () => {
    await open({ [TRAINER_LAST_MELODY_KEY]: '{"schemaVersion":2}' });
    expect(byId('trainer-empty')).not.toBeNull();
    expect(store.sets).toBe(0);
    tap('trainer-add-GA');
    expect(stored()!.notes.map((note) => note.phthong)).toEqual(['GA']);
  });

  it('with the store unreadable, still works, and writes nothing over what it could not read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT }, 'el', (s) => {
      s.get = () => Promise.reject(new Error('unreadable'));
    });
    tap('trainer-add-GA');
    expect(rows().map((row) => row.label)).toEqual(['Γα']);
    expect(store.data[TRAINER_LAST_MELODY_KEY]).toBe(NATIVE_TEXT);
    expect(store.sets).toBe(0);
  });

  it('shows no card until the last melody is read', async () => {
    let read: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (read = resolve));
    await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT }, 'el', (s) => {
      const get = s.get;
      s.get = (options) => gate.then(() => get(options));
    });
    expect(root().querySelector('[data-testid="trainer-add-NI"]')).toBeNull();
    read();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(rows()).toHaveLength(2);
  });

  it('writes the lengths with the language’s decimal sign', async () => {
    await open({}, 'en');
    tap('trainer-add-NI');
    tap('trainer-longer-0');
    expect(rows()[0]).toMatchObject({ detail: '1.5 b.', beats: '1.5' });
    expect(clean(byId('trainer-total'))).toBe('Total: 1.5 beats');
    expect(text()).toContain('The phthong becomes half a beat (0.5) and takes 0.5 from the previous one');
    expect(clean(byId('trainer-gorgo-0'))).toBe('Gorgon');
  });

  it('puts the melody on «Διατονικός» at first, which has no base to move', async () => {
    await open();
    expect([...byId('trainer-scale-picker').querySelectorAll('.scale-picker__text > span')].map(clean)).toEqual([
      'Διατονικός',
      'Νη = 220 Hz — ο Γυμναστής όπως ήταν πάντα',
    ]);
    expect(byId('trainer-scale-picker').getAttribute('aria-label')).toBe('Διατονικός, Άνοιγμα επιλογής ήχου');
    expect(clean(byId('trainer-shift-diatonic'))).toBe(
      'Ο Διατονικός μένει πάντα στο Νη = 220 Hz. Για μεταφορά βάσης διάλεξε ήχο.',
    );
    expect(root().querySelector('[data-testid="trainer-shift-slider"]')).toBeNull();
    expect(root().querySelector('[data-testid="trainer-global-shift"]')).toBeNull();
    act((p) => p.moveShift(4));
    expect(page().scale().baseShiftMoria).toBe(0);
    expect(store.sets).toBe(0);
  });

  it('a ήχος takes the «Μεταφορά βάσης» the «8 Ήχοι» page keeps for it, or 0; «Διατονικός» is always at 0', async () => {
    await open({ [baseShiftKey('second')]: '6' });
    tap('trainer-add-NI');
    act((p) => p.pickScale(modeOf('second')));
    const second = translate(modeNameKey(modeOf('second')));
    expect(byId('trainer-scale-picker').getAttribute('aria-label')).toBe(`${second}, Άνοιγμα επιλογής ήχου`);
    expect(clean(byId('trainer-shift-value'))).toBe('+6 μόρια');
    expect(byId('trainer-shift-slider').getAttribute('aria-label')).toBe('Μεταφορά βάσης');
    expect(byId('trainer-shift-reset').disabled).toBe(false);
    expect([stored()!.scale.mode?.key, stored()!.scale.baseShiftMoria]).toEqual(['second', 6]);

    act((p) => p.pickScale(modeOf('first')));
    expect(clean(byId('trainer-shift-value'))).toBe('0 μόρια');
    expect(byId('trainer-shift-reset').disabled).toBe(true);
    expect([stored()!.scale.mode?.key, stored()!.scale.baseShiftMoria]).toEqual(['first', 0]);

    act((p) => p.pickScale(null));
    expect(byId('trainer-shift-diatonic')).not.toBeNull();
    expect([stored()!.scale.mode, stored()!.scale.baseShiftMoria]).toEqual([null, 0]);
    // Picking a ήχος writes nothing under its key: only moving its base does.
    expect(store.data[baseShiftKey('first')]).toBeUndefined();
  });

  it('moves a ήχος’s base under that ήχος’s own key, shared with «8 Ήχοι», and keeps it with the melody', async () => {
    await open({ [GLOBAL_BASE_SHIFT_KEY]: '3' });
    tap('trainer-add-NI');
    act((p) => p.pickScale(modeOf('first')));
    act((p) => p.moveShift(-5));
    expect(clean(byId('trainer-shift-value'))).toBe('-5 μόρια');
    expect(store.data[baseShiftKey('first')]).toBe('-5');
    expect(stored()!.scale.baseShiftMoria).toBe(-5);
    const sets = store.sets;
    act((p) => p.moveShift(-5));
    expect(store.sets).toBe(sets);

    // Another ήχος moves under its own key, and back: the base moved here is the one it has.
    act((p) => p.pickScale(modeOf('second')));
    act((p) => p.moveShift(2));
    expect([store.data[baseShiftKey('second')], store.data[baseShiftKey('first')]]).toEqual(['2', '-5']);
    act((p) => p.pickScale(modeOf('first')));
    expect(clean(byId('trainer-shift-value'))).toBe('-5 μόρια');

    // The voice's global shift is only noted: it is the singer's, kept under neither key.
    expect(clean(byId('trainer-global-shift'))).toBe(
      'Και η καθολική μεταφορά της φωνής σου: +3 μόρια (Ρυθμίσεις → Φωνή).',
    );
    expect(page().scale().globalShiftMoria).toBe(3);
    expect(store.data[GLOBAL_BASE_SHIFT_KEY]).toBe('3');

    // Clamped to ±36 μόρια, on screen as in what it keeps, as the native `changeBaseShift`.
    act((p) => p.moveShift(40));
    expect(clean(byId('trainer-shift-value'))).toBe('+36 μόρια');
    expect(store.data[baseShiftKey('first')]).toBe('36');
    expect(stored()!.scale.baseShiftMoria).toBe(36);

    tap('trainer-shift-reset');
    expect(clean(byId('trainer-shift-value'))).toBe('0 μόρια');
    expect(store.data[baseShiftKey('first')]).toBe('0');
    expect(stored()!.scale.baseShiftMoria).toBe(0);
  });

  it('back in front of a page opened over it, takes on the bases and the global shift it changed', async () => {
    await open({ [baseShiftKey('second')]: '2', [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα') });
    tap('trainer-add-NI');
    act((p) => p.pickScale(modeOf('first')));
    // What «8 Ήχοι», opened over the Trainer, changed meanwhile.
    store.data[baseShiftKey('second')] = '6';
    store.data[baseShiftKey('first')] = '-3';
    store.data[GLOBAL_BASE_SHIFT_KEY] = '4';
    const sets = store.sets;
    page().ionViewWillEnter();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    // The global shift at once; the base on screen stays until a ήχος is picked, as natively.
    expect(clean(byId('trainer-global-shift'))).toBe(
      'Και η καθολική μεταφορά της φωνής σου: +4 μόρια (Ρυθμίσεις → Φωνή).',
    );
    expect(clean(byId('trainer-shift-value'))).toBe('0 μόρια');
    expect(store.sets).toBe(sets);
    act((p) => p.pickScale(modeOf('second')));
    expect(clean(byId('trainer-shift-value'))).toBe('+6 μόρια');
    // A melody opened takes it too.
    act((p) => p.pickScale(null));
    tap('trainer-exercise-open-0');
    act((p) => p.confirmDialog());
    expect(clean(byId('trainer-shift-value'))).toBe('+6 μόρια');
    expect(stored()!.scale.baseShiftMoria).toBe(6);
    // The voice's shift stays the singer's, whatever melody is opened.
    expect(page().scale().globalShiftMoria).toBe(4);
    expect(byId('trainer-global-shift')).not.toBeNull();
  });

  it('opens a kept melody at the base its ήχος has now, and at its own where «8 Ήχοι» keeps none', async () => {
    await open({
      [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT,
      [baseShiftKey('second')]: '6',
      [GLOBAL_BASE_SHIFT_KEY]: '-2',
    });
    expect(page().scale().mode?.key).toBe('second');
    expect(clean(byId('trainer-shift-value'))).toBe('+6 μόρια');
    // With the voice's global shift, a lower one noted too.
    expect(clean(byId('trainer-global-shift'))).toBe(
      'Και η καθολική μεταφορά της φωνής σου: -2 μόρια (Ρυθμίσεις → Φωνή).',
    );
    expect(store.sets).toBe(0);

    fixture.destroy();
    TestBed.resetTestingModule();
    await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT });
    expect(clean(byId('trainer-shift-value'))).toBe('-4 μόρια');
    expect(store.sets).toBe(0);
  });

  it('lists «Οι ασκήσεις μου», newest first, with what each holds, and names each button', async () => {
    await open();
    expect(clean(byId('trainer-exercises-empty'))).toBe('Δεν έχεις αποθηκευμένες ασκήσεις ακόμα.');
    expect(byId('trainer-save-as').disabled).toBe(true);
    tap('trainer-add-NI');
    expect(byId('trainer-save-as').disabled).toBe(false);

    fixture.destroy();
    TestBed.resetTestingModule();
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα', 'Άσκηση') });
    expect(shownNames()).toEqual(['Κύριε εκέκραξα', 'Άσκηση']);
    const second = translate(modeNameKey(modeOf('second')));
    expect(clean(byId('trainer-exercise-0'))).toBe(`Κύριε εκέκραξα 2 φθόγγοι · ${second} · 133 χρόνοι/λεπτό`);
    expect(
      ['open', 'rename', 'delete'].map((action) => byId(`trainer-exercise-${action}-1`).getAttribute('aria-label')),
    ).toEqual(['Άνοιγμα: Άσκηση', 'Μετονομασία: Άσκηση', 'Διαγραφή: Άσκηση']);
    expect(root().querySelector('[data-testid="trainer-exercises-empty"]')).toBeNull();
  });

  it('saves the melody under a name; a blank, taken or long name keeps the dialog open, saying why', async () => {
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα') });
    tap('trainer-add-NI');
    page().draft.set('what an earlier dialog left');
    tap('trainer-save-as');
    expect(page().dialog()).toEqual({ kind: 'save', error: null });
    expect(page().draft()).toBe('');

    for (const [name, error] of [
      ['  ', 'NameBlank'],
      ['κύριε εκέκραξα', 'NameTaken'],
      ['α'.repeat(41), 'NameTooLong'],
    ]) {
      page().draft.set(name);
      act((p) => p.confirmDialog());
      expect(page().dialog()).toEqual({ kind: 'save', error });
    }
    expect(savedNames()).toEqual(['Κύριε εκέκραξα']);

    page().draft.set('  Νέα άσκηση ');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toBeNull();
    expect(shownNames()).toEqual(['Νέα άσκηση', 'Κύριε εκέκραξα']);
    expect(savedNames()).toEqual(['Νέα άσκηση', 'Κύριε εκέκραξα']);
    const saved = ExerciseBook.decode(store.data[TRAINER_EXERCISES_KEY]).find('Νέα άσκηση')!;
    expect(saved.melody.notes.map((note) => note.phthong)).toEqual(['NI']);
  });

  it('keeps at most 50 exercises, and says so', async () => {
    const fifty = Array.from({ length: 50 }, (_, i) => `Άσκηση ${i + 1}`);
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText(...fifty) });
    tap('trainer-add-NI');
    tap('trainer-save-as');
    page().draft.set('Μία ακόμα');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toEqual({ kind: 'save', error: 'Full' });
    // The one write is the melody's, for the Νη added.
    expect(store.sets).toBe(1);
    expect(savedNames()).toHaveLength(50);
  });

  it('renames an exercise from its own name; a name another holds keeps the dialog open', async () => {
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα', 'Άσκηση') });
    tap('trainer-exercise-rename-1');
    expect(page().dialog()).toEqual({ kind: 'rename', name: 'Άσκηση', error: null });
    expect(page().draft()).toBe('Άσκηση');

    page().draft.set('κύριε εκέκραξα');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toEqual({ kind: 'rename', name: 'Άσκηση', error: 'NameTaken' });

    page().draft.set('Δοξαστικό');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toBeNull();
    expect(shownNames()).toEqual(['Κύριε εκέκραξα', 'Δοξαστικό']);
    expect(savedNames()).toEqual(['Κύριε εκέκραξα', 'Δοξαστικό']);

    // A dialog for an exercise no longer there closes, and changes nothing.
    const sets = store.sets;
    act((p) => p.requestRename('Άγνωστη'));
    page().draft.set('Νέο όνομα');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toBeNull();
    expect(store.sets).toBe(sets);
  });

  it('deletes an exercise only once asked, and «Άκυρο» keeps it', async () => {
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα', 'Άσκηση') });
    tap('trainer-exercise-delete-0');
    expect(page().dialog()).toEqual({ kind: 'delete', name: 'Κύριε εκέκραξα' });
    act((p) => p.dismissDialog());
    expect(page().dialog()).toBeNull();
    expect(shownNames()).toEqual(['Κύριε εκέκραξα', 'Άσκηση']);
    expect(store.sets).toBe(0);

    tap('trainer-exercise-delete-0');
    act((p) => p.confirmDialog());
    expect(shownNames()).toEqual(['Άσκηση']);
    expect(savedNames()).toEqual(['Άσκηση']);
  });

  it('opens an exercise at once over an empty melody, and asks first over one being written', async () => {
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα'), [baseShiftKey('second')]: '2' });
    tap('trainer-exercise-open-0');
    expect(page().dialog()).toBeNull();
    expect(rows().map((row) => row.label)).toEqual(['Πα', 'Βου,']);
    // At the base its ήχος has now, and kept as the last melody with its tempo.
    expect(clean(byId('trainer-shift-value'))).toBe('+2 μόρια');
    expect([stored()!.bpm, stored()!.scale.baseShiftMoria]).toEqual([133, 2]);

    tap('trainer-add-NI');
    tap('trainer-exercise-open-0');
    expect(page().dialog()).toEqual({ kind: 'open', name: 'Κύριε εκέκραξα' });
    expect(rows()).toHaveLength(3);
    act((p) => p.confirmDialog());
    expect(page().dialog()).toBeNull();
    expect(rows()).toHaveLength(2);
    expect(stored()!.notes).toHaveLength(2);
  });

  it('shows a list a newer app wrote as such, offers no saving, and never writes over it', async () => {
    const newer = '{"schemaVersion":2,"exercises":[]}';
    await open({ [TRAINER_EXERCISES_KEY]: newer });
    expect(clean(byId('trainer-exercises-newer'))).toBe(
      'Οι ασκήσεις σου γράφτηκαν από νεότερη έκδοση της εφαρμογής. Ενημέρωσέ την για να τις δεις· εδώ δεν αλλάζουν.',
    );
    expect(root().querySelector('[data-testid="trainer-save-as"]')).toBeNull();
    tap('trainer-add-NI');
    act((p) => p.requestSave());
    expect(page().dialog()).toBeNull();
    expect(store.data[TRAINER_EXERCISES_KEY]).toBe(newer);
  });

  it('with the store unreadable, keeps an exercise saved here to itself', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const kept = exercisesText('Κύριε εκέκραξα');
    let reads = 0;
    await open({ [TRAINER_EXERCISES_KEY]: kept }, 'el', (s) => {
      s.get = () => {
        reads++;
        return Promise.reject(new Error('unreadable'));
      };
    });
    tap('trainer-add-NI');
    tap('trainer-save-as');
    page().draft.set('Νέα');
    act((p) => p.confirmDialog());
    expect(page().dialog()).toBeNull();
    expect(shownNames()).toEqual(['Νέα']);
    expect(store.data[TRAINER_EXERCISES_KEY]).toBe(kept);
    // Nor does it read the bases again on coming back, as nothing it read stands to be refreshed.
    const before = reads;
    page().ionViewWillEnter();
    await new Promise((resolve) => setTimeout(resolve));
    expect(reads).toBe(before);
    expect(store.sets).toBe(0);
  });

  it('the card closes its menu on a pick, and moves the base by whole μόρια within ±36', async () => {
    await open();
    const card = fixture.debugElement.query(By.directive(TrainerScaleCardComponent))
      .componentInstance as TrainerScaleCardComponent;
    card.pickerOpen.set(true);
    card.pick(modeOf('second'));
    fixture.detectChanges();
    expect(card.pickerOpen()).toBe(false);
    expect(page().scale().mode?.key).toBe('second');

    // What the card sends: the page would swallow an error a wrong value made, and drop an unchanged one itself.
    const sent: number[] = [];
    card.shifted.subscribe((moria) => sent.push(moria));
    const move = (value: number): void => {
      card.move(value);
      fixture.detectChanges();
    };
    move(6.6);
    expect(page().scale().baseShiftMoria).toBe(7);
    move(-50);
    move(Number.NaN);
    move(-36.2);
    expect(sent).toEqual([7, -36]);
    expect(page().scale().baseShiftMoria).toBe(-36);

    card.pickerOpen.set(true);
    card.pick(null);
    expect([card.pickerOpen(), page().scale().mode]).toEqual([false, null]);
  });

  it('keeps drawing a dialog while it closes, and says why a name is refused', async () => {
    await open({ [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα') });
    const card = fixture.debugElement.query(By.directive(TrainerExercisesCardComponent))
      .componentInstance as TrainerExercisesCardComponent;
    expect(card.shownDialog()).toBeNull();
    act((p) => p.requestDelete('Κύριε εκέκραξα'));
    // Drawn, as the open modal draws it.
    expect(card.shownDialog()).toEqual({ kind: 'delete', name: 'Κύριε εκέκραξα' });
    act((p) => p.dismissDialog());
    expect(card.shownDialog()).toEqual({ kind: 'delete', name: 'Κύριε εκέκραξα' });

    const said = (error: Parameters<typeof card.errorKey>[0]): string | null => {
      const reason = card.errorKey(error);
      return reason === null ? null : TestBed.inject(TranslocoService).translate(reason.key, { args: reason.args });
    };
    expect([null, 'NameBlank', 'NameTooLong', 'NameTaken', 'Full', 'NewerFormat'].map((e) => said(e as never))).toEqual(
      [
        null,
        'Γράψε ένα όνομα.',
        'Έως 40 χαρακτήρες.',
        'Υπάρχει ήδη άσκηση με αυτό το όνομα.',
        'Έχεις ήδη 50 ασκήσεις· σβήσε μία για να αποθηκεύσεις άλλη.',
        'Οι ασκήσεις σου γράφτηκαν από νεότερη έκδοση της εφαρμογής. Ενημέρωσέ την για να τις δεις· εδώ δεν αλλάζουν.',
      ],
    );
  });

  describe('playing (the native Mode 1, `MelodySequencePlayer`)', () => {
    const [A, B] = MELODY_VOICES;
    const TRANSPORT = ['trainer-play', 'trainer-stop', 'trainer-clear'];

    /** The fake clock moved on [millis], then the page drawn again. */
    async function wait(millis: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(millis);
      fixture.detectChanges();
    }

    /** What the learner sees of the playback: the lit rows, the «Παίζει» chip, and which buttons are on. */
    function playback(): { lit: string[]; chip: string | null; on: string[] } {
      const chip = root().querySelector('[data-testid="trainer-now-playing"]');
      return {
        lit: [...root().querySelectorAll('.note--active')].map((row) => row.getAttribute('data-testid')!),
        chip: chip === null ? null : clean(chip),
        on: TRANSPORT.filter((id) => !byId(id).disabled),
      };
    }

    const IDLE = { lit: [], chip: null, on: ['trainer-play', 'trainer-clear'] };
    const noteName = (index: number): string | null =>
      root().querySelector(`[data-testid="trainer-note-${index}"] .note__text`)!.getAttribute('aria-label');
    const starts = (): string[] => engine.calls.filter((call) => call.includes(' start '));
    const slider = (id: string): { disabled: boolean; value: unknown } =>
      root().querySelector(`[data-testid="${id}"]`) as unknown as { disabled: boolean; value: unknown };

    it('plays the melody at its tempo, each note lit and named as it sounds, then is as it was, writing nothing', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      expect(TRANSPORT.map((id) => clean(byId(id)))).toEqual(['Αναπαραγωγή', 'Διακοπή', 'Καθαρισμός']);
      expect(playback()).toEqual(IDLE);

      tap('trainer-play');
      await wait(1);
      expect(playback()).toEqual({ lit: ['trainer-note-0'], chip: 'Παίζει: Νη', on: ['trainer-stop'] });
      expect(noteName(0)).toBe('Φθόγγος 1: Νη, 1 χρόνοι, Τώρα');
      expect(noteName(1)).toBe('Φθόγγος 2: Πα, 1 χρόνοι');

      await wait(1000);
      expect(playback()).toEqual({ lit: ['trainer-note-1'], chip: 'Παίζει: Πα', on: ['trainer-stop'] });
      expect(noteName(0)).toBe('Φθόγγος 1: Νη, 1 χρόνοι');

      await wait(1000);
      expect(playback()).toEqual(IDLE);
      const pa = TrainerScale.DIATONIC.frequencyHz(trainerNote('PA', 0)).toFixed(2);
      expect(engine.calls.slice(2)).toEqual([
        `0 start ${A} 220.00 SOFT`,
        `0 stop ${B}`,
        `1000 start ${B} ${pa} SOFT`,
        `1000 stop ${A}`,
        `2000 stop ${A}`,
        `2000 stop ${B}`,
      ]);
      expect(store.sets).toBe(0);
    });

    it('plays on the ήχος picked, at its base', async () => {
      const first = new TrainerScale(modeOf('first'), 4, 0);
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI'], first), [baseShiftKey('first')]: '4' });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-play');
      await wait(1);
      const ni = first.frequencyHz(trainerNote('NI', 0));
      expect(ni).not.toBeCloseTo(220);
      expect(starts()).toEqual([`0 start ${A} ${ni.toFixed(2)} SOFT`]);
    });

    it('moves the tempo from 30 to 240, a whole χρόνος a minute, keeps it with the melody, and plays at it', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      const card = fixture.debugElement.query(By.directive(TrainerTempoCardComponent))
        .componentInstance as TrainerTempoCardComponent;
      const move = (value: unknown): void => {
        card.move(value);
        fixture.detectChanges();
      };
      const emitted: number[] = [];
      card.changed.subscribe((bpm) => emitted.push(bpm));
      expect(clean(byId('trainer-tempo-value'))).toBe('60 χρόνοι/λεπτό');
      expect(slider('trainer-tempo-slider').value).toBe(60);

      move(120.4);
      expect([clean(byId('trainer-tempo-value')), slider('trainer-tempo-slider').value]).toEqual([
        '120 χρόνοι/λεπτό',
        120,
      ]);
      expect(stored()!.bpm).toBe(120);
      move(10);
      expect(stored()!.bpm).toBe(30);
      move(1000);
      expect(stored()!.bpm).toBe(240);
      // Nothing that is not a tempo, or the tempo it has, is kept.
      const sets = store.sets;
      move('fast');
      move(240);
      act((p) => p.changeTempo(Number.NaN));
      act((p) => p.changeTempo(240.2));
      expect([page().bpm(), store.sets]).toEqual([240, sets]);
      // The card says only whole tempos within 30 … 240 that are new, and the page keeps only such, each on its own.
      expect(emitted).toEqual([120, 30, 240]);
      act((p) => p.changeTempo(100.6));
      expect([page().bpm(), stored()!.bpm]).toEqual([101, 101]);
      // Before the slider is drawn again, which would hold its own bounds on it.
      page().changeTempo(1000);
      expect([page().bpm(), stored()!.bpm]).toEqual([240, 240]);
      page().changeTempo(10);
      expect([page().bpm(), stored()!.bpm]).toEqual([30, 30]);
      fixture.detectChanges();

      move(120);
      vi.useFakeTimers({ now: 0 });
      tap('trainer-play');
      await wait(1);
      await wait(500);
      expect(starts().map((call) => call.split(' ')[0])).toEqual(['0', '500']);
      await wait(500);
      expect(playback()).toEqual(IDLE);
    });

    it('while it plays nothing changes: every control is off and does nothing; «Διακοπή» is silence at once', async () => {
      const first = new TrainerScale(modeOf('first'), 2, 0);
      await open({
        [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA'], first),
        [baseShiftKey('first')]: '2',
        [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα'),
      });
      vi.useFakeTimers({ now: 0 });
      const controls = [
        'trainer-add-NI',
        'trainer-octave-up',
        'trainer-octave-down',
        'trainer-remove-0',
        'trainer-shorter-0',
        'trainer-longer-0',
        'trainer-gorgo-1',
        'trainer-save-as',
        'trainer-exercise-open-0',
        'trainer-exercise-rename-0',
        'trainer-exercise-delete-0',
        'trainer-scale-picker',
        'trainer-shift-reset',
      ];
      const sliders = ['trainer-shift-slider', 'trainer-tempo-slider'];
      const off = (): string[] => [
        ...controls.filter((id) => byId(id).disabled),
        ...sliders.filter((id) => slider(id).disabled),
      ];
      expect(off()).toEqual([]);

      tap('trainer-play');
      await wait(1);
      expect(off()).toEqual([...controls, ...sliders]);
      expect(playback().on).toEqual(['trainer-stop']);

      // Asked directly, each does nothing.
      const state = (): unknown[] => [
        page().notes(),
        page().octave(),
        page().bpm(),
        page().scale(),
        page().exercises(),
        page().dialog(),
        store.sets,
      ];
      const before = state();
      const calls = engine.calls.length;
      act((p) => {
        p.add('KE');
        p.changeOctave(1);
        p.changeLength(0, true);
        p.toggleGorgo(1);
        p.remove(0);
        p.pickScale(null);
        p.moveShift(5);
        p.changeTempo(200);
        p.clear();
        p.requestSave();
        p.requestOpen('Κύριε εκέκραξα');
        p.requestRename('Κύριε εκέκραξα');
        p.requestDelete('Κύριε εκέκραξα');
        p.play();
      });
      expect(state()).toEqual(before);
      // Not even «Αναπαραγωγή» starts it again.
      expect(engine.calls.length).toBe(calls);
      expect(starts().length).toBe(1);

      tap('trainer-stop');
      expect(engine.calls.slice(-2)).toEqual([`1 stop ${A}`, `1 stop ${B}`]);
      expect(playback()).toEqual(IDLE);
      expect(off()).toEqual([]);
      await wait(5000);
      expect(starts().length).toBe(1);
      expect(page().notes()).toBe(before[0]);
    });

    it('confirms no dialog while it plays', async () => {
      await open({
        [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']),
        [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα'),
      });
      vi.useFakeTimers({ now: 0 });
      act((p) => p.requestDelete('Κύριε εκέκραξα'));
      act((p) => p.play());
      act((p) => p.confirmDialog());
      expect(savedNames()).toEqual(['Κύριε εκέκραξα']);
      expect(
        page()
          .exercises()
          .exercises.map((e) => e.name),
      ).toEqual(['Κύριε εκέκραξα']);
    });

    it('«Καθαρισμός» takes every note at once and keeps the empty melody; with no notes, Play and Clear are off', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(90, ['NI', 'PA']) });
      tap('trainer-clear');
      expect(rows()).toEqual([]);
      expect(stored()!.notes).toEqual([]);
      expect(stored()!.bpm).toBe(90);
      expect(playback()).toEqual({ lit: [], chip: null, on: [] });
      const sets = store.sets;
      act((p) => {
        p.clear();
        p.play();
      });
      expect([store.sets, page().playing(), engine.calls]).toEqual([sets, false, []]);
    });

    it('stops when the page is left, or the app goes to the background, and only then', async () => {
      const added = vi.spyOn(document, 'addEventListener');
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      const visibility = vi.spyOn(document, 'visibilityState', 'get');
      const show = async (state: DocumentVisibilityState): Promise<void> => {
        visibility.mockReturnValue(state);
        document.dispatchEvent(new Event('visibilitychange'));
        await wait(1);
      };

      tap('trainer-play');
      await show('visible');
      expect(playback().lit).toEqual(['trainer-note-0']);
      await show('hidden');
      expect(playback()).toEqual(IDLE);
      await wait(5000);
      expect(starts().length).toBe(1);

      tap('trainer-play');
      await wait(1);
      page().ionViewWillLeave();
      fixture.detectChanges();
      expect(playback()).toEqual(IDLE);

      tap('trainer-play');
      await wait(1);
      const listener = added.mock.calls.find(([type]) => type === 'visibilitychange')![1];
      const removed = vi.spyOn(document, 'removeEventListener');
      const calls = engine.calls.length;
      fixture.destroy();
      expect(engine.calls.slice(calls)).toEqual([`${Date.now()} stop ${A}`, `${Date.now()} stop ${B}`]);
      expect(removed).toHaveBeenCalledWith('visibilitychange', listener);
    });

    it('back in front while it plays, keeps the global shift it plays at, as the native onStart', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-play');
      await wait(1);
      store.data[GLOBAL_BASE_SHIFT_KEY] = '4';
      page().ionViewWillEnter();
      await wait(1);
      expect(page().scale().globalShiftMoria).toBe(0);
      tap('trainer-stop');
      page().ionViewWillEnter();
      await wait(1);
      expect(page().scale().globalShiftMoria).toBe(4);
    });

    it('without audio, ends at once and stays as it was', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
      vi.useFakeTimers({ now: 0 });
      engine.starting = Promise.reject(new Error('no audio'));
      tap('trainer-play');
      await wait(1);
      expect(playback()).toEqual(IDLE);
      expect(starts()).toEqual([]);
    });
  });

  it('has every icon it draws', () => {
    const drawn = ['md-add', 'md-bolt', 'md-close', 'md-keyboard-arrow-down', 'md-keyboard-arrow-up'];
    for (const name of [...drawn, 'md-save', 'md-folder-open', 'md-edit', 'md-delete']) {
      expect(MATERIAL_ICONS[name]).toMatch(/^data:image\/svg\+xml;utf8,<svg .*<path d='[^']+'\/><\/svg>$/);
    }
    for (const name of [
      'md-play-arrow',
      'md-stop',
      'md-delete-sweep',
      'md-remove',
      'md-speed',
      'md-music-note',
      'md-graphic-eq',
      'md-arrow-drop-down',
      'md-restore',
    ]) {
      expect(MATERIAL_ICONS[name]).toBeDefined();
    }
  });
});
