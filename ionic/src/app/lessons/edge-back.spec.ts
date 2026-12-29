import { listenForEdgeBack } from './edge-back';

describe('listenForEdgeBack', () => {
  const back = vi.fn();

  beforeAll(() => {
    listenForEdgeBack(document);
    document.addEventListener('backbutton', back);
  });
  beforeEach(() => back.mockClear());
  afterEach(() => document.body.replaceChildren());

  function touch(type: string, at: { x: number; y: number }[], target: Element, fingers = at.length): void {
    const points = at.map(({ x, y }) => ({ clientX: x, clientY: y }));
    target.dispatchEvent(
      Object.assign(new Event(type, { bubbles: true }), { touches: points.slice(0, fingers), changedTouches: points }),
    );
  }

  function swipe(from: [number, number], to: [number, number], target: Element = document.body): void {
    touch('touchstart', [{ x: from[0], y: from[1] }], target);
    touch('touchend', [{ x: to[0], y: to[1] }], target, 0);
  }

  function add(html: string): Element {
    document.body.innerHTML = html;
    return document.body.querySelector('.finger')!;
  }

  it('goes back on a swipe from the left edge to the right', () => {
    swipe([8, 400], [200, 420]);
    expect(back).toHaveBeenCalledOnce();
  });

  it('counts a swipe from the edge alone, long enough, and more sideways than down', () => {
    swipe([60, 400], [300, 400]);
    swipe([8, 400], [60, 400]);
    swipe([8, 400], [150, 500]);
    swipe([8, 400], [8, 700]);
    expect(back).not.toHaveBeenCalled();
  });

  it('forgets a swipe that the phone takes over, or that a second finger joins', () => {
    touch('touchstart', [{ x: 8, y: 400 }], document.body);
    touch('touchcancel', [{ x: 100, y: 400 }], document.body, 0);
    touch('touchend', [{ x: 200, y: 400 }], document.body, 0);
    touch('touchstart', [{ x: 8, y: 400 }], document.body);
    touch(
      'touchstart',
      [
        { x: 8, y: 400 },
        { x: 200, y: 400 },
      ],
      document.body,
    );
    touch('touchend', [{ x: 200, y: 400 }], document.body, 0);
    expect(back).not.toHaveBeenCalled();
  });

  it.each([
    ['a slider', '<ion-range class="finger"></ion-range>'],
    ['the ladder of «8 Ήχοι»', '<app-scale-ladder><svg class="finger"></svg></app-scale-ladder>'],
    ['the keyboard of «8 Ήχοι»', '<app-mode-keyboard><svg class="finger"></svg></app-mode-keyboard>'],
    ['a field', '<textarea class="finger"></textarea>'],
    ['the lectern’s reader', '<app-lectern-reader><img class="finger" /></app-lectern-reader>'],
  ])('leaves the finger to %s', (_, html) => {
    swipe([8, 400], [200, 400], add(html));
    expect(back).not.toHaveBeenCalled();
  });

  it('leaves the finger to a row scrolled sideways, until the row is at its start', () => {
    const chip = add('<div><button class="finger"></button></div>');
    chip.parentElement!.scrollLeft = 40;
    swipe([20, 400], [200, 400], chip);
    expect(back).not.toHaveBeenCalled();
    chip.parentElement!.scrollLeft = 0;
    swipe([20, 400], [200, 400], chip);
    expect(back).toHaveBeenCalledOnce();
  });

  it('does nothing while a dialog is up', () => {
    const page = add('<p class="finger"></p><ion-alert></ion-alert>');
    swipe([8, 400], [200, 400], page);
    expect(back).not.toHaveBeenCalled();
    document.querySelector('ion-alert')!.classList.add('overlay-hidden');
    swipe([8, 400], [200, 400], page);
    expect(back).toHaveBeenCalledOnce();
  });

  it('does not answer a dialog that comes up under the moving finger', () => {
    const page = add('<p class="finger"></p>');
    touch('touchstart', [{ x: 8, y: 400 }], page);
    document.body.append(document.createElement('ion-modal'));
    touch('touchend', [{ x: 200, y: 400 }], page, 0);
    expect(back).not.toHaveBeenCalled();
  });
});
