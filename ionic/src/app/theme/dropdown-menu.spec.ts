import {
  type Box,
  MENU_VERTICAL_MARGIN_PX,
  dropdownMenuPosition,
  placeDropdownMenu,
  visibleWindow,
} from './dropdown-menu';

/** A phone's window under a 24 px status bar: 412 × 867. */
const WINDOW: Box = { left: 0, top: 24, width: 412, height: 867 };
/** The mode picker's field, full width in its card. */
const field = (top: number): Box => ({ left: 37, top, width: 338, height: 56 });
const MENU = { width: 280, height: 420 };

describe('dropdownMenuPosition', () => {
  it('hangs the menu under the field, on its start edge, as native (EM-04)', () => {
    expect(dropdownMenuPosition(field(200), MENU, WINDOW)).toEqual({ left: 37, top: 256 });
  });

  it('opens above the field when it does not fit under it', () => {
    // Under: 656 + 420 > 867 + 24 - 48. Above: 600 - 420 = 180.
    expect(dropdownMenuPosition(field(600), MENU, WINDOW)).toEqual({ left: 37, top: 180 });
  });

  it('centres on the field’s top, then sits at the window’s bottom, when neither side has room', () => {
    const tall = { width: 280, height: 700 };
    // Under, above and centred all leave the margins: the window's bottom, 48 px up.
    expect(dropdownMenuPosition(field(300), tall, WINDOW)).toEqual({ left: 37, top: 24 + 867 - 700 - 48 });
    const mid = { width: 280, height: 500 };
    // Above: 380 - 24 - 500 < 48; centred: 356 - 250 = 106 ≥ 48 and 606 ≤ 819.
    expect(dropdownMenuPosition(field(380), mid, WINDOW)).toEqual({ left: 37, top: 24 + 106 });
  });

  it('counts the top margin from the top of the screen, as the native popup does (the «Ίσον σε» menu on the phone)', () => {
    // motorola edge 40 neo at ×1.2: field top 481.6, menu 422 tall, status bar 41.6, nav bar 19.2. Native opens it
    // above (481.6 - 422 = 59.6 ≥ 48); measured from under the status bar it would not fit and would cover the field.
    const phone: Box = { left: 0, top: 0, width: 432, height: 960 - 41.6 - 19.2 };
    const ison: Box = { left: 16, top: 481.6, width: 400, height: 46 };
    expect(dropdownMenuPosition(ison, { width: 260, height: 422 }, phone).top).toBeCloseTo(59.6);
  });

  it('keeps the margin from the top of the window', () => {
    const atTop: Box = { left: 37, top: 30, width: 338, height: 10 };
    expect(dropdownMenuPosition(atTop, MENU, WINDOW).top).toBe(24 + MENU_VERTICAL_MARGIN_PX);
  });

  it('ends on the field’s end edge, then the window’s, when the start edge leaves no room', () => {
    const narrow: Box = { left: 300, top: 200, width: 100, height: 48 };
    expect(dropdownMenuPosition(narrow, MENU, WINDOW).left).toBe(400 - 280);
    const offEnd: Box = { left: 200, top: 200, width: 30, height: 48 };
    expect(dropdownMenuPosition(offEnd, MENU, WINDOW).left).toBe(412 - 280);
  });
});

describe('visibleWindow', () => {
  it('starts at the top of the screen, as the activity window does, and is as tall as the room between the bars', () => {
    document.documentElement.style.setProperty('--ion-safe-area-top', '24px');
    document.documentElement.style.setProperty('--ion-safe-area-bottom', '16px');
    try {
      const box = visibleWindow(document);
      expect(box.top).toBe(0);
      expect(box.height).toBe(window.innerHeight - 40);
      expect(box.width).toBe(window.innerWidth);
    } finally {
      document.documentElement.style.removeProperty('--ion-safe-area-top');
      document.documentElement.style.removeProperty('--ion-safe-area-bottom');
    }
  });
});

describe('placeDropdownMenu', () => {
  // The menu's host is a plain element here. The specs of a worker share one window, and once another spec has
  // drawn a popover there, `ion-popover` is Ionic's own element, made with a shadow root of its own.
  it('moves the menu above the field once its items turn out taller than the room under it, until it closes', () => {
    const rect = (top: number, height: number) => ({ left: 0, top, width: 280, height }) as DOMRect;
    const popover = document.createElement('div');
    const content = document.createElement('div');
    content.className = 'popover-content';
    popover.attachShadow({ mode: 'open' }).append(content);
    document.body.append(popover);
    const anchor = document.createElement('button');
    anchor.getBoundingClientRect = () => rect(window.innerHeight - 300, 48);
    let menuHeight = 0;
    Object.defineProperty(content, 'offsetWidth', { get: () => 280 });
    Object.defineProperty(content, 'offsetHeight', { get: () => menuHeight });
    let resized: (() => void) | undefined;
    const disconnect = vi.fn();
    const original = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe(): void {}
      unobserve(): void {}
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;
    try {
      placeDropdownMenu(popover, anchor);
      // Empty at willPresent: it fits under the field.
      expect(popover.style.getPropertyValue('--lbm-menu-top')).toBe(`${window.innerHeight - 252}px`);
      menuHeight = 420;
      resized?.();
      const top = parseFloat(popover.style.getPropertyValue('--lbm-menu-top'));
      expect(top + 420).toBeLessThanOrEqual(window.innerHeight - MENU_VERTICAL_MARGIN_PX);
      popover.dispatchEvent(new Event('ionPopoverWillDismiss'));
      expect(disconnect).toHaveBeenCalled();
    } finally {
      window.ResizeObserver = original;
      popover.remove();
    }
  });

  it('places the menu by its layout size, not by the box its enter animation scales down, so it never covers the field', () => {
    const popover = document.createElement('div');
    const content = document.createElement('div');
    content.className = 'popover-content';
    popover.attachShadow({ mode: 'open' }).append(content);
    document.body.append(popover);
    const anchor = document.createElement('button');
    const fieldTop = window.innerHeight - 200;
    anchor.getBoundingClientRect = () => ({ left: 16, top: fieldTop, width: 300, height: 48 }) as DOMRect;
    // Mid-animation (`scale(0.8)`): the box is a fifth smaller than the menu's laid-out size.
    content.getBoundingClientRect = () => ({ left: 0, top: 0, width: 224, height: 336 }) as DOMRect;
    Object.defineProperty(content, 'offsetWidth', { get: () => 280 });
    Object.defineProperty(content, 'offsetHeight', { get: () => 420 });
    try {
      placeDropdownMenu(popover, anchor);
      const top = parseFloat(popover.style.getPropertyValue('--lbm-menu-top'));
      expect(top + 420).toBe(fieldTop);
    } finally {
      popover.remove();
    }
  });
});
