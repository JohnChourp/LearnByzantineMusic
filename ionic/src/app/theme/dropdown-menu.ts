/** A rectangle on the screen, in CSS px. */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Material 3's `MenuVerticalMargin`: a menu keeps 48 dp from the window's top and bottom. */
export const MENU_VERTICAL_MARGIN_PX = 48;

/**
 * Where Material 3's `DropdownMenu` puts a menu of [menu]'s size for [anchor] in [window] (its
 * `DropdownMenuPositionProvider`, Compose `material3` 1.4, ClickUp 1amndjntq9b): under the anchor, its start edge on
 * the anchor's; where that does not fit, above it, then centred on its top, then at the window's bottom. Horizontally
 * the anchor's start edge, then its end edge, then the window's end. Screen coordinates in, screen coordinates out.
 */
export function dropdownMenuPosition(
  anchor: Box,
  menu: { readonly width: number; readonly height: number },
  window: Box,
  margin = MENU_VERTICAL_MARGIN_PX,
): { left: number; top: number } {
  // The provider works in the window's coordinates.
  const anchorLeft = anchor.left - window.left;
  const anchorRight = anchorLeft + anchor.width;
  const anchorTop = anchor.top - window.top;
  const anchorBottom = anchorTop + anchor.height;

  const xs = [anchorLeft, anchorRight - menu.width, anchorLeft >= 0 ? window.width - menu.width : 0];
  const x = xs.find((it) => it >= 0 && it + menu.width <= window.width) ?? anchorRight - menu.width;

  const ys = [
    Math.max(anchorBottom, margin),
    anchorTop - menu.height,
    anchorTop - menu.height / 2,
    window.height - menu.height - margin,
  ];
  const y = ys.find((it) => it >= margin && it + menu.height <= window.height - margin) ?? anchorTop - menu.height;

  return { left: window.left + x, top: window.top + y };
}

/**
 * The window a native popup is placed in, as Compose's `PopupLayout` gives it to the provider: the field in the
 * activity window's own coordinates, which start at the top of the screen (the app draws under the status bar), and
 * the size of the visible frame between the system bars. So the menu's 48 dp top margin is counted from the top of
 * the screen, not from under the status bar: a menu the room above the field just holds opens there, as on the
 * phone (07 before | after re-check, the «Ίσον σε» menu).
 */
export function visibleWindow(doc: Document): Box {
  const view = doc.defaultView;
  const style = view?.getComputedStyle(doc.documentElement);
  const inset = (name: string) => parseFloat(style?.getPropertyValue(`--ion-safe-area-${name}`) ?? '') || 0;
  return {
    left: 0,
    top: 0,
    width: (view?.innerWidth ?? 0) - inset('left') - inset('right'),
    height: (view?.innerHeight ?? 0) - inset('top') - inset('bottom'),
  };
}

/**
 * Puts an `ion-popover.lbm-dropdown-menu` where [dropdownMenuPosition] says, once its content is there (its
 * `willPresent`): Ionic's own placement covers the field when the menu does not fit under it, and spans the field's
 * width. The place goes to `theme/controls.scss` as `--lbm-menu-left` / `--lbm-menu-top`. At `willPresent` the
 * items may not be laid out yet, so the menu is placed again each time its size changes until it starts to close:
 * a menu that only later turns out taller than the room under the field moves above it, as native does.
 * The menu's size is its layout size: during the md enter animation its box is scaled down (`scale(0.8)`), and a
 * menu placed by that box would sit lower by a fifth of its height and cover the field (seen on the phone).
 */
export function placeDropdownMenu(popover: HTMLElement, anchor: Element): void {
  const content = popover.shadowRoot?.querySelector<HTMLElement>('.popover-content');
  if (!content) return;
  const place = () => {
    const { left, top } = dropdownMenuPosition(
      anchor.getBoundingClientRect(),
      { width: content.offsetWidth, height: content.offsetHeight },
      visibleWindow(popover.ownerDocument),
    );
    popover.style.setProperty('--lbm-menu-left', `${left}px`);
    popover.style.setProperty('--lbm-menu-top', `${top}px`);
  };
  place();
  const view = popover.ownerDocument.defaultView;
  if (!view?.ResizeObserver) return;
  const observer = new view.ResizeObserver(place);
  observer.observe(content);
  popover.addEventListener('ionPopoverWillDismiss', () => observer.disconnect(), { once: true });
}
