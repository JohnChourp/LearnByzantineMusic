import { TestBed } from '@angular/core/testing';

import { RowMenuComponent } from './row-menu.component';

describe('RowMenuComponent', () => {
  function made() {
    const menu = TestBed.runInInjectionContext(() => new RowMenuComponent());
    const chosen: string[] = [];
    menu.chosen.subscribe((id) => chosen.push(id));
    return { menu, chosen };
  }

  it('opens on the ⋮ and says the chosen line only once the menu has closed', () => {
    const { menu, chosen } = made();
    menu.show(new Event('click'));
    expect(menu.open()).toBe(true);
    menu.pick('rename');
    expect(menu.open()).toBe(false);
    expect(chosen).toEqual([]);
    menu.closed();
    expect(chosen).toEqual(['rename']);
  });

  it('says nothing when the menu closes without a choice', () => {
    const { menu, chosen } = made();
    menu.show(new Event('click'));
    menu.closed();
    menu.show(new Event('click'));
    menu.closed();
    expect(chosen).toEqual([]);
  });

  it('keeps a choice made while its menu is still closing, and opens again only once it is gone', () => {
    const { menu, chosen } = made();
    menu.show(new Event('click'));
    menu.pick('rename');
    menu.show(new Event('click'));
    menu.pick('delete');
    expect(menu.open()).toBe(false);
    menu.closed();
    expect(chosen).toEqual(['rename']);
    menu.show(new Event('click'));
    expect(menu.open()).toBe(true);
  });

  it('moves between the lines with the arrows, wrapping round, and gives focus back to the ⋮', () => {
    const { menu } = made();
    const list = document.createElement('div');
    list.innerHTML = '<button role="menuitem">a</button><button role="menuitem">b</button>';
    document.body.append(list);
    const [first, second] = Array.from(list.querySelectorAll('button'));
    menu.presented(list);
    expect(document.activeElement).toBe(first);
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true });
      list.addEventListener('keydown', (e) => menu.keydown(e as KeyboardEvent), { once: true });
      document.activeElement?.dispatchEvent(event);
    };
    press('ArrowDown');
    expect(document.activeElement).toBe(second);
    press('ArrowDown');
    expect(document.activeElement).toBe(first);
    press('ArrowUp');
    expect(document.activeElement).toBe(second);

    const anchor = document.createElement('span');
    anchor.innerHTML = '<ion-button tabindex="0"></ion-button>';
    document.body.append(anchor);
    menu.closed(anchor);
    expect(document.activeElement).toBe(anchor.querySelector('ion-button'));
    list.remove();
    anchor.remove();
  });
});
