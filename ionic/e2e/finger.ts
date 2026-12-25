import { type Locator, expect } from '@playwright/test';

/** A finger's width, in CSS pixels. */
const FINGER = 48;

/**
 * Every one of [controls] is a finger wide and tall. It waits for them first: `all()` does not, and a page asked before
 * it was drawn passed with nothing measured (ClickUp 1amndjnxdpw).
 */
export async function expectFingerWide(controls: Locator, where: string): Promise<void> {
  await expect(controls.first(), `${where}: a control`).toBeVisible();
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    // To two decimals: a control that still slides in measures 47.9998.
    const side = box && Math.round(Math.min(box.width, box.height) * 100) / 100;
    expect(side, `${where}: ${await control.innerText()}`).toBeGreaterThanOrEqual(FINGER);
  }
}
