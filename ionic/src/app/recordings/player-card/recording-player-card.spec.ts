import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { PlaybackTuning } from '../../logic/recordings/playback-tuning';
import { EMPTY_PLAYER_STATE, type PlayerState } from '../../logic/recordings/player-controller';
import { RangeValueTextDirective } from '../../pages/eight-modes/range-value-text.directive';
import type { RecordingPlayerSession } from '../player-session';

import { RecordingPlayerCardComponent, playerClock } from './recording-player-card';

const input = (value: number) => new CustomEvent('ionInput', { detail: { value } });

function setUp() {
  const toasts: string[] = [];
  TestBed.configureTestingModule({
    providers: [
      { provide: TranslocoService, useValue: { translate: (key: string) => key, getActiveLang: () => 'el' } },
      {
        provide: ToastController,
        useValue: {
          create: async ({ message }: { message: string }) => ({ present: async () => toasts.push(message) }),
        },
      },
    ],
  });
  const session = {
    state: signal({ ...EMPTY_PLAYER_STATE, phase: 'PLAYING' as const, durationMs: 9_000, title: 'a.flac' }),
    seekTo: vi.fn(),
    setSpeed: vi.fn(),
    setShift: vi.fn(),
    markLoopEnd: vi.fn(async () => 'TOO_SHORT' as const),
    openSource: { rootUri: 'r', uri: 'u', name: 'a.flac', mimeType: null, relativePath: 'a.flac' },
    pause: vi.fn(async () => undefined),
    openExternally: vi.fn(async () => false),
  };
  const fixture = TestBed.createComponent(RecordingPlayerCardComponent);
  fixture.componentRef.setInput('session', session as unknown as RecordingPlayerSession);
  return { card: fixture.componentInstance, fixture, session, toasts };
}

describe('RecordingPlayerCardComponent', () => {
  it("ignores the range's own input as the player moves it, and follows a held knob", () => {
    const { card, session } = setUp();
    // ion-range sends ionInput for every change of its value, the ticks' included: not a drag.
    card.onInput('position', input(23));
    expect(card.dragPosition()).toBeNull();

    card.onKnobStart('position');
    card.onInput('position', input(4_000));
    expect(card.dragPosition()).toBe(4_000);
    card.onChange('position', new CustomEvent('ionChange', { detail: { value: 4_200 } }));
    expect(session.seekTo).toHaveBeenCalledWith(4_200);
    expect(card.dragPosition()).toBeNull();
    card.onInput('position', input(4_240));
    expect(card.dragPosition()).toBeNull();
  });

  it('comes into view each time a recording is opened, the first one too', async () => {
    // Only where the card is matters here, not what it draws.
    TestBed.overrideComponent(RecordingPlayerCardComponent, { set: { template: '' } });
    const { fixture, session } = setUp();
    const scroll = vi.fn();
    (fixture.nativeElement as HTMLElement).scrollIntoView = scroll;
    const frames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const opened = async (openCount: number): Promise<void> => {
      session.state.update((state) => ({ ...state, openCount }));
      TestBed.tick();
      await frames();
    };
    // The page draws the card for the first recording it opens.
    await opened(1);
    expect(scroll).toHaveBeenCalledTimes(1);
    session.state.update((state) => ({ ...state, positionMs: 40 }));
    TestBed.tick();
    await frames();
    expect(scroll).toHaveBeenCalledTimes(1);
    await opened(2);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('snaps speed to 0.05× and shift to whole μόρια, applied on release', () => {
    const { card, session } = setUp();
    card.onKnobStart('speed');
    // The range counts the speed in steps of 0.05×.
    card.onInput('speed', input(14.62));
    expect(card.dragSpeed()).toBe(0.75);
    card.onKnobEnd('speed');
    expect(card.dragSpeed()).toBeNull();
    expect(session.setSpeed).not.toHaveBeenCalled();

    card.onChange('speed', input(card.maxSpeed * card.speedSteps));
    expect(session.setSpeed).toHaveBeenLastCalledWith(1);
    card.onChange('speed', input(13));
    expect(session.setSpeed).toHaveBeenLastCalledWith(0.65);

    card.onChange('shift', new CustomEvent('ionChange', { detail: { value: -2.6 } }));
    expect(session.setShift).toHaveBeenCalledWith(-3);
  });

  it('says why a loop mark was refused', async () => {
    const { card, toasts } = setUp();
    await card.markLoopEnd();
    expect(toasts).toEqual(['recordings_player_loop_too_short']);
  });

  it('says «no app» with a toast and tells the page, for its status line', async () => {
    const { card, toasts } = setUp();
    const told: string[] = [];
    card.told.subscribe((key) => told.push(key));
    await card.openExternally();
    expect(toasts).toEqual(['recordings_open_recording_no_app']);
    expect(told).toEqual(['recordings_open_recording_no_app']);
  });

  it('writes the clock as m:ss, and h:mm:ss past an hour', () => {
    expect(playerClock(9_993)).toBe('0:09');
    expect(playerClock(61_000)).toBe('1:01');
    expect(playerClock(3_723_000)).toBe('1:02:03');
    expect(playerClock(-5)).toBe('0:00');
  });

  describe('as drawn', () => {
    const PLAYING = {
      ...EMPTY_PLAYER_STATE,
      phase: 'PLAYING' as const,
      title: 'a.flac',
      durationMs: 9_000,
      positionMs: 3_000,
      tuning: new PlaybackTuning(0.75, 4),
    };

    async function draw(changes: Partial<PlayerState> = {}) {
      TestBed.configureTestingModule({ providers: [provideAppTransloco()] });
      const transloco = TestBed.inject(TranslocoService);
      await firstValueFrom(transloco.load('el'));
      const session = {
        state: signal<PlayerState>({ ...PLAYING, ...changes }),
        toggle: vi.fn(),
        close: vi.fn(),
        clearLoop: vi.fn(),
        resetTuning: vi.fn(),
      };
      const fixture = TestBed.createComponent(RecordingPlayerCardComponent);
      fixture.componentRef.setInput('session', session as unknown as RecordingPlayerSession);
      await fixture.whenStable();
      const find = <T extends HTMLElement>(id: string) =>
        (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`);
      const range = (id: string) => {
        const { min, max, value, disabled } = find<HTMLIonRangeElement>(id)!;
        return { min, max, value, disabled };
      };
      /** What a screen reader hears, as the directive is given it. */
      const spoken = () =>
        fixture.debugElement
          .queryAll(By.directive(RangeValueTextDirective))
          .map((it) => it.injector.get(RangeValueTextDirective).appRangeValueText());
      return { session, find, range, spoken };
    }

    it('shows the player on its sliders, and says it', async () => {
      const { find, range, spoken } = await draw();
      expect(find('player-title')?.textContent).toBe('a.flac');
      expect(find('player-clock')?.textContent?.trim()).toBe('0:03 / 0:09');
      expect(range('player-position')).toEqual({ min: 0, max: 9_000, value: 3_000, disabled: false });
      // ½× to 1× in steps of 0.05×.
      expect(range('player-speed')).toEqual({ min: 10, max: 20, value: 15, disabled: false });
      expect(range('player-shift')).toEqual({ min: -36, max: 36, value: 4, disabled: false });
      expect(find('player-speed-value')?.textContent).toBe('0,75×');
      expect(find('player-shift-value')?.textContent).toBe('+4');
      expect(spoken()).toEqual(['0:03 / 0:09', '0,75×', '+4 μόρια']);
    });

    it('sends each button to the player', async () => {
      const { session, find } = await draw({ loopStartMs: 1_000 });
      for (const id of ['player-toggle', 'player-loop-clear', 'player-reset', 'player-close']) find(id)!.click();
      expect(session.toggle).toHaveBeenCalledTimes(1);
      expect(session.clearLoop).toHaveBeenCalledTimes(1);
      expect(session.resetTuning).toHaveBeenCalledTimes(1);
      expect(session.close).toHaveBeenCalledTimes(1);
    });

    it('offers no reset and no loop to clear when there is none, and waits while it loads', async () => {
      const { find, range, spoken } = await draw({ phase: 'LOADING', tuning: new PlaybackTuning() });
      expect(find('player-reset')).toBeNull();
      expect(find('player-loop-clear')).toBeNull();
      expect(find<HTMLButtonElement>('player-toggle')?.disabled).toBe(true);
      expect(range('player-speed').disabled).toBe(true);
      expect(spoken()[2]).toBe('0 μόρια (προεπιλογή)');
    });

    it('leaves only the other app for a file that does not play', async () => {
      const { find } = await draw({ phase: 'FAILED' });
      expect(find('player-unsupported')).not.toBeNull();
      expect(find('player-open-external')).not.toBeNull();
      expect(find('player-toggle')).toBeNull();
    });

    it('draws a dot for every step of a slider', () => {
      const styles = readFileSync(
        resolve(process.cwd(), 'src/app/recordings/player-card/recording-player-card.scss'),
        'utf8',
      );
      const { card } = setUp();
      const shared = readFileSync(resolve(process.cwd(), 'src/theme/controls.scss'), 'utf8');
      const steps = (scss: string, rule: string) =>
        Number(new RegExp(`${rule} {\\s+--dots: #{slider-dots\\.dots\\((\\d+)\\)}`).exec(scss)?.[1]);
      expect(steps(styles, 'slider--speed')).toBe((card.maxSpeed - card.minSpeed) * card.speedSteps);
      expect(steps(shared, 'lbm-slider--moria')).toBe(card.maxShift - card.minShift);
    });
  });
});
