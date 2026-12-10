import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';

import { EMPTY_PLAYER_STATE } from '../../logic/recordings/player-controller';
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

  it('writes the clock as m:ss, and h:mm:ss past an hour', () => {
    expect(playerClock(9_993)).toBe('0:09');
    expect(playerClock(61_000)).toBe('1:01');
    expect(playerClock(3_723_000)).toBe('1:02:03');
    expect(playerClock(-5)).toBe('0:00');
  });
});
