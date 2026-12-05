import { type Box, MENU_VERTICAL_MARGIN_PX, dropdownMenuPosition, visibleWindow } from './dropdown-menu';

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
  it('leaves out the safe areas the system bars take', () => {
    document.documentElement.style.setProperty('--ion-safe-area-top', '24px');
    document.documentElement.style.setProperty('--ion-safe-area-bottom', '16px');
    try {
      const box = visibleWindow(document);
      expect(box.top).toBe(24);
      expect(box.height).toBe(window.innerHeight - 40);
      expect(box.width).toBe(window.innerWidth);
    } finally {
      document.documentElement.style.removeProperty('--ion-safe-area-top');
      document.documentElement.style.removeProperty('--ion-safe-area-bottom');
    }
  });
});
