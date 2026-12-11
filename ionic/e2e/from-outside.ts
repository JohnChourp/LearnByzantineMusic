import type { Page } from '@playwright/test';

interface Root {
  shortcuts: { open(id: string): Promise<void> };
  reminders: { openPractice(): Promise<void> };
}

/**
 * Opens a page as the phone does, over whatever is on the screen: the shortcut «Νέα ηχογράφηση» or «Ίσο», or a tap on
 * the practice reminder. The browser has neither, so the app's own handler is called (`AppComponent`).
 */
export async function openFromOutside(page: Page, way: 'shortcut' | 'ison' | 'reminder'): Promise<void> {
  await page.evaluate(async (way) => {
    const { ng } = window as unknown as { ng: { getComponent(element: Element): Root } };
    const { shortcuts, reminders } = ng.getComponent(document.querySelector('app-root')!);
    if (way === 'reminder') await reminders.openPractice();
    else await shortcuts.open(way === 'ison' ? 'ison' : 'new_recording');
  }, way);
}
