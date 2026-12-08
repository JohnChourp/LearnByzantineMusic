import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { Phthong } from '../../logic/music/phthong';
import { decodeMelodyString, encodeMelodyString, trainerMelody } from '../../logic/trainer/trainer-melody';
import { noteHasGorgo, trainerNote } from '../../logic/trainer/trainer-note';
import type { KeyValueStore } from '../../settings/app-language';
import { MATERIAL_ICONS } from '../../theme/material-icons';
import { TRAINER_LAST_MELODY_KEY, TrainerPrefs } from '../../trainer/trainer-prefs';

import { MelodyTrainerPage } from './melody-trainer.page';

/** A melody as the native app writes it (`trainer-codec.json`): two notes with syllables, Β΄ Ήχος, 133 bpm. */
const NATIVE_TEXT =
  '{"mode":"second","schemaVersion":1,"notes":[{"octave":0,"syllable":"Κύ","length":1,"phthong":"PA"},' +
  '{"octave":-1,"signs":["fraction","gorgo"],"syllable":"ρι","length":0.5,"phthong":"VOU"}],"baseShift":-4,"bpm":133}';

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

/** The native `MelodyTrainerActivity`'s editing and `MelodyTrainerScreen`'s first four cards. */
describe('MelodyTrainerPage (native MelodyTrainerActivity, MelodyTrainerScreen): writing the melody', () => {
  let fixture: ComponentFixture<MelodyTrainerPage>;
  let store: ReturnType<typeof memoryStore>;

  async function open(
    stored: Record<string, string> = {},
    lang = 'el',
    change: (store: KeyValueStore) => void = () => undefined,
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [MelodyTrainerPage],
      providers: [provideAppTransloco(), { provide: NavController, useValue: { back: vi.fn() } }],
    });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(lang));
    transloco.setActiveLang(lang);
    store = memoryStore(stored);
    change(store);
    TestBed.inject(TrainerPrefs).useStore(store);
    fixture = TestBed.createComponent(MelodyTrainerPage);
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
  const clean = (element: Element): string => element.textContent!.replace(/\s+/g, ' ').trim();
  const stored = () => decodeMelodyString(store.data[TRAINER_LAST_MELODY_KEY]);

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

  it('has every icon it draws', () => {
    for (const name of ['md-add', 'md-bolt', 'md-close', 'md-keyboard-arrow-down', 'md-keyboard-arrow-up']) {
      expect(MATERIAL_ICONS[name]).toMatch(/^data:image\/svg\+xml;utf8,<svg .*<path d='[^']+'\/><\/svg>$/);
    }
    for (const name of ['md-remove', 'md-speed', 'md-music-note', 'md-graphic-eq']) {
      expect(MATERIAL_ICONS[name]).toBeDefined();
    }
  });
});
