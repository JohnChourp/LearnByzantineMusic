import type { IsonRequest } from '../modes/ison-drone';
import { modeOf } from '../music/mode';
import { Phthong } from '../music/phthong';

import { LecternBackgroundSync, movedAfterTurn, sameIson } from './background-sync';

/** From the native `LecternBackgroundIsonTest` (ClickUp 1amndjntq9e, PR 5). */
describe('the reader and the background ison in step', () => {
  const pageOne: IsonRequest = { mode: modeOf('first'), baseShiftMoria: 0 };
  const pageTwo: IsonRequest = { mode: modeOf('plagal_first'), baseShiftMoria: -3 };
  const pageThree: IsonRequest = { mode: modeOf('varys'), baseShiftMoria: 2, choice: new Phthong('DI') };
  const di = (ison: IsonRequest): IsonRequest => ({ ...ison, choice: new Phthong('DI') });

  const following = (now: IsonRequest | null = null): LecternBackgroundSync => {
    const sync = new LecternBackgroundSync();
    sync.start(now);
    return sync;
  };
  const playing = (ison: IsonRequest): LecternBackgroundSync => {
    const sync = following();
    sync.send(ison);
    sync.onPublished(ison);
    return sync;
  };

  it('the same ison is the same φθόγγος, the base named or not', () => {
    expect(sameIson(pageTwo, { ...pageTwo, choice: new Phthong('KE') })).toBe(true);
    expect([sameIson(pageTwo, di(pageTwo)), sameIson(pageTwo, null), sameIson(null, null)]).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('the reader’s own requests coming back are echoes, the overtaken ones too', () => {
    const sync = following();
    expect([pageOne, pageTwo, pageThree].map((ison) => sync.send(ison))).toEqual([true, true, true]);
    expect([pageOne, pageTwo, pageThree].map((ison) => sync.onPublished(ison))).toEqual(Array(3).fill('nothing'));
  });

  it('nothing is sent that the service is already going to play', () => {
    const sync = following();
    expect([sync.send(null), sync.send(pageOne), sync.send(pageOne)]).toEqual([false, true, false]);
    sync.onPublished(pageOne);
    expect([sync.send(pageOne), sync.send(pageTwo), sync.send(pageOne)]).toEqual([false, true, true]);
  });

  it('a quick off and on is not undone by the stop coming back, and a later stop is heard once', () => {
    const sync = playing(pageOne);
    expect([sync.send(null), sync.send(pageOne)]).toEqual([true, true]);
    expect([null, pageOne, null, null].map((now) => sync.onPublished(now))).toEqual([
      'nothing',
      'nothing',
      'stopped',
      'nothing',
    ]);
  });

  it('a φθόγγος moved from the notification is heard, and not sent back', () => {
    const sync = playing(pageTwo);
    expect(sync.onPublished(di(pageTwo))).toEqual(di(pageTwo));
    expect(sync.send(di(pageTwo))).toBe(false);
  });

  it('while a request is on its way, a change from outside is overtaken by it', () => {
    const sync = playing(pageOne);
    sync.send(pageTwo);
    expect([sync.onPublished(di(pageOne)), sync.onPublished(pageTwo)]).toEqual(['nothing', 'nothing']);
  });

  it('a reader opened over a background ison shows it, and does not ask for it again', () => {
    const sync = new LecternBackgroundSync();
    expect([sync.start(pageThree), sync.send(pageThree), sync.start(null)]).toEqual([pageThree, false, 'nothing']);
  });

  it('after a refusal the service’s silence is not a stop, and the next ison asks it again', () => {
    const sync = following();
    sync.send(pageOne);
    sync.onRefused();
    expect([sync.onPublished(null), sync.send(pageTwo)]).toEqual(['nothing', true]);
  });

  it('a page with a setting of its own takes over from an ison put there from outside', () => {
    const setting = { pageIndex: 3, mode: modeOf('plagal_first'), baseShiftMoria: -3, isonChoice: null };
    expect([movedAfterTurn(pageThree, null), movedAfterTurn(pageThree, setting)]).toEqual([pageThree, null]);
  });

  it('requests that never come back cannot hold the queue', () => {
    const sync = following();
    for (let shift = 0; shift < 40; shift++) sync.send({ mode: modeOf('second'), baseShiftMoria: shift % 13 });
    sync.send(pageOne);
    expect([sync.onPublished(pageOne), sync.onPublished(null)]).toEqual(['nothing', 'stopped']);
  });
});
