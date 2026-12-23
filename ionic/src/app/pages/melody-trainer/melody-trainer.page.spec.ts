import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { AudioPocEngine } from '../../audio/audio-poc-engine';
import type { PitchEvent } from '../../audio/worklet-messages';
import { provideAppTransloco } from '../../i18n/transloco';
import { heldIson, isonBase } from '../../logic/modes/ison-drone';
import { misfitOnPlagalSecond } from '../../logic/modes/misfit-scale.testing';
import { modeOf } from '../../logic/music/mode';
import { modeNameKey } from '../../logic/music/mode-resources';
import { Phthong, type PhthongName } from '../../logic/music/phthong';
import { ExerciseBook } from '../../logic/trainer/exercise-book';
import { singAlongIsonFrequencyHz, singAlongVolumes } from '../../logic/trainer/sing-along';
import { decodeMelodyString, encodeMelodyString, trainerMelody } from '../../logic/trainer/trainer-melody';
import { noteHasGorgo, trainerNote } from '../../logic/trainer/trainer-note';
import { TrainerScale } from '../../logic/trainer/trainer-scale';
import { EightModesPrefs, GLOBAL_BASE_SHIFT_KEY, baseShiftKey } from '../../modes/eight-modes-prefs';
import type { KeyValueStore } from '../../settings/app-language';
import { MATERIAL_ICONS } from '../../theme/material-icons';
import { MELODY_VOICES, MelodyTrainerPlayer, SING_ALONG_ISON_VOICE } from '../../trainer/melody-trainer-player';
import {
  TRAINER_CHROA_KEY,
  TRAINER_EXERCISES_KEY,
  TRAINER_LAST_MELODY_KEY,
  TrainerPrefs,
} from '../../trainer/trainer-prefs';

import { MelodyTrainerPage } from './melody-trainer.page';
import { TrainerExercisesCardComponent } from './trainer-exercises-card.component';
import { TrainerScaleCardComponent } from './trainer-scale-card.component';
import { TrainerSingAlongCardComponent } from './trainer-sing-along-card.component';
import { TrainerSyllableDialogComponent } from './trainer-syllable-dialog.component';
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

/** The audio engine: its calls in order, with the fake clock's time; a level only where one is given. */
class FakeEngine {
  readonly calls: string[] = [];
  starting: Promise<AudioContext> = Promise.resolve({} as AudioContext);
  readonly ctx = { currentTime: 0 } as AudioContext;
  ensureStarted(): Promise<AudioContext> {
    return this.starting;
  }
  startTone(id: string, frequency: number, timbre: string, volume?: number): number {
    const level = volume === undefined ? '' : ` ${volume.toFixed(2)}`;
    this.calls.push(`${Date.now()} start ${id} ${frequency.toFixed(2)} ${timbre}${level}`);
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
  // The microphone of «Εξάσκηση με τη φωνή»: how often it opened and closed, and its reader's listeners.
  micOpens = 0;
  micStops = 0;
  opening: () => Promise<void> = () => Promise.resolve();
  readonly pitchListeners = new Set<(event: PitchEvent) => void>();
  readonly lostListeners = new Set<() => void>();
  startMic(): Promise<void> {
    this.micOpens++;
    return this.opening();
  }
  stopMic(): void {
    this.micStops++;
  }
  onPitch(listener: (event: PitchEvent) => void): () => void {
    this.pitchListeners.add(listener);
    return () => this.pitchListeners.delete(listener);
  }
  onMicLost(listener: () => void): () => void {
    this.lostListeners.add(listener);
    return () => this.lostListeners.delete(listener);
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
    expect(label('trainer-syllable-0')).toBe('Συλλαβή του φθόγγου 1');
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

  describe('the χρόα of the whole melody (ClickUp 1amndjnu39n)', () => {
    const onFirst = encodeMelodyString(trainerMelody([trainerNote('GA')], 100, new TrainerScale(modeOf('first'))));
    const pressed = (id: string) => byId(id).getAttribute('aria-pressed');

    it('offers none on «Διατονικός», and «Καμία» and the three χρόες on a ήχος', async () => {
      await open();
      expect(root().querySelector('[data-testid="trainer-chroai"]')).toBeNull();
      act((p) => p.pickChroa('KLITON'));
      expect(page().scale().chroa).toBeNull();

      act((p) => p.pickScale(modeOf('first')));
      expect(clean(byId('trainer-chroai'))).toBe('Καμία 𝃈 Ζυγός 𝃉 Κλιτόν 𝃊 Σπάθη');
      expect(pressed('trainer-chroa-none')).toBe('true');
      expect(text()).toContain('Όλη η μελωδία παίζεται και ακούγεται με αυτή τη χρόα.');
    });

    it('plays and listens with the χρόα chosen, and keeps it apart from the melody, with its ήχος', async () => {
      await open();
      act((p) => p.pickScale(modeOf('first')));
      act((p) => p.add('GA'));
      tap('trainer-chroa-KLITON');
      expect(pressed('trainer-chroa-KLITON')).toBe('true');
      expect(pressed('trainer-chroa-none')).toBe('false');
      expect(
        page()
          .scale()
          .equals(new TrainerScale(modeOf('first'), 0, 0, 'KLITON')),
      ).toBe(true);
      expect(store.data[TRAINER_CHROA_KEY]).toBe('first:KLITON');
      // The melody's stored form, which travels in the learning-data file, has no χρόα.
      expect(store.data[TRAINER_LAST_MELODY_KEY]).not.toContain('KLITON');
      expect(stored()!.scale.chroa).toBeNull();

      // The same ήχος picked again keeps it; another starts without one.
      act((p) => p.pickScale(modeOf('first')));
      expect(page().scale().chroa).toBe('KLITON');
      act((p) => p.pickScale(modeOf('second')));
      expect(page().scale().chroa).toBeNull();
      expect(store.data[TRAINER_CHROA_KEY]).toBe('');
    });

    it('opens with no χρόα when it cannot be read, and still keeps what changes', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: onFirst }, 'el', (s) => {
        const get = s.get.bind(s);
        s.get = (options) =>
          options.key === TRAINER_CHROA_KEY ? Promise.reject(new Error('unreadable')) : get(options);
      });
      expect(page().scale().mode?.key).toBe('first');
      expect(page().scale().chroa).toBeNull();
      act((p) => p.add('PA'));
      expect(stored()!.notes.map((note) => note.phthong)).toEqual(['GA', 'PA']);
      tap('trainer-chroa-KLITON');
      expect(store.data[TRAINER_CHROA_KEY]).toBe('first:KLITON');
    });

    it('takes off the greens heard on the old scale when the χρόα changes', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: onFirst });
      page().matched.set(new Set([0]));
      tap('trainer-chroa-KLITON');
      expect(page().matched().size).toBe(0);
    });

    it('«Καμία» takes the χρόα off', async () => {
      await open();
      act((p) => p.pickScale(modeOf('first')));
      tap('trainer-chroa-ZYGOS');
      tap('trainer-chroa-none');
      expect(page().scale().chroa).toBeNull();
      expect(store.data[TRAINER_CHROA_KEY]).toBe('');
    });

    it('brings the χρόα back with the melody of its ήχος, and not for another ήχος, writing nothing', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: onFirst, [TRAINER_CHROA_KEY]: 'first:KLITON' });
      expect(page().scale().chroa).toBe('KLITON');
      expect(pressed('trainer-chroa-KLITON')).toBe('true');
      expect(store.sets).toBe(0);

      fixture.destroy();
      TestBed.resetTestingModule();
      await open({ [TRAINER_LAST_MELODY_KEY]: onFirst, [TRAINER_CHROA_KEY]: 'second:KLITON' });
      expect(page().scale().chroa).toBeNull();

      fixture.destroy();
      TestBed.resetTestingModule();
      await open({ [TRAINER_LAST_MELODY_KEY]: onFirst, [TRAINER_CHROA_KEY]: 'first:BROKEN' });
      expect(page().scale().chroa).toBeNull();
    });

    it('shows a χρόα that does not fit the ήχος disabled, with the reason, and never takes it there', async () => {
      onTestFinished(misfitOnPlagalSecond());
      await open();
      act((p) => p.pickScale(modeOf('plagal_second')));
      expect(byId('trainer-chroa-SPATHI').disabled).toBe(true);
      expect(byId('trainer-chroa-SPATHI').getAttribute('aria-describedby')).toBe('trainer-chroa-misfit-SPATHI');
      expect(byId('trainer-chroa-misfit').id).toBe('trainer-chroa-misfit-SPATHI');
      act((p) => p.pickChroa('SPATHI'));
      expect(page().scale().chroa).toBeNull();
      expect(byId('trainer-chroa-KLITON').disabled).toBe(false);
    });

    it('opens an exercise on the same ήχος with the χρόα, and one on another ήχος without it', async () => {
      const empty = encodeMelodyString(trainerMelody([], 100, new TrainerScale(modeOf('first'))));
      const book = `{"schemaVersion":1,"exercises":[{"name":"Α΄","savedAt":2,"melody":${onFirst}},{"name":"Β΄","savedAt":1,"melody":${NATIVE_TEXT}}]}`;
      await open({
        [TRAINER_LAST_MELODY_KEY]: empty,
        [TRAINER_CHROA_KEY]: 'first:KLITON',
        [TRAINER_EXERCISES_KEY]: book,
      });
      act((p) => p.requestOpen('Α΄'));
      expect(page().scale().mode?.key).toBe('first');
      expect(page().scale().chroa).toBe('KLITON');

      act((p) => p.requestOpen('Β΄'));
      act((p) => p.confirmDialog());
      expect(page().scale().mode?.key).toBe('second');
      expect(page().scale().chroa).toBeNull();
      expect(store.data[TRAINER_CHROA_KEY]).toBe('');
    });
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

    it('plays with the χρόα of the melody (ClickUp 1amndjnu39n)', async () => {
      const first = new TrainerScale(modeOf('first'));
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['GA'], first), [TRAINER_CHROA_KEY]: 'first:KLITON' });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-play');
      await wait(1);
      const ga = first.withChroa('KLITON').frequencyHz(trainerNote('GA', 0));
      expect(ga / first.frequencyHz(trainerNote('GA', 0))).toBeCloseTo(2 ** (8 / 72), 9);
      expect(starts()).toEqual([`0 start ${A} ${ga.toFixed(2)} SOFT`]);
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
        'trainer-syllable-0',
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
      expect(byId('trainer-sing-along').disabled).toBe(true);

      // Asked directly, each does nothing.
      const state = (): unknown[] => [
        page().notes(),
        page().octave(),
        page().bpm(),
        page().scale(),
        page().exercises(),
        page().dialog(),
        page().syllableDialog(),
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
        p.requestSyllable(0);
        p.saveSyllable({ index: 0, text: 'Κύ' });
        p.play();
        p.startSingAlong();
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

  describe('«Ψάλλε μαζί» (the native SingAlong) and the syllables', () => {
    const [A, B] = MELODY_VOICES;
    const ISON = SING_ALONG_ISON_VOICE;

    async function wait(millis: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(millis);
      fixture.detectChanges();
    }

    const shown = (id: string): string | null => {
      const element = root().querySelector(`[data-testid="${id}"]`);
      return element === null ? null : clean(element);
    };

    /** What the learner sees of the card: its button, the ison, the lit note, the round and the volumes. */
    function sing(): {
      button: string | null;
      on: boolean;
      ison: string | null;
      now: string | null;
      round: string | null;
    } {
      return {
        button: shown('trainer-sing-along'),
        on: !byId('trainer-sing-along').disabled,
        ison: shown('trainer-sing-along-ison'),
        now: shown('trainer-sing-along-now'),
        round: shown('trainer-sing-along-round'),
      };
    }

    const lit = (): string[] =>
      [...root().querySelectorAll('.note--active')].map((row) => row.getAttribute('data-testid')!);
    const volumes = (): string[] => [...root().querySelectorAll('.volume__value')].map(clean);
    const card = (): TrainerSingAlongCardComponent =>
      fixture.debugElement.query(By.directive(TrainerSingAlongCardComponent)).componentInstance;
    const dialogCard = (): TrainerSyllableDialogComponent =>
      fixture.debugElement.query(By.directive(TrainerSyllableDialogComponent)).componentInstance;
    const IDLE = { button: 'Ψάλλε μαζί', on: true, ison: 'Ίσο: Νη', now: null, round: null };

    it('loops the line until «Στάση»: the ison under it, the guide full, half, then silent, the note lit', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      expect(sing()).toEqual(IDLE);

      tap('trainer-sing-along');
      await wait(1);
      expect(sing()).toEqual({ button: 'Στάση', on: true, ison: 'Ίσο: Νη', now: 'Νη', round: 'Γύρος 1 · οδηγός 100%' });
      expect(lit()).toEqual(['trainer-note-0']);
      expect(shown('trainer-now-playing')).toBe('Παίζει: Νη');
      expect(engine.calls.slice(2, 5)).toEqual([
        `0 start ${ISON} 220.00 CLEAN 0.60`,
        '0 click downbeat 0.10',
        `0 start ${A} 220.00 SOFT 1.00`,
      ]);

      await wait(1000);
      expect([sing().now, sing().round, lit()]).toEqual(['Πα', 'Γύρος 1 · οδηγός 100%', ['trainer-note-1']]);
      await wait(1000);
      expect([sing().now, sing().round]).toEqual(['Νη', 'Γύρος 2 · οδηγός 50%']);
      await wait(2000);
      expect(sing().round).toBe('Γύρος 3 · ο οδηγός σιωπά, ψάλλε μόνος');
      await wait(10000);
      expect(sing().round).toBe('Γύρος 8 · ο οδηγός σιωπά, ψάλλε μόνος');

      const calls = engine.calls.length;
      tap('trainer-sing-along');
      expect(engine.calls.slice(calls)).toEqual([`14001 stop ${A}`, `14001 stop ${B}`, `14001 stop ${ISON}`]);
      expect(sing()).toEqual(IDLE);
      expect([lit(), shown('trainer-now-playing')]).toEqual([[], null]);
      await wait(10000);
      expect(engine.calls.length).toBe(calls + 3);
      expect(store.sets).toBe(0);
    });

    it('while it loops nothing else changes, as the native isBusy, and it cannot start twice', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      const controls = ['trainer-play', 'trainer-stop', 'trainer-clear', 'trainer-add-NI', 'trainer-syllable-0'];
      tap('trainer-sing-along');
      await wait(1);
      expect(controls.filter((id) => !byId(id).disabled)).toEqual([]);
      const before = [page().notes(), page().bpm(), page().syllableDialog()];
      const calls = engine.calls.length;
      act((p) => {
        p.startSingAlong();
        p.play();
        p.add('KE');
        p.requestSyllable(0);
      });
      expect([page().notes(), page().bpm(), page().syllableDialog()]).toEqual(before);
      expect(engine.calls.length).toBe(calls);
      // «Διακοπή» belongs to «Αναπαραγωγή», and does not stop the loop.
      act((p) => p.stop());
      expect(page().singing()).toBe(true);
      tap('trainer-sing-along');
      expect(controls.filter((id) => byId(id).disabled)).toEqual(['trainer-stop']);
    });

    it('has nothing to loop without notes, and without audio is as it was at once', async () => {
      await open();
      vi.useFakeTimers({ now: 0 });
      expect(sing()).toEqual({ ...IDLE, on: false });
      act((p) => p.startSingAlong());
      expect(page().singing()).toBe(false);

      tap('trainer-add-NI');
      engine.starting = Promise.reject(new Error('no audio'));
      tap('trainer-sing-along');
      await wait(1);
      expect(sing()).toEqual(IDLE);
      expect(engine.calls.filter((call) => / (start|click) /.test(call))).toEqual([]);
    });

    it('on a ήχος, holds its base at the pitch the «8 Ήχοι» ison holds, with the base and the voice’s shifts', async () => {
      const first = new TrainerScale(modeOf('first'), 4, 2);
      await open({
        [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI'], first),
        [baseShiftKey('first')]: '4',
        [GLOBAL_BASE_SHIFT_KEY]: '2',
      });
      vi.useFakeTimers({ now: 0 });
      const base = isonBase(modeOf('first'));
      expect(sing().ison).toBe(`Ίσο: ${base.label}`);
      tap('trainer-sing-along');
      await wait(1);
      const hz = heldIson({ mode: modeOf('first'), baseShiftMoria: first.ladderShiftMoria })!.frequencyHz;
      expect(engine.calls.filter((call) => call.includes(ISON))).toEqual([
        `0 start ${ISON} ${hz.toFixed(2)} CLEAN 0.60`,
      ]);
    });

    it('sets the three volumes, at once while it loops, and keeps none of them', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      expect(volumes()).toEqual(['100%', '60%', '60%']);
      card().move('melody', 40.4);
      card().move('ison', 150);
      card().move('metronome', Number.NaN);
      fixture.detectChanges();
      expect(volumes()).toEqual(['40%', '100%', '60%']);
      // Moved to where it is, nothing is said.
      const said = vi.fn();
      card().volume.subscribe(said);
      card().move('ison', 100);
      expect(said).not.toHaveBeenCalled();

      tap('trainer-sing-along');
      await wait(1);
      expect(engine.calls.slice(2, 5)).toEqual([
        `0 start ${ISON} 220.00 CLEAN 1.00`,
        '0 click downbeat 0.10',
        `0 start ${A} 220.00 SOFT 0.40`,
      ]);
      const calls = engine.calls.length;
      act((p) => p.changeVolume({ sound: 'ison', percent: -5 }));
      act((p) => p.changeVolume({ sound: 'metronome', percent: 100 }));
      act((p) => p.changeVolume({ sound: 'melody', percent: Number.NaN }));
      expect(engine.calls.slice(calls)).toEqual([`1 volume ${ISON} 0.00`, `1 volume ${ISON} 0.00`]);
      expect(volumes()).toEqual(['40%', '0%', '100%']);
      await wait(1000);
      expect(engine.calls.slice(calls + 2)).toEqual([
        '1000 click beat 1.00',
        `1000 start ${B} ${TrainerScale.DIATONIC.frequencyHz(trainerNote('PA', 0)).toFixed(2)} SOFT 0.40`,
        `1000 stop ${A}`,
      ]);
      expect(store.sets).toBe(0);
    });

    it('shows the line as φθόγγοι or as syllables, even while it loops, and keeps no choice', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT });
      vi.useFakeTimers({ now: 0 });
      const chosen = (): string[] =>
        ['trainer-line-phthongs', 'trainer-line-syllables'].filter(
          (id) => byId(id).getAttribute('aria-pressed') === 'true',
        );
      expect(chosen()).toEqual(['trainer-line-phthongs']);
      expect(rows().map((row) => [row.label, row.detail])).toEqual([
        ['Πα', '0,5 χρ. · Κύ'],
        ['Βου,', '1,5 χρ. · ρι'],
      ]);

      tap('trainer-line-syllables');
      expect(chosen()).toEqual(['trainer-line-syllables']);
      expect(rows().map((row) => [row.label, row.detail])).toEqual([
        ['Κύ', '0,5 χρ. · Πα'],
        ['ρι', '1,5 χρ. · Βου,'],
      ]);
      // A screen reader still hears the φθόγγος and its syllable.
      expect(root().querySelector('[data-testid="trainer-note-0"] .note__text')!.getAttribute('aria-label')).toBe(
        'Φθόγγος 1: Πα, συλλαβή «Κύ», 0,5 χρόνοι',
      );
      expect(shown('trainer-no-syllables')).toBeNull();

      tap('trainer-sing-along');
      await wait(1);
      expect([sing().now, shown('trainer-now-playing')]).toEqual(['Κύ', 'Παίζει: Κύ']);
      tap('trainer-line-phthongs');
      expect([sing().now, shown('trainer-now-playing')]).toEqual(['Πα', 'Παίζει: Πα']);
      expect(page().singing()).toBe(true);
      expect(store.sets).toBe(0);
    });

    it('with no syllable yet, says how to add one, and a note without one keeps its φθόγγος', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      tap('trainer-line-syllables');
      expect(shown('trainer-no-syllables')).toBe(
        'Δεν έχεις γράψει συλλαβές ακόμα: πάτησε «Συλλαβή» σε έναν φθόγγο της σειράς σου.',
      );
      expect(rows().map((row) => [row.label, row.detail])).toEqual([
        ['Νη', '1 χρ.'],
        ['Πα', '1 χρ.'],
      ]);
      act((p) => p.saveSyllable({ index: 1, text: 'Κύ' }));
      expect(shown('trainer-no-syllables')).toBeNull();
      expect(rows().map((row) => [row.label, row.detail])).toEqual([
        ['Νη', '1 χρ.'],
        ['Κύ', '1 χρ. · Πα'],
      ]);
    });

    it('types a note’s syllable in its dialog, cleaned and kept with the melody; «Αφαίρεση» takes it off', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      tap('trainer-syllable-1');
      expect(page().syllableDialog()).toEqual({ index: 1, phthongLabel: 'Πα', syllable: '' });
      expect([dialogCard().shown(), dialogCard().text()]).toEqual([page().syllableDialog(), '']);

      act((p) => p.saveSyllable({ index: 1, text: '  Κύ\n  ρι-\t ε λέη σον ' }));
      expect(page().syllableDialog()).toBeNull();
      expect(stored()!.notes.map((note) => note.syllable)).toEqual([null, 'Κύ ρι- ε λέη']);
      expect(rows()[1].detail).toBe('1 χρ. · Κύ ρι- ε λέη');

      // Opened again, the field holds the note's syllable, whatever an earlier dialog left in it.
      dialogCard().text.set('left over');
      tap('trainer-syllable-1');
      expect([page().syllableDialog()!.syllable, dialogCard().text()]).toEqual(['Κύ ρι- ε λέη', 'Κύ ρι- ε λέη']);
      act((p) => p.dismissSyllable());
      expect(page().syllableDialog()).toBeNull();
      // Drawn while it closes.
      expect(dialogCard().shown()).toEqual({ index: 1, phthongLabel: 'Πα', syllable: 'Κύ ρι- ε λέη' });

      tap('trainer-syllable-1');
      act((p) => p.saveSyllable({ index: 1, text: '' }));
      expect(stored()!.notes.map((note) => note.syllable)).toEqual([null, null]);
      expect(rows()[1].detail).toBe('1 χρ.');

      const sets = store.sets;
      act((p) => {
        p.requestSyllable(2);
        p.requestSyllable(-1);
        p.saveSyllable({ index: 5, text: 'Κύ' });
      });
      expect([page().syllableDialog(), store.sets]).toEqual([null, sets]);
    });

    it('stops when the page is left, or the app goes to the background, ison and all', async () => {
      const added = vi.spyOn(document, 'addEventListener');
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      const visibility = vi.spyOn(document, 'visibilityState', 'get');

      tap('trainer-sing-along');
      await wait(1);
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      expect(page().singing()).toBe(true);
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(1);
      expect(sing()).toEqual(IDLE);
      expect(engine.calls.slice(-1)).toEqual([`1 stop ${ISON}`]);

      tap('trainer-sing-along');
      await wait(1);
      page().ionViewWillLeave();
      fixture.detectChanges();
      expect(sing()).toEqual(IDLE);

      tap('trainer-sing-along');
      await wait(1);
      const listener = added.mock.calls.find(([type]) => type === 'visibilitychange')![1];
      const removed = vi.spyOn(document, 'removeEventListener');
      const calls = engine.calls.length;
      fixture.destroy();
      const now = Date.now();
      expect(engine.calls.slice(calls)).toEqual([`${now} stop ${A}`, `${now} stop ${B}`, `${now} stop ${ISON}`]);
      expect(removed).toHaveBeenCalledWith('visibilitychange', listener);
    });

    it('keeps the screen on while it loops, where the WebView can', async () => {
      const release = vi.fn(() => Promise.resolve());
      let grant!: () => void;
      const request = vi.fn(
        () => new Promise<{ release: () => Promise<void> }>((resolve) => (grant = () => resolve({ release }))),
      );
      Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
      try {
        await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
        vi.useFakeTimers({ now: 0 });
        tap('trainer-sing-along');
        grant();
        await wait(1);
        expect([request.mock.calls.length, release.mock.calls.length]).toEqual([1, 0]);
        tap('trainer-sing-along');
        expect(release).toHaveBeenCalledTimes(1);

        // Stopped before the screen lock came: it goes as soon as it comes.
        tap('trainer-sing-along');
        tap('trainer-sing-along');
        grant();
        await wait(1);
        expect(release).toHaveBeenCalledTimes(2);
      } finally {
        delete (navigator as { wakeLock?: unknown }).wakeLock;
      }
    });

    it('starts a loop at the page’s volumes, whatever the shared player kept from before', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      TestBed.inject(MelodyTrainerPlayer).setVolumes(singAlongVolumes(0.2, 1, 0));
      tap('trainer-sing-along');
      await wait(1);
      expect(engine.calls.slice(2, 5)).toEqual([
        `0 start ${ISON} 220.00 CLEAN 0.60`,
        '0 click downbeat 0.10',
        `0 start ${A} 220.00 SOFT 1.00`,
      ]);
    });

    it('shows a loop started again at its first round at once', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-sing-along');
      await wait(5000);
      tap('trainer-sing-along');
      tap('trainer-sing-along');
      expect(sing().round).toBe('Γύρος 1 · οδηγός 100%');
    });

    it('draws the chosen chip selected', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT });
      const selected = (): string[] =>
        ['trainer-line-phthongs', 'trainer-line-syllables'].filter((id) =>
          byId(id).classList.contains('chip--selected'),
        );
      expect(selected()).toEqual(['trainer-line-phthongs']);
      tap('trainer-line-syllables');
      expect(selected()).toEqual(['trainer-line-syllables']);
    });

    it('announces the round politely, as the native live region', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-sing-along');
      await wait(1);
      expect(byId('trainer-sing-along-round').parentElement!.getAttribute('aria-live')).toBe('polite');
    });

    it('stands each volume slider at its own level', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
      const at = (): unknown[] =>
        ['melody', 'ison', 'metronome'].map(
          (sound) => (byId(`trainer-volume-${sound}`) as unknown as { value: unknown }).value,
        );
      expect(at()).toEqual([100, 60, 60]);
      card().move('ison', 25);
      fixture.detectChanges();
      expect(at()).toEqual([100, 25, 60]);
    });

    it('opens no dialog for a syllable asked for no note, now or once that note exists', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      act((p) => p.requestSyllable(2));
      tap('trainer-add-KE');
      expect(page().syllableDialog()).toBeNull();
    });

    it('holds no screen lock after «Στάση», even when two came in while it looped', async () => {
      const release = vi.fn(() => Promise.resolve());
      const grants: (() => void)[] = [];
      const request = vi.fn(
        () => new Promise<{ release: () => Promise<void> }>((resolve) => grants.push(() => resolve({ release }))),
      );
      Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
      try {
        await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
        vi.useFakeTimers({ now: 0 });
        tap('trainer-sing-along');
        tap('trainer-sing-along');
        tap('trainer-sing-along');
        grants.forEach((grant) => grant());
        await wait(1);
        tap('trainer-sing-along');
        expect([request.mock.calls.length, release.mock.calls.length]).toEqual([2, 2]);
      } finally {
        delete (navigator as { wakeLock?: unknown }).wakeLock;
      }
    });
  });

  describe('«Εξάσκηση με τη φωνή» (the native Modes 2 and 3)', () => {
    /** The native engine's window: one frame each. */
    const WINDOW = 46.44;
    const MODES = ['voice', 'rhythm', 'combo'];
    const NEED_NOTES = 'Πρόσθεσε πρώτα φθόγγους για να χρησιμοποιήσεις τον φωνητικό έλεγχο.';
    const UNAVAILABLE = 'Το μικρόφωνο δεν είναι διαθέσιμο αυτή τη στιγμή.';

    async function wait(millis: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(millis);
      fixture.detectChanges();
    }

    /** A mode's switch pressed, and the microphone given its moment to answer. */
    async function flip(mode: string): Promise<void> {
      tap(`trainer-practice-switch-${mode}`);
      await wait(1);
    }

    const shown = (id: string): string | null => {
      const element = root().querySelector(`[data-testid="${id}"]`);
      return element === null ? null : clean(element);
    };

    /** What the learner sees of a mode's card. */
    function card(mode: string): { on: boolean; enabled: boolean; text: string | null; progress: string | null } {
      const toggle = byId(`trainer-practice-switch-${mode}`);
      return {
        on: toggle.getAttribute('aria-checked') === 'true',
        enabled: !toggle.disabled,
        text: shown(`trainer-practice-status-${mode}`),
        progress: shown(`trainer-practice-progress-${mode}`),
      };
    }

    const hint = (mode: string) => ({
      on: false,
      enabled: true,
      text: translate(`melody_trainer_${mode}_hint`),
      progress: null,
    });
    const greens = (): string[] =>
      [...root().querySelectorAll('.note--matched')].map((row) => row.getAttribute('data-testid')!);
    const lit = (): string[] =>
      [...root().querySelectorAll('.note--active')].map((row) => row.getAttribute('data-testid')!);

    /** Where [name] sounds on the melody's own scale, [moria] off it. */
    const hz = (name: PhthongName, moria = 0): number =>
      page().scale().frequencyHz(trainerNote(name, 0)) * 2 ** (moria / 72);

    /** The microphone hears [pitch] (null: silence) for [windows] windows from [from] ms on; returns where it stopped. */
    function hear(from: number, pitch: number | null, windows: number): number {
      for (let i = 0; i < windows; i++) {
        const contextTime = (from + i * WINDOW) / 1000;
        engine.pitchListeners.forEach((listener) =>
          listener({ type: 'pitch', contextTime, frequency: pitch ?? -1, rms: pitch === null ? 0 : 0.1 }),
        );
      }
      fixture.detectChanges();
      return from + windows * WINDOW;
    }

    const clockAt = (millis: number): void => {
      (engine.ctx as { currentTime: number }).currentTime = millis / 1000;
    };

    it('shows the three modes off, each with its hint; with no notes a switch says so and stays off', async () => {
      await open();
      vi.useFakeTimers({ now: 0 });
      expect(shown('trainer-practice')).toContain('Εξάσκηση με τη φωνή');
      expect(MODES.map(card)).toEqual(MODES.map(hint));
      expect(
        MODES.map((mode) => clean(root().querySelector(`[data-testid="trainer-practice-${mode}"] .mode__title`)!)),
      ).toEqual(['Σωστός φθόγγος', 'Σωστός χρόνος', 'Φθόγγος + Χρόνος']);
      expect(byId('trainer-practice-switch-combo').getAttribute('aria-label')).toBe('Φθόγγος + Χρόνος');

      await flip('voice');
      await flip('combo');
      expect(MODES.map(card)).toEqual([
        { ...hint('voice'), text: NEED_NOTES },
        hint('rhythm'),
        { ...hint('combo'), text: NEED_NOTES },
      ]);
      expect(engine.micOpens).toBe(0);
    });

    it('«Σωστός φθόγγος» greens each note sung in tune on the melody’s scale, in order, right or wrong, then counts', async () => {
      // The voice's global shift moves every pitch: a note is heard against where it sounds.
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'DI', 'KE']), [GLOBAL_BASE_SHIFT_KEY]: '6' });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      expect(card('voice')).toEqual({
        on: true,
        enabled: true,
        text: 'Άκουσμα… Τραγούδησε: Νη',
        progress: 'Σωστά: 0/4',
      });
      expect([card('rhythm').enabled, card('combo').enabled, engine.micOpens]).toEqual([false, false, 1]);
      expect(root().querySelector('[data-testid="trainer-practice-voice"]')!.classList).toContain('mode--on');

      let at = hear(0, hz('NI'), 2);
      expect(greens()).toEqual([]);
      at = hear(at, hz('NI'), 1);
      expect([greens(), card('voice').text, card('voice').progress]).toEqual([
        ['trainer-note-0'],
        'Άκουσμα… Τραγούδησε: Πα',
        'Σωστά: 1/4',
      ]);
      // Γα for Πα, then Δι 5 μόρια sharp: each moves the line on, neither greens.
      at = hear(at, hz('GA'), 3);
      at = hear(at, hz('DI', 5), 3);
      expect([greens(), card('voice').text]).toEqual([['trainer-note-0'], 'Άκουσμα… Τραγούδησε: Κε']);
      expect(lit()).toEqual([]);
      hear(at, hz('KE', -2), 3);
      expect(card('voice')).toEqual({ ...hint('voice'), text: 'Ολοκληρώθηκε! Σωστοί φθόγγοι: 2/4' });
      expect([greens(), engine.micStops, engine.pitchListeners.size]).toEqual([
        ['trainer-note-0', 'trainer-note-3'],
        1,
        0,
      ]);
      expect(root().querySelector('[data-testid="trainer-note-3"] .note__text')!.getAttribute('aria-label')).toMatch(
        /, Σωστό$/,
      );
      expect(byId('trainer-play').disabled).toBe(false);
    });

    it('says when the microphone is refused, will not open, or is lost; a switch turned off while it opens closes it', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      engine.opening = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      await flip('voice');
      expect(card('voice')).toEqual({ ...hint('voice'), text: 'Χρειάζεται άδεια μικροφώνου για τον φωνητικό έλεγχο.' });
      engine.opening = () => Promise.reject(new DOMException('Busy', 'NotReadableError'));
      await flip('rhythm');
      expect(card('rhythm')).toEqual({ ...hint('rhythm'), text: UNAVAILABLE });
      expect(byId('trainer-play').disabled).toBe(false);

      engine.opening = () => Promise.resolve();
      await flip('voice');
      hear(0, hz('NI'), 3);
      engine.lostListeners.forEach((listener) => listener());
      fixture.detectChanges();
      expect(card('voice')).toEqual({ ...hint('voice'), text: UNAVAILABLE });
      expect([greens(), engine.pitchListeners.size, page().busy()]).toEqual([['trainer-note-0'], 0, false]);

      let opened: () => void = () => undefined;
      engine.opening = () => new Promise<void>((resolve) => (opened = resolve));
      const stops = engine.micStops;
      tap('trainer-practice-switch-combo');
      expect(card('combo').on).toBe(true);
      tap('trainer-practice-switch-combo');
      opened();
      await wait(10_000);
      expect(card('combo')).toEqual(hint('combo'));
      expect([engine.micStops - stops, engine.pitchListeners.size]).toEqual([2, 0]);
    });

    it('«Σωστός χρόνος» counts down from 5, then greens each note started and held on time, whatever its pitch', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('rhythm');
      expect(card('rhythm')).toEqual({ on: true, enabled: true, text: 'Ετοιμάσου… 5', progress: 'Σωστά: 0/3' });
      expect([card('voice').enabled, card('combo').enabled]).toEqual([false, false]);
      await wait(1000);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 4');
      await wait(3000);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 1');
      // Sung during the countdown: not heard.
      hear(0, hz('NI'), 5);
      clockAt(10_000);
      await wait(1000);
      expect(card('rhythm').text).toBe('Ξεκίνα!');
      // Captured just before the clock started: not heard either.
      hear(9950, hz('NI'), 1);
      expect(lit()).toEqual([]);

      // Ζω held over the first two notes: each is judged at its own boundary.
      let at = hear(10_000, hz('ZO'), 1);
      expect([lit(), card('rhythm').text]).toEqual([['trainer-note-0'], 'Πες: Νη']);
      at = hear(at, hz('ZO'), 22);
      expect([greens(), lit(), card('rhythm').text]).toEqual([['trainer-note-0'], ['trainer-note-1'], 'Πες: Πα']);
      at = hear(at, hz('ZO'), 21);
      at = hear(at, null, 6);
      expect([greens(), lit(), card('rhythm').progress]).toEqual([
        ['trainer-note-0', 'trainer-note-1'],
        ['trainer-note-2'],
        'Σωστά: 2/3',
      ]);
      // The third note starts 300 ms late: past the 250 ms allowed.
      at = hear(at, hz('GA'), 8);
      // Silent up to the melody's end (3000 ms), then past it: the run ends there.
      at = hear(at, null, 7);
      expect(card('rhythm').on).toBe(true);
      hear(at, null, 1);
      expect(card('rhythm')).toEqual({ ...hint('rhythm'), text: 'Ολοκληρώθηκε! Σωστός χρόνος: 2/3' });
      expect([greens(), lit(), engine.micStops]).toEqual([['trainer-note-0', 'trainer-note-1'], [], 1]);
      await wait(10_000);
      expect(card('rhythm').text).toBe('Ολοκληρώθηκε! Σωστός χρόνος: 2/3');
    });

    it('«Φθόγγος + Χρόνος» greens a note only on its own φθόγγος, in tune, on time; a voice held on ends 1,5 s after', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      clockAt(0);
      await flip('combo');
      await wait(5000);
      expect(card('combo').text).toBe('Ξεκίνα!');
      // Νη 5 μόρια sharp is not sung in tune; Πα is, on time; Δι for Γα is the wrong φθόγγος, and is held on.
      let at = hear(0, hz('NI', 5), 22);
      at = hear(at, hz('PA'), 20);
      hear(at, hz('DI'), 34);
      expect([greens(), card('combo').on]).toEqual([['trainer-note-1'], true]);
      await wait(4500);
      expect(card('combo')).toEqual({ ...hint('combo'), text: 'Ολοκληρώθηκε! Σωστά (φθόγγος+χρόνος): 1/3' });
      expect(greens()).toEqual(['trainer-note-1']);
    });

    it('while a mode runs nothing else changes; off stops it at once and clears the greens; leaving keeps them', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      const controls = ['trainer-play', 'trainer-sing-along', 'trainer-clear', 'trainer-add-NI', 'trainer-syllable-0'];
      expect(controls.filter((id) => !byId(id).disabled)).toEqual([]);
      const before = [page().notes(), page().bpm()];
      act((p) => {
        p.play();
        p.startSingAlong();
        p.add('KE');
        p.remove(0);
        p.togglePractice({ mode: 'rhythm', on: true });
      });
      expect([page().notes(), page().bpm(), page().practice(), engine.micOpens]).toEqual([...before, 'voice', 1]);

      await flip('voice');
      expect([card('voice'), greens(), engine.micStops]).toEqual([hint('voice'), [], 1]);

      await flip('voice');
      hear(0, hz('NI'), 3);
      page().ionViewWillLeave();
      fixture.detectChanges();
      expect([card('voice'), greens(), engine.micStops]).toEqual([hint('voice'), ['trainer-note-0'], 2]);
      // Adding keeps the greens; a removal would move them, so they go; so does «Ψάλλε μαζί».
      tap('trainer-add-KE');
      expect(greens()).toEqual(['trainer-note-0']);
      tap('trainer-remove-2');
      expect(greens()).toEqual([]);

      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      await flip('rhythm');
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(10_000);
      expect([card('rhythm'), engine.micStops, page().busy()]).toEqual([hint('rhythm'), 3, false]);
      visibility.mockRestore();
    });

    it('a mode started again starts from no greens and none right', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      hear(200, hz('PA'), 3);
      expect([greens(), card('voice').on]).toEqual([['trainer-note-0', 'trainer-note-1'], false]);
      await flip('voice');
      expect([greens(), card('voice').progress]).toEqual([[], 'Σωστά: 0/2']);
    });

    it('while the melody sounds no practice switch works', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-play');
      await wait(1);
      expect(MODES.map((mode) => card(mode).enabled)).toEqual([false, false, false]);
    });

    it('the countdown beats once a second', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('rhythm');
      await wait(998);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 5');
      await wait(2);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 4');
    });

    it('a voice held past the end is heard 1,5 s more, not less', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      clockAt(0);
      await flip('combo');
      await wait(5000);
      expect(card('combo').text).toBe('Ξεκίνα!');
      hear(0, hz('NI'), 80);
      await wait(4400);
      expect(card('combo').on).toBe(true);
      await wait(200);
      expect(card('combo').on).toBe(false);
    });

    it('a countdown switched off and on again starts over, alone', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('rhythm');
      await wait(1500);
      await flip('rhythm');
      await flip('rhythm');
      expect(card('rhythm').text).toBe('Ετοιμάσου… 5');
      await wait(600);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 5');
    });

    it('a switch turned off and on again while the microphone opens counts down once', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      let opened: () => void = () => undefined;
      const opening = new Promise<void>((resolve) => (opened = resolve));
      engine.opening = () => opening;
      tap('trainer-practice-switch-rhythm');
      tap('trainer-practice-switch-rhythm');
      tap('trainer-practice-switch-rhythm');
      opened();
      await wait(500);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 5');
      await flip('rhythm');
      await flip('rhythm');
      await wait(600);
      expect(card('rhythm').text).toBe('Ετοιμάσου… 5');
    });

    it('a timed run switched off leaves no note lit', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      clockAt(0);
      await flip('rhythm');
      await wait(5000);
      hear(0, hz('NI'), 2);
      expect(lit()).toEqual(['trainer-note-0']);
      await flip('rhythm');
      expect(lit()).toEqual([]);
    });

    it('«Σωστός φθόγγος» switched off judges nothing in the next mode', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      await flip('voice');
      await flip('rhythm');
      hear(1000, hz('PA'), 3);
      expect([greens(), card('rhythm').on, card('rhythm').text]).toEqual([[], true, 'Ετοιμάσου… 5']);
    });

    it('a timed run started again hears nothing during its countdown', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      clockAt(0);
      await flip('rhythm');
      await wait(5000);
      hear(0, hz('NI'), 2);
      await flip('rhythm');
      await flip('rhythm');
      hear(5000, null, 1);
      hear(5100, hz('NI'), 1);
      expect([card('rhythm').on, card('rhythm').text, lit()]).toEqual([true, 'Ετοιμάσου… 5', []]);
    });

    it('a note sung right and let go before its end is green, not lit', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      clockAt(0);
      await flip('rhythm');
      await wait(5000);
      hear(hear(0, hz('NI'), 15), null, 2);
      expect([greens(), lit()]).toEqual([['trainer-note-0'], []]);
    });

    it('an exercise opened over a green line takes the greens off', async () => {
      await open({
        [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']),
        [TRAINER_EXERCISES_KEY]: exercisesText('Κύριε εκέκραξα'),
      });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      hear(200, hz('PA'), 3);
      expect(greens()).toEqual(['trainer-note-0', 'trainer-note-1']);
      tap('trainer-exercise-open-0');
      act((p) => p.confirmDialog());
      expect([rows().length, greens()]).toEqual([2, []]);
    });

    it('«Καθαρισμός» takes the greens off with the notes', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      hear(200, hz('PA'), 3);
      tap('trainer-clear');
      tap('trainer-add-NI');
      expect(greens()).toEqual([]);
    });

    it('«Ψάλλε μαζί» takes the greens off', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await flip('voice');
      hear(0, hz('NI'), 3);
      hear(200, hz('PA'), 3);
      tap('trainer-sing-along');
      expect(greens()).toEqual([]);
    });
  });

  describe('«Παραλλαγή με αναμονή» (the native J1, `WaitModeEvaluator` and `WaitModeCard`)', () => {
    /** The native engine's window: one frame each. */
    const WINDOW = 46.44;
    const ISON = SING_ALONG_ISON_VOICE;
    const UNAVAILABLE = 'Το μικρόφωνο δεν είναι διαθέσιμο αυτή τη στιγμή.';

    beforeEach(() => {
      // jsdom has no canvas to draw on; the test of the trace gives it one.
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    });

    async function wait(millis: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(millis);
      fixture.detectChanges();
    }

    const shown = (id: string): string | null => {
      const element = root().querySelector(`[data-testid="${id}"]`);
      return element === null ? null : clean(element);
    };
    const greens = (): string[] =>
      [...root().querySelectorAll('.note--matched')].map((row) => row.getAttribute('data-testid')!);
    const lit = (): string[] =>
      [...root().querySelectorAll('.note--active')].map((row) => row.getAttribute('data-testid')!);

    /** Where [name] sounds on the melody's own scale, [moria] off it. */
    const hz = (name: PhthongName, moria = 0): number =>
      page().scale().frequencyHz(trainerNote(name, 0)) * 2 ** (moria / 72);

    /** The microphone hears [pitch] (null: silence) for [windows] windows from [from] ms on; returns where it stopped. */
    function hear(from: number, pitch: number | null, windows: number): number {
      for (let i = 0; i < windows; i++) {
        const contextTime = (from + i * WINDOW) / 1000;
        engine.pitchListeners.forEach((listener) =>
          listener({ type: 'pitch', contextTime, frequency: pitch ?? -1, rms: pitch === null ? 0 : 0.1 }),
        );
      }
      fixture.detectChanges();
      return from + windows * WINDOW;
    }

    /** What the learner sees of the card: its main button ('off' when disabled), and what it says while it waits. */
    function card(): {
      button: string | null;
      skip: boolean;
      tolerance: string | null;
      status: string | null;
      target: string | null;
      guidance: string | null;
      hold: string | null;
      ison: boolean;
    } {
      return {
        button: byId('trainer-wait-start').disabled ? 'off' : shown('trainer-wait-start'),
        skip: shown('trainer-wait-skip') !== null,
        tolerance: shown('trainer-wait-tolerance'),
        status: shown('trainer-wait-status'),
        target: shown('trainer-wait-target'),
        guidance: shown('trainer-wait-guidance'),
        hold: root().querySelector('[data-testid="trainer-wait-hold"]')?.getAttribute('aria-valuenow') ?? null,
        ison: byId('trainer-wait-ison').getAttribute('aria-checked') === 'true',
      };
    }

    const IDLE = {
      button: 'Ξεκίνα',
      skip: false,
      tolerance: 'Ανοχή ±3 μόρια',
      status: null,
      target: null,
      guidance: null,
      hold: null,
      ison: false,
    };
    const result = (): string[] =>
      [...root().querySelectorAll('[data-testid="trainer-wait-result"] p')].map((line) => clean(line));

    /** «Ξεκίνα» pressed, and the microphone given its moment to answer. */
    async function start(): Promise<void> {
      tap('trainer-wait-start');
      await wait(1);
    }

    it('cannot start without notes', async () => {
      await open();
      vi.useFakeTimers({ now: 0 });
      expect(card()).toEqual({ ...IDLE, button: 'off' });
      act((p) => void p.startWait());
      expect([card().status, engine.micOpens]).toEqual([
        'Πρόσθεσε πρώτα φθόγγους για να χρησιμοποιήσεις τον φωνητικό έλεγχο.',
        0,
      ]);
    });

    it('waits on each note until it is held in tune for 300 ms, in any octave; a wrong note or silence never moves it', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      expect(shown('trainer-wait-card')).toContain('Παραλλαγή με αναμονή');
      expect(card()).toEqual(IDLE);

      await start();
      const waiting = { ...IDLE, button: 'Στάση', skip: true, target: 'Ψάλλε: Νη', hold: '0' };
      expect(card()).toEqual({ ...waiting, guidance: 'Δεν σε ακούω ακόμα' });
      expect([lit(), engine.micOpens]).toEqual([['trainer-note-0'], 1]);

      // Γα for Νη, then Νη 5 μόρια sharp and 4,5 flat: an arrow says which way, the line stays.
      let at = hear(0, hz('GA'), 10);
      expect(card().guidance).toBe('↓ 30 μόρια πιο χαμηλά');
      at = hear(at, hz('NI', 5), 10);
      expect(card().guidance).toBe('↓ 5 μόρια πιο χαμηλά');
      at = hear(at, hz('NI', -4.5), 10);
      expect([card().guidance, card().hold, greens()]).toEqual(['↑ 4,5 μόρια πιο ψηλά', '0', []]);

      // An octave down is the same φθόγγος. Seven frames are 279 ms: not yet; silence starts the hold again.
      at = hear(at, hz('NI') / 2, 7);
      expect([card().guidance, card().hold]).toEqual(['Σωστά! Κράτα τον…', '93']);
      expect(root().querySelector('[data-testid="trainer-wait-guidance"]')!.classList).toContain('guidance--on');
      const hold = (): HTMLElement => root().querySelector<HTMLElement>('[data-testid="trainer-wait-hold"]')!;
      expect(hold().classList).toContain('hold--started');
      expect(hold().style.getPropertyValue('--hold')).toMatch(/^92\.8\d*%$/);
      at = hear(at, null, 1);
      expect([card().guidance, card().hold, greens()]).toEqual(['Δεν σε ακούω ακόμα', '0', []]);
      expect([hold().classList.contains('hold--started'), hold().style.getPropertyValue('--hold')]).toEqual([
        false,
        '0%',
      ]);
      hear(at, hz('NI', 2), 8);
      expect(card()).toEqual({ ...waiting, target: 'Ψάλλε: Πα', guidance: 'Δεν σε ακούω ακόμα' });
      expect([greens(), lit(), page().waitCard().trace]).toEqual([['trainer-note-0'], ['trainer-note-1'], []]);
    });

    it('ends with stars, and each run without a skip narrows the tolerance: ±3, ±2,5, then ±2 and no further', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await start();
      let at = hear(0, hz('NI'), 8);
      at = hear(at, hz('PA', -2.9), 8);
      expect(card()).toEqual({ ...IDLE, tolerance: 'Ανοχή ±2,5 μόρια' });
      expect(result()).toEqual([
        '★★★',
        'Τέλος! Παραλείψεις: 0 · διάμεσος χρόνος εύρεσης: 0,3 δευτ.',
        'Χωρίς παραλείψεις: την επόμενη φορά η ανοχή στενεύει σε ±2,5 μόρια.',
      ]);
      expect(byId('trainer-wait-stars').getAttribute('aria-label')).toBe('3 από 3 αστέρια');
      expect(
        root().querySelector('[data-testid="trainer-wait-result"]')!.parentElement!.getAttribute('aria-live'),
      ).toBe('polite');
      expect([greens(), lit(), engine.micStops, engine.pitchListeners.size, page().busy()]).toEqual([
        ['trainer-note-0', 'trainer-note-1'],
        [],
        1,
        0,
        false,
      ]);

      // At ±2,5, 2,8 μόρια off is out. A run started again starts with no greens and no stars.
      await start();
      expect([greens(), result()]).toEqual([[], []]);
      at = hear(at, hz('NI', 2.8), 10);
      expect(card().guidance).toBe('↓ 2,8 μόρια πιο χαμηλά');
      at = hear(at, hz('NI', 2.4), 8);
      at = hear(at, hz('PA'), 8);
      expect([card().tolerance, result()[2]]).toEqual([
        'Ανοχή ±2 μόρια',
        'Χωρίς παραλείψεις: την επόμενη φορά η ανοχή στενεύει σε ±2 μόρια.',
      ]);

      await start();
      at = hear(at, hz('NI'), 8);
      hear(at, hz('PA'), 8);
      expect([card().tolerance, result()[2]]).toEqual([
        'Ανοχή ±2 μόρια',
        'Χωρίς παραλείψεις, στη στενότερη ανοχή: ±2 μόρια.',
      ]);
    });

    it('«Παράλειψη» is the only other way on: a skipped note stays ungreened, keeps the tolerance and costs stars', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA', 'GA']) });
      vi.useFakeTimers({ now: 0 });
      await start();
      tap('trainer-wait-skip');
      expect([card().target, lit(), greens()]).toEqual(['Ψάλλε: Πα', ['trainer-note-1'], []]);
      hear(hear(0, hz('PA'), 8), hz('GA'), 8);
      // One skip of three notes: a star less for the skip, one more for skipping over a quarter of them.
      expect(result()).toEqual([
        '★☆☆',
        'Τέλος! Παραλείψεις: 1 · διάμεσος χρόνος εύρεσης: 0,3 δευτ.',
        'Με παραλείψεις η ανοχή μένει ±3 μόρια· χωρίς αυτές στενεύει.',
      ]);
      expect([card().tolerance, greens()]).toEqual(['Ανοχή ±3 μόρια', ['trainer-note-1', 'trainer-note-2']]);

      await start();
      tap('trainer-wait-skip', 3);
      expect(result()).toEqual([
        '☆☆☆',
        'Τέλος! Όλοι οι φθόγγοι παραλείφθηκαν.',
        'Με παραλείψεις η ανοχή μένει ±3 μόρια· χωρίς αυτές στενεύει.',
      ]);
      expect([byId('trainer-wait-stars').getAttribute('aria-label'), greens()]).toEqual(['0 από 3 αστέρια', []]);

      // Found slowly: over 3 s a note, as the median, is a star less.
      await start();
      let at = 0;
      for (const name of ['NI', 'PA', 'GA'] as const) at = hear(hear(at, null, 70), hz(name), 8);
      expect(result().slice(0, 2)).toEqual(['★★☆', 'Τέλος! Παραλείψεις: 0 · διάμεσος χρόνος εύρεσης: 3,6 δευτ.']);
    });

    it('while it waits nothing else changes; «Στάση» stops it and clears the greens; leaving keeps them', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      await start();
      hear(0, hz('NI'), 8);
      const controls = [
        'trainer-play',
        'trainer-sing-along',
        'trainer-clear',
        'trainer-add-NI',
        'trainer-syllable-0',
        'trainer-practice-switch-voice',
        'trainer-practice-switch-rhythm',
        'trainer-practice-switch-combo',
      ];
      expect(controls.filter((id) => !byId(id).disabled)).toEqual([]);
      const before = [page().notes(), page().bpm()];
      act((p) => {
        p.play();
        p.startSingAlong();
        p.add('KE');
        p.togglePractice({ mode: 'voice', on: true });
        void p.startWait();
      });
      await wait(1);
      expect([page().notes(), page().bpm(), page().practice(), engine.micOpens]).toEqual([...before, null, 1]);

      tap('trainer-wait-start');
      expect([card(), greens(), lit(), engine.micStops, page().busy()]).toEqual([IDLE, [], [], 1, false]);

      await start();
      hear(1000, hz('NI'), 8);
      page().ionViewWillLeave();
      fixture.detectChanges();
      expect([card(), greens(), engine.micStops]).toEqual([IDLE, ['trainer-note-0'], 2]);

      const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      await start();
      document.dispatchEvent(new Event('visibilitychange'));
      fixture.detectChanges();
      expect([card(), engine.micStops, page().busy()]).toEqual([IDLE, 3, false]);
      visibility.mockRestore();

      // Nor does it start while the melody plays, «Ψάλλε μαζί» loops or a practice mode listens.
      tap('trainer-play');
      expect(card().button).toBe('off');
      tap('trainer-stop');
      tap('trainer-sing-along');
      await wait(1);
      expect(card().button).toBe('off');
      tap('trainer-sing-along');
      tap('trainer-practice-switch-voice');
      await wait(1);
      expect(card().button).toBe('off');
    });

    it('says when the microphone is refused, will not open, or is lost; «Στάση» while it opens closes it', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      engine.opening = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      await start();
      expect(card()).toEqual({ ...IDLE, status: 'Χρειάζεται άδεια μικροφώνου για τον φωνητικό έλεγχο.' });

      engine.opening = () => Promise.resolve();
      await start();
      expect(card().status).toBeNull();
      hear(0, hz('NI'), 8);
      engine.lostListeners.forEach((listener) => listener());
      fixture.detectChanges();
      expect(card()).toEqual({ ...IDLE, status: UNAVAILABLE });
      expect([greens(), engine.pitchListeners.size, page().busy()]).toEqual([['trainer-note-0'], 0, false]);

      // Natively the greens and the last stars go once the microphone is allowed, before it fails to open.
      await start();
      hear(hear(1000, hz('NI'), 8), hz('PA'), 8);
      expect([result()[0], greens()]).toEqual(['★★★', ['trainer-note-0', 'trainer-note-1']]);
      engine.opening = () => Promise.reject(new DOMException('Busy', 'NotReadableError'));
      await start();
      expect([card(), greens(), result()]).toEqual([
        { ...IDLE, status: UNAVAILABLE, tolerance: 'Ανοχή ±2,5 μόρια' },
        [],
        [],
      ]);
      // A refusal keeps them, as the native `onDenied`.
      engine.opening = () => Promise.resolve();
      await start();
      hear(hear(2000, hz('NI'), 8), hz('PA'), 8);
      engine.opening = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
      await start();
      expect([result()[0], greens().length]).toEqual(['★★★', 2]);

      let opened: () => void = () => undefined;
      engine.opening = () => new Promise<void>((resolve) => (opened = resolve));
      const stops = engine.micStops;
      tap('trainer-wait-start');
      expect(card().button).toBe('Στάση');
      tap('trainer-wait-start');
      opened();
      await wait(1);
      expect([card(), greens(), engine.micStops - stops, engine.pitchListeners.size]).toEqual([
        { ...IDLE, status: 'Χρειάζεται άδεια μικροφώνου για τον φωνητικό έλεγχο.', tolerance: 'Ανοχή ±2 μόρια' },
        [],
        2,
        0,
      ]);
    });

    it('the ison is off unless switched on; on, it sounds on the loop’s ison voice and volume while it waits', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
      vi.useFakeTimers({ now: 0 });
      const isonHz = singAlongIsonFrequencyHz(page().scale())!.toFixed(2);
      const isonCalls = (): string[] =>
        engine.calls.filter((call) => call.includes(ISON)).map((call) => call.replace(/^\d+ /, ''));
      const toggle = (): boolean =>
        (byId('trainer-wait-ison').querySelector('ion-toggle') as unknown as { checked: boolean }).checked;
      TestBed.inject(MelodyTrainerPlayer).setVolumes(singAlongVolumes(1, 0.1, 0.6));

      expect(toggle()).toBe(false);
      tap('trainer-wait-ison');
      await wait(1);
      expect([card().ison, toggle(), isonCalls()]).toEqual([true, true, []]);
      await start();
      expect(isonCalls()).toEqual([`start ${ISON} ${isonHz} CLEAN 0.60`]);

      act((p) => p.changeVolume({ sound: 'ison', percent: 30 }));
      tap('trainer-wait-ison');
      tap('trainer-wait-ison');
      await wait(1);
      expect(isonCalls().slice(1)).toEqual([
        `volume ${ISON} 0.30`,
        `stop ${ISON}`,
        `start ${ISON} ${isonHz} CLEAN 0.30`,
      ]);

      tap('trainer-wait-start');
      expect([card().ison, isonCalls().slice(-1)]).toEqual([true, [`stop ${ISON}`]]);
      tap('trainer-wait-ison');
      await start();
      expect([card().ison, isonCalls().length]).toEqual([false, 5]);
    });

    it('waits on the line as it shows it: a syllable, when the line shows syllables', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: NATIVE_TEXT });
      vi.useFakeTimers({ now: 0 });
      tap('trainer-line-syllables');
      await start();
      expect(card().target).toBe('Ψάλλε: Κύ');
      expect(byId('trainer-wait-trace').getAttribute('aria-label')).toBe(
        'Η φωνή σου στη σκάλα του ήχου, γύρω από τον Κύ',
      );
    });

    it('draws the voice on the rungs around the note, on the device’s pixels, as the native `VoiceTraceView`', async () => {
      const drawn: string[] = [];
      const context = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 0,
        lineCap: '',
        fillRect: (x: number, y: number, w: number, h: number) =>
          drawn.push(`band ${x} ${y.toFixed(1)} ${w} ${h.toFixed(1)}`),
        beginPath: () => undefined,
        moveTo: (x: number, y: number) => drawn.push(`from ${x.toFixed(1)} ${y.toFixed(1)}`),
        lineTo: (x: number, y: number) => drawn.push(`to ${x.toFixed(1)} ${y.toFixed(1)}`),
        stroke: () => drawn.push(`stroke ${context.lineWidth}`),
        arc: (x: number, y: number, r: number) => drawn.push(`dot ${x} ${y.toFixed(1)} ${r}`),
        fill: () => undefined,
      };
      vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(context as unknown as RenderingContext);
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(368);
      // Two device pixels a CSS pixel: the canvas is 736 × 240, its middle at 120.
      const ratio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
      Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
      try {
        await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI', 'PA']) });
        vi.useFakeTimers({ now: 0 });
        await start();
        // On «Διατονικός», Πα is 12 μόρια over Νη and Ζω 8 under; Βου and Κε are past the trace's 14.
        expect(page().waitCard().rungOffsets).toEqual([12, 0, -8]);
        const y = (moria: number): string => (120 - (moria / 14) * 120).toFixed(1);
        const rungs = [
          `band 0 ${y(3)} 736 ${((6 / 14) * 120).toFixed(1)}`,
          `from 0.0 ${y(12)}`,
          `to 736.0 ${y(12)}`,
          'stroke 2',
          `from 0.0 ${y(0)}`,
          `to 736.0 ${y(0)}`,
          'stroke 4',
          `from 0.0 ${y(-8)}`,
          `to 736.0 ${y(-8)}`,
          'stroke 2',
        ];
        // Νη 2 μόρια sharp, then a silence: no voice and no dot while silent.
        hear(0, hz('NI', 2), 1);
        drawn.length = 0;
        hear(WINDOW, null, 1);
        expect(drawn).toEqual(rungs);
        // Then 2 flat twice: the line starts again after the silence, its dot at the right edge.
        drawn.length = 0;
        hear(2 * WINDOW, hz('NI', -2), 2);
        const x = (millis: number): string => ((736 * (3000 - 3 * WINDOW + millis)) / 3000).toFixed(1);
        expect(drawn).toEqual([
          ...rungs,
          `from ${x(2 * WINDOW)} ${y(-2)}`,
          `to ${x(3 * WINDOW)} ${y(-2)}`,
          'stroke 6',
          `dot 727 ${y(-2)} 9`,
        ]);
        expect(
          page()
            .waitCard()
            .trace.map((point) => (point.offsetMoria === null ? null : Math.round(point.offsetMoria))),
        ).toEqual([2, null, -2, -2]);
        // Γα, 30 μόρια over, is drawn at the top edge.
        hear(4 * WINDOW, hz('GA'), 1);
        expect(drawn.slice(-1)).toEqual(['dot 727 0.0 9']);
      } finally {
        if (ratio) Object.defineProperty(window, 'devicePixelRatio', ratio);
        else delete (window as { devicePixelRatio?: number }).devicePixelRatio;
      }
    });

    it('reaches a rung 14 μόρια away, as from Βου in the second ήχος', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['VOU']) });
      vi.useFakeTimers({ now: 0 });
      act((p) => p.pickScale(modeOf('second')));
      await start();
      expect(page().waitCard().rungOffsets).toEqual([8, 0, -14]);
    });

    it('prints the seconds as the native «0.0», half to even', async () => {
      await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
      vi.useFakeTimers({ now: 0 });
      // Held from 1950 ms, so locked 2250 ms after the first frame: 2,25 s is «2,2».
      await start();
      hear(0, null, 1);
      hear(1950, hz('NI'), 1);
      hear(2250, hz('NI'), 1);
      expect(result()[1]).toBe('Τέλος! Παραλείψεις: 0 · διάμεσος χρόνος εύρεσης: 2,2 δευτ.');
      // Exactly 2 s is «2,0».
      await start();
      hear(0, null, 1);
      hear(1700, hz('NI'), 1);
      hear(2000, hz('NI'), 1);
      expect(result()[1]).toBe('Τέλος! Παραλείψεις: 0 · διάμεσος χρόνος εύρεσης: 2,0 δευτ.');
    });

    it('keeps the screen on while it waits, where the WebView can', async () => {
      const release = vi.fn(() => Promise.resolve());
      let grant!: () => void;
      const request = vi.fn(
        () => new Promise<{ release: () => Promise<void> }>((resolve) => (grant = () => resolve({ release }))),
      );
      Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
      try {
        await open({ [TRAINER_LAST_MELODY_KEY]: melodyText(60, ['NI']) });
        vi.useFakeTimers({ now: 0 });
        await start();
        grant();
        await wait(1);
        expect([request.mock.calls.length, release.mock.calls.length]).toEqual([1, 0]);
        tap('trainer-wait-start');
        expect(release).toHaveBeenCalledTimes(1);

        // A run that ends lets the screen sleep too.
        await start();
        grant();
        await wait(1);
        hear(0, hz('NI'), 8);
        expect([request.mock.calls.length, release.mock.calls.length]).toEqual([2, 2]);
      } finally {
        delete (navigator as { wakeLock?: unknown }).wakeLock;
      }
    });
  });

  it('has every icon it draws', () => {
    const drawn = ['md-add', 'md-bolt', 'md-close', 'md-keyboard-arrow-down', 'md-keyboard-arrow-up'];
    for (const name of [...drawn, 'md-save', 'md-folder-open', 'md-edit', 'md-delete']) {
      expect(MATERIAL_ICONS[name]).toMatch(/^data:image\/svg\+xml;utf8,<svg .*<path d='[^']+'\/><\/svg>$/);
    }
    for (const name of [
      'md-text-fields',
      'md-timer',
      'md-play-arrow',
      'md-stop',
      'md-delete-sweep',
      'md-remove',
      'md-speed',
      'md-music-note',
      'md-graphic-eq',
      'md-arrow-drop-down',
      'md-restore',
      'md-record-voice-over',
      'md-spellcheck',
      'md-skip-next',
    ]) {
      expect(MATERIAL_ICONS[name]).toBeDefined();
    }
  });
});
