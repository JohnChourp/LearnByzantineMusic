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
});
