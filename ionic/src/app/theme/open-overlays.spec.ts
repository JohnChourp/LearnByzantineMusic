import { closeOverlays } from './open-overlays';

describe('closeOverlays', () => {
  afterEach(() => document.body.replaceChildren());

  function overlay(tag: string, className = '', backdropDismiss = true) {
    const element = Object.assign(document.createElement(tag), {
      backdropDismiss,
      dismiss: vi.fn(() => Promise.resolve(true)),
    });
    element.className = className;
    document.body.append(element);
    return element;
  }

  it('closes the dialogs, menus and sheets on the screen, and no toast', () => {
    const open = ['ion-alert', 'ion-modal', 'ion-popover', 'ion-action-sheet'].map((tag) => overlay(tag));
    const others = [overlay('ion-modal', 'overlay-hidden'), overlay('ion-toast')];
    closeOverlays(document);
    expect(open.map(({ dismiss }) => dismiss.mock.calls)).toEqual([[[]], [[]], [[]], [[]]]);
    for (const { dismiss } of others) expect(dismiss).not.toHaveBeenCalled();
  });

  it('leaves what no one may dismiss, and the voice test’s offer, whose dismissal is an answer', () => {
    const language = overlay('ion-alert', 'lbm-language-selection', false);
    const offer = overlay('ion-modal', 'lbm-voice-dialog');
    closeOverlays(document);
    expect(language.dismiss).not.toHaveBeenCalled();
    expect(offer.dismiss).not.toHaveBeenCalled();
  });
});
