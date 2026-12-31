import { type Locator, type Page, expect, test } from '@playwright/test';

import { expectFingerWide } from './finger';
import { openFromOutside } from './from-outside';

// «8 Ήχοι» (ClickUp 1amndjntq9b, PRs 5 and 6a of subtask 07), against the native `EightModesScreen`.
const PREFIX = 'CapacitorStorage.';

/** A page past its first run, unless a test asks for one: the tour would stand over the controls. */
const SEEN = { voice_range_offered: 'true', eight_modes_tour_shown: 'true' };

async function seed(page: Page, given: Record<string, string> = {}): Promise<void> {
  const prefs = { ...SEEN, ...given };
  await page.addInitScript(
    ([prefix, stored]) => {
      localStorage.setItem(`${prefix}app_language_onboarding_completed`, 'true');
      for (const [key, value] of Object.entries(stored)) localStorage.setItem(`${prefix}${key}`, value);
    },
    [PREFIX, prefs] as const,
  );
}

/** What the tests ask of an `ion-content`. */
interface IonContent {
  getScrollElement(): Promise<HTMLElement>;
  scrollToTop(ms: number): Promise<void>;
}

function stored(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), `${PREFIX}${key}`);
}

/**
 * Stands in for the microphone, which headless Chromium has none of: a steady tone at [hz] (moved through
 * `window.lbmTone`), silence for null, or a refusal.
 */
async function fakeMicrophone(page: Page, hz: number | null | 'refused'): Promise<void> {
  await page.addInitScript((given) => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (given === 'refused') throw new DOMException('Permission denied', 'NotAllowedError');
      const context = new AudioContext();
      const out = context.createMediaStreamDestination();
      if (given !== null) {
        const tone = context.createOscillator();
        tone.frequency.value = given;
        tone.connect(out);
        tone.start();
        Object.assign(window, { lbmTone: tone });
      }
      await context.resume();
      return out.stream;
    };
  }, hz);
}

/** The singer moves to [hz] the moment [button] is tapped, not before. */
async function singAtTap(button: Locator, hz: number): Promise<void> {
  await button.evaluate((element, to) => {
    const move = (): void => {
      (window as unknown as { lbmTone: OscillatorNode }).lbmTone.frequency.value = to;
    };
    element.addEventListener('click', move, { capture: true, once: true });
  }, hz);
}

test('«8 Ήχοι» opens from its tile; the legend, the picker, the ladder to hold, the timbre, the shift and the details', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/');
  await page.getByTestId('home-tile-eight_modes').click();
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('lesson-title')).toHaveText('Κλίμακες των 8 Ήχων');

  // The four γένη, the Α΄'s diatonic lit; the three-octave ladder with the base in every octave.
  await expect(modes.getByTestId('modes-genus')).toHaveCount(4);
  await expect(modes.locator('.genus-chip--current')).toHaveText('Διατονικό');
  await expect(modes.getByTestId('modes-picker')).toContainText('Α’ Ήχος');
  await expect(modes.getByTestId('ladder-pill')).toHaveCount(22);
  await expect(modes.locator('.pill--tonic')).toHaveText(['Πα΄΄', 'Πα΄', 'Πα', 'Πα,']);
  await expect(modes.getByTestId('modes-readout')).toHaveText('οι αριθμοί δείχνουν τα μόρια κάθε διαστήματος');

  // Held, a φθόγγος sounds and lights; dragged, the next one takes over; let go, it stops.
  const pill = modes.getByTestId('ladder-pill').nth(10);
  await pill.scrollIntoViewIfNeeded();
  const box = await pill.boundingBox();
  if (!box) throw new Error('no pill');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(modes.getByTestId('modes-readout')).toHaveText(`Ακούγεται: ${(await pill.innerText()).trim()}`);
  await expect(pill).toHaveClass(/pill--active/);
  await expect(modes.getByTestId('ladder-active-line')).toBeVisible();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 48);
  await expect(pill).not.toHaveClass(/pill--active/);
  await page.mouse.up();
  await expect(modes.locator('.pill--active')).toHaveCount(0);
  await expect(modes.getByTestId('modes-readout')).toHaveText('οι αριθμοί δείχνουν τα μόρια κάθε διαστήματος');

  // Another mode: its γένος lights, the details follow, and the pick is kept under the native name.
  await modes.getByTestId('modes-picker').click();
  await expect(page.getByTestId('modes-option')).toHaveCount(8);
  await page.getByTestId('modes-option').nth(6).click();
  // The menu closes a moment later and gives the focus back to the picker, which scrolls the page up to it. Not waited
  // for, that could come between measuring the slider below and the tap on it (1amndjnxbwf).
  await expect(modes.getByTestId('modes-picker')).toBeFocused();
  await expect(modes.getByTestId('modes-picker')).toContainText('Β’ Ήχος');
  await expect(modes.locator('.genus-chip--current')).toHaveText('Μαλακό χρωματικό');
  await expect(modes.getByTestId('modes-details-name')).toHaveText('Β’ Ήχος');
  await expect(modes.getByTestId('modes-details-section')).toHaveCount(8);
  // The στιχηραρικά: the base and the system, then the dominants, the range, the cadences and the final cadences, each with
  // its own text.
  await expect(modes.getByTestId('modes-details-section').nth(3).locator('.field__value')).toHaveText([
    'Δι· μερικές φορές ο Βου και πολύ σπάνια ο Νη',
    'Διαπασών',
    'Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω',
    'Από τον Νη ως τον Νη΄· μερικές φορές ως τον Βου΄',
    /^Ατελείς: Βου, Δι· σπανίως: κάτω Νη, υψηλός Ζω\s+Εντελείς: δεν τις ορίζει η Επιτροπή του 1881$/,
    'Δεν το ορίζει η Επιτροπή του 1881',
  ]);
  // The μεταβολές, by style (1amndjnwybd).
  await expect(modes.getByTestId('modes-details-section').nth(5)).toContainText(
    /Στιχηραρικά και παπαδικά:\s+Αντί για τον Δι, η βάση είναι μερικές φορές ο Βου και πολύ σπάνια ο Νη\./,
  );
  // The έλξεις, with their size in μόρια and the line break between the two sentences (1amndjnwybd).
  await expect(modes.getByTestId('modes-details-section').nth(6)).toContainText(
    /Γα: δίεση 4 μόρια προς τον Δι, στην ανάβαση\.\s+Στην κατάβαση προς τον Βου επιστρέφει στη θέση του\./,
  );
  // After them, for every ήχος, the way to the page of the accidentals (1amndjnwyba).
  await expect(modes.getByTestId('modes-details-section').nth(6).locator('[data-topic]')).toHaveText([
    '«Υφέσεις και διέσεις»',
  ]);
  // The φθορές, each beside its sign, which is drawn large enough to read (1amndjnwyb3, 14).
  const phthores = modes.getByTestId('modes-phthora');
  await expect(phthores).toHaveText([
    /Γίνεται Δι, βάση χρωματικού τετραχόρδου\./,
    /Γίνεται Νη, κορυφή του τετραχόρδου\./,
  ]);
  await expect(phthores.locator('svg text')).toHaveText(['\u{1d0c3}', '\u{1d0c4}']);
  for (const sign of await phthores.locator('svg').all()) expect((await sign.boundingBox())!.width).toBeGreaterThan(36);
  await expect.poll(() => stored(page, 'selected_mode_key')).toBe('second');

  await modes.getByTestId('modes-timbre').nth(1).click();
  await expect(modes.getByTestId('modes-timbre').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => stored(page, 'selected_tone_timbre')).toBe('SOFT');

  // The shift is the mode's own: a tap up the slider is kept for the Β΄, and «Επαναφορά» brings it back.
  await expect(modes.getByTestId('modes-shift-value')).toHaveText('0 μόρια (προεπιλογή)');
  const slider = modes.getByTestId('modes-shift-slider');
  await slider.scrollIntoViewIfNeeded();
  const track = await slider.boundingBox();
  if (!track) throw new Error('no slider');
  await page.mouse.click(track.x + track.width * 0.75, track.y + track.height / 2);
  await expect(modes.getByTestId('modes-shift-value')).toHaveText(/^\+\d+ μόρια$/);
  const moved = (await modes.getByTestId('modes-shift-value').innerText()).replace(/\D/g, '');
  // A screen reader hears the same text on the knob, not the bare number.
  await expect(slider.locator('[role="slider"]')).toHaveAttribute(
    'aria-valuetext',
    await modes.getByTestId('modes-shift-value').innerText(),
  );
  await expect.poll(() => stored(page, 'mode_base_shift_moria_second')).toBe(moved);
  await modes.getByTestId('modes-shift-reset').click();
  await expect(modes.getByTestId('modes-shift-value')).toHaveText('0 μόρια (προεπιλογή)');
  await expect(modes.getByTestId('modes-global-shift')).toHaveCount(0);

  // The ☰ opens the pages menu.
  await modes.getByTestId('lesson-menu').click();
  await expect(page.getByTestId('pages-menu-search')).toBeVisible();
});

test('the tone card opens «8 Ήχοι» on its mode once, and the voice’s shift is named', async ({ page }) => {
  await seed(page, { selected_mode_key: 'varys', global_base_shift_moria: '-4' });
  await page.goto('/lessons/eight-modes?mode=third');
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('modes-picker')).toContainText('Γ’ Ήχος');
  await expect(modes.getByTestId('modes-global-shift')).toContainText('-4 μόρια');
  expect(await stored(page, 'selected_mode_key')).toBe('varys');

  await page.goto('/lessons/eight-modes');
  await expect(modes.getByTestId('modes-picker')).toContainText('Βαρύς');
});

// Βαρύς is built from Νη and its ison is held on Γα: the page has to mark the second (ClickUp 1amndjnwyb3).
test('the ladder and the keyboard mark the φθόγγος the ison names as the base', async ({ page }) => {
  await seed(page, { selected_mode_key: 'varys' });
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('modes-ison-selector')).toContainText('Γα (βάση)');
  await expect(modes.locator('.pill--tonic')).toHaveText(['Γα΄', 'Γα', 'Γα,']);
  await expect(modes.getByTestId('ladder-pill').last()).toHaveAccessibleName(/^Φθόγγος Νη,, 42 μόρια πάνω από τη βάση/);

  await modes.getByTestId('modes-view-keyboard').click();
  await expect(modes.getByTestId('keyboard-key')).toHaveText(['Νη΄', 'Ζω', 'Κε', 'Δι', 'Γα', 'Βου', 'Πα', 'Νη']);
  await expect(modes.locator('.key--tonic')).toHaveText(['Γα']);
});

test('the «8 Ήχοι» controls are a finger wide', async ({ page }) => {
  // In the smallest letters, where a control as wide as its word is at its narrowest.
  await seed(page, { app_font_step: '20' });
  await page.goto('/lessons/eight-modes');
  await expect(page.getByTestId('ladder-pill')).toHaveCount(22);
  // The pills are drawn 26 px high, as the native ones: the whole column is what a finger presses. A link inside the
  // details' text is a word of it, as the native ClickableSpan.
  await expectFingerWide(
    page.locator('app-eight-modes button:not(.pill):not(.link), app-eight-modes ion-range'),
    '/lessons/eight-modes',
  );
});

test('the ison, «Ίσον σε…», «Πού είμαι» and the απήχημα', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');

  // Off, the ison says what it is for; on, which φθόγγος it holds, the base of the Α΄.
  const state = modes.getByTestId('modes-ison-state');
  await expect(state).toHaveText('Άναψε το ισοκράτημα για να ψάλλεις πάνω σε σταθερή βάση.');
  await modes.getByTestId('modes-ison-toggle').click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Πα');
  await expect(modes.getByTestId('modes-ison-selector')).toContainText('Πα (βάση)');

  // «Ίσον σε…»: the δεσπόζοντες first, then the others, then the way back to the base.
  await modes.getByTestId('modes-ison-selector').click();
  const options = page.getByTestId('modes-ison-option');
  await expect(options.first()).toHaveText('Δι');
  await options.first().click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Δι');
  // The menu has closed (its animation too) before it is opened again.
  await expect(options.first()).toBeHidden();
  await modes.getByTestId('modes-ison-selector').click();
  await page.getByTestId('modes-ison-reset').click();
  await expect(page.getByTestId('modes-ison-reset')).toBeHidden();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Πα');

  // A new ήχος moves the ison to its own base.
  await modes.getByTestId('modes-picker').click();
  await page.getByTestId('modes-option').nth(6).click();
  await expect(state).toHaveText('Ισοκράτημα στον φθόγγο Δι');

  await expect(modes.getByTestId('modes-mirror-message')).toHaveText(
    'Άνοιξε το μικρόφωνο και ψάλε: σου λέει σε ποιον φθόγγο είσαι και πόσα μόρια μακριά.',
  );
  // It judges on the scale alone, and says so (1amndjnwycf).
  await expect(modes.getByTestId('modes-mirror-attractions')).toHaveText(
    'Οι έλξεις δεν υπολογίζονται: ένας φθόγγος με έλξη μπορεί να φανεί έξω, ή σαν τον διπλανό του.',
  );

  // «Άκου το απήχημα» lights its syllables in turn, and the same button stops it.
  const play = modes.getByTestId('modes-apichima-play');
  await play.scrollIntoViewIfNeeded();
  await play.click();
  await expect(modes.locator('.apichima__syllable--active')).toHaveCount(1);
  await expect(play).toHaveText(/Σταμάτα/);
  await play.click();
  await expect(modes.locator('.apichima__syllable--active')).toHaveCount(0);
  await expect(play).toHaveText(/Άκου το απήχημα/);
});

test('the first visit shows the five-stop tour once, «Χρόα» after the ladder', async ({ page }) => {
  await seed(page, { eight_modes_tour_shown: 'false' });
  await page.goto('/lessons/eight-modes');
  const tour = page.getByTestId('modes-tour');
  await expect(tour).toContainText('1 / 5');
  await expect(tour).toContainText('Διάλεξε ήχο');
  await expect(page.locator('[data-tour="mode"]')).toHaveClass(/tour-target/);
  for (const title of ['Πάτα έναν φθόγγο', 'Χρόα', 'Ισοκράτημα', 'Πού είμαι']) {
    await page.getByTestId('modes-tour-next').click();
    await expect(tour).toContainText(title);
  }
  await expect(page.locator('[data-tour="mirror"]')).toHaveClass(/tour-target/);
  await expect(page.getByTestId('modes-tour-next')).toHaveText('Τέλος');
  await page.getByTestId('modes-tour-next').click();
  await expect(tour).toHaveCount(0);
  await expect.poll(() => stored(page, 'eight_modes_tour_shown')).toBe('true');
});

test('the first visit offers «Βρες τη φωνή σου» before the tour, as the native Compose dialog', async ({ page }) => {
  await seed(page, { voice_range_offered: 'false', eight_modes_tour_shown: 'false' });
  await fakeMicrophone(page, null);
  await page.goto('/lessons/eight-modes');
  const dialog = page.getByTestId('voice-dialog');
  await expect(dialog).toContainText('Βρες τη φωνή σου');
  await expect(dialog).toContainText('Περίπου 30 δευτερόλεπτα');
  await expect(page.getByTestId('modes-tour')).toHaveCount(0);

  // 320 dp wide, 20 dp corners on the surface, the screen dimmed by 60 % (measured on the native app).
  const window = page.locator('ion-modal.lbm-voice-dialog');
  // Named by `aria-label`: Ionic moves only that into its `role=dialog` (an `aria-labelledby` stayed on the host).
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Βρες τη φωνή σου');
  const content = window.locator('.modal-wrapper');
  await expect(content).toHaveCSS('width', '320px');
  await expect(content).toHaveCSS('border-top-left-radius', '20px');
  await expect(content).toHaveCSS('background-color', 'rgb(255, 252, 247)');
  await expect(window.locator('ion-backdrop')).toHaveCSS('opacity', '0.6');
  await expect(dialog.locator('h2')).toHaveCSS('font-weight', '700');
  await expect(dialog.locator('h2')).toHaveCSS('margin-bottom', '16px');
  await expect(dialog).toHaveCSS('padding-top', '24px');

  // «Όχι τώρα» grey, «Ξεκίνα» brown and semibold, both a finger tall.
  const dismiss = dialog.getByTestId('voice-dismiss');
  const next = dialog.getByTestId('voice-next');
  await expect(dismiss).toHaveText('Όχι τώρα');
  await expect(dismiss).toHaveCSS('color', 'rgb(101, 86, 68)');
  await expect(dismiss).toHaveCSS('font-weight', '400');
  await expect(next).toHaveText('Ξεκίνα');
  await expect(next).toHaveCSS('color', 'rgb(122, 78, 36)');
  await expect(next).toHaveCSS('font-weight', '600');
  await expect(next).toHaveCSS('min-height', '48px');

  // «Ξεκίνα» listens for the lowest note; «Έτοιμο» waits for a held one.
  await next.click();
  await expect(dialog).toContainText('Ψάλε τον χαμηλότερο φθόγγο');
  await expect(dialog.getByTestId('voice-hint')).toHaveText('Περιμένω να ακούσω…');
  await expect(next).toHaveText('Έτοιμο');
  await expect(next).toBeDisabled();
  await expect(dismiss).toHaveText('Ακύρωση');

  // «Ακύρωση» ends the offer for good; the tour follows.
  await dismiss.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('modes-tour')).toContainText('1 / 5');
  await expect.poll(() => stored(page, 'voice_range_offered')).toBe('true');
  expect(await stored(page, 'eight_modes_tour_shown')).toBe('false');
});

test('a shortcut that opens another page sets the voice test’s offer aside, unanswered', async ({ page }) => {
  await seed(page, { voice_range_offered: 'false' });
  await page.goto('/lessons/eight-modes');
  const offer = page.getByTestId('voice-dialog');
  await expect(offer).toBeVisible();
  await openFromOutside(page, 'shortcut');
  await expect(page).toHaveURL(/recordings/);
  await expect(offer).toHaveCount(0);
  expect(await stored(page, 'voice_range_offered')).toBe('false');
  await page.goBack();
  await expect(offer).toBeVisible();
});

test('a tap outside the voice test’s offer ends it too, and marks it offered', async ({ page }) => {
  await seed(page, { voice_range_offered: 'false' });
  await page.goto('/');
  await page.getByTestId('home-tile-eight_modes').click();
  const dialog = page.getByTestId('voice-dialog');
  await expect(dialog).toBeVisible();
  await page.locator('ion-modal.lbm-voice-dialog ion-backdrop').click({ position: { x: 10, y: 10 } });
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => stored(page, 'voice_range_offered')).toBe('true');
  await expect(page.getByTestId('modes-tour')).toHaveCount(0);
});

test('the audio pauses once the ison and the microphone are off, and wakes with the ison (1amndjnwf24)', async ({
  page,
}) => {
  test.setTimeout(45_000);
  await seed(page);
  await fakeMicrophone(page, 220);
  // The app's context is the first one made; the stand-in microphone has its own.
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        const kept = window as unknown as { lbmAudio?: AudioContext };
        kept.lbmAudio ??= this;
      }
    };
  });
  const audio = (): Promise<string | undefined> =>
    page.evaluate(() => (window as unknown as { lbmAudio?: AudioContext }).lbmAudio?.state);
  const devtools = await page.context().newCDPSession(page);
  const worklets = new Set<string>();
  devtools.on('WebAudio.audioNodeCreated', ({ node }) => {
    if (node.nodeType === 'AudioWorklet') worklets.add(node.nodeId);
  });
  devtools.on('WebAudio.audioNodeWillBeDestroyed', ({ nodeId }) => worklets.delete(nodeId));
  await devtools.send('WebAudio.enable');
  await page.goto('/lessons/eight-modes');
  const ison = page.getByTestId('modes-ison-toggle');
  const mirror = page.getByTestId('modes-mirror-toggle');

  await ison.click();
  await expect.poll(audio).toBe('running');
  await mirror.click();
  await expect(page.getByTestId('modes-mirror-message')).toContainText('Νη');
  expect(worklets.size).toBe(2);
  await mirror.click();
  // The microphone's reader has ended, so the browser frees it: only the tones' worklet is left.
  const left = async (): Promise<number> => {
    await devtools.send('HeapProfiler.collectGarbage');
    return worklets.size;
  };
  await expect.poll(left).toBe(1);
  await ison.click();
  await expect.poll(audio, { timeout: 20_000 }).toBe('suspended');

  await ison.click();
  await expect.poll(audio).toBe('running');
});

test('«Βρες τη φωνή σου» hears the held notes, and «Εφαρμογή» gives the voice’s shift to the page', async ({
  page,
}) => {
  await seed(page, { voice_range_offered: 'false' });
  await fakeMicrophone(page, 220);
  await page.goto('/');
  await page.getByTestId('home-tile-eight_modes').click();
  const dialog = page.getByTestId('voice-dialog');
  const hint = dialog.getByTestId('voice-hint');
  const next = dialog.getByTestId('voice-next');

  /** «Ξεκίνα» (the microphone opens on 220 Hz), the low note held, then the high one, up to the suggestion. */
  async function sing(): Promise<void> {
    await next.click();
    await expect(hint).toHaveText('Ακούω: 220 Hz');
    await expect(next).toBeEnabled();
    // The high note starts as «Έτοιμο» ends the low one.
    await singAtTap(next, 440);
    await next.click();
    await expect(dialog).toContainText('Τώρα τον ψηλότερο');
    await expect(hint).toHaveText('Ακούω: 440 Hz');
    await expect(next).toBeEnabled();
    await next.click();
    await expect(dialog).toContainText('από 220 έως 440 Hz — περίπου 1,0 οκτάβες');
  }

  await sing();
  const shift = /καθολική μεταφορά βάσης ([+-]\d+) μόρια/.exec((await dialog.textContent()) ?? '')?.[1];
  expect(shift).toBeDefined();
  await expect(dialog.getByTestId('voice-dismiss')).toHaveText('Όχι');
  await expect(next).toHaveText('Εφαρμογή');

  // Whatever the dialog shows until it is gone: it fades out as it was, not as «already your shift».
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { lbmVoiceTexts: seen });
    new MutationObserver(() =>
      seen.push(document.querySelector('[data-testid="voice-dialog"]')?.textContent ?? ''),
    ).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await next.click();
  await expect(dialog).toHaveCount(0);
  const faded = await page.evaluate(() => (window as unknown as { lbmVoiceTexts: string[] }).lbmVoiceTexts);
  expect(faded.some((text) => text.includes('ταιριάζει ήδη'))).toBe(false);
  await expect.poll(() => stored(page, 'global_base_shift_moria')).toBe(String(Number(shift)));
  await expect(page.getByTestId('modes-global-shift')).toContainText(shift!);

  // Offered again (the flag reset, back home and in), the same voice now matches the shift in force.
  await page.evaluate((key) => localStorage.setItem(key, 'false'), `${PREFIX}voice_range_offered`);
  await page.goBack();
  await page.getByTestId('home-tile-eight_modes').click();
  await sing();
  await expect(dialog).toContainText('ταιριάζει ήδη');
  await expect(dialog.getByTestId('voice-dismiss')).toHaveCount(0);
  await expect(next).toHaveText('Κλείσιμο');
});

test('the voice test says when the microphone is refused', async ({ page }) => {
  await seed(page, { voice_range_offered: 'false' });
  await fakeMicrophone(page, 'refused');
  await page.goto('/lessons/eight-modes');
  const dialog = page.getByTestId('voice-dialog');
  await dialog.getByTestId('voice-next').click();
  await expect(dialog.getByTestId('voice-hint')).toHaveText(
    'Χρειάζεται η άδεια του μικροφώνου για να σε ακούσει η εφαρμογή.',
  );
  await expect(dialog.getByTestId('voice-next')).toBeDisabled();
});

test('«Πληκτρολόγιο»: one octave of big keys, played with the ladder’s tones (869f4tqcn)', async ({ page }) => {
  await seed(page);
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');
  await expect(modes.getByTestId('modes-view-ladder')).toHaveAttribute('aria-pressed', 'true');

  await modes.getByTestId('modes-view-keyboard').click();
  await expect(modes.getByTestId('modes-view-keyboard')).toHaveAttribute('aria-pressed', 'true');
  await expect(modes.getByTestId('ladder-pill')).toHaveCount(0);
  await expect(modes.getByTestId('keyboard-octave').nth(1)).toHaveAttribute('aria-pressed', 'true');
  const keys = modes.getByTestId('keyboard-key');
  await expect(keys).toHaveCount(8);
  for (const key of await keys.all()) {
    const box = await key.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(40);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(200);
  }

  // Held, a key sounds and lights; dragged to the next, it takes over; let go, it stops.
  const key = keys.nth(3);
  await key.scrollIntoViewIfNeeded();
  const box = await key.boundingBox();
  if (!box) throw new Error('no key');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(modes.getByTestId('modes-readout')).toHaveText(`Ακούγεται: ${(await key.innerText()).trim()}`);
  await expect(key).toHaveClass(/key--active/);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 1.5);
  await expect(keys.nth(4)).toHaveClass(/key--active/);
  await page.mouse.up();
  await expect(modes.locator('.key--active')).toHaveCount(0);

  // Another octave shows its own φθόγγοι; the ladder comes back as it was.
  const middle = (await keys.allInnerTexts()).map((text) => text.trim());
  await modes.getByTestId('keyboard-octave').nth(0).click();
  await expect(keys).toHaveCount(8);
  await expect.poll(async () => (await keys.allInnerTexts()).map((text) => text.trim())).not.toEqual(middle);
  await modes.getByTestId('modes-view-ladder').click();
  await expect(modes.getByTestId('ladder-pill')).toHaveCount(22);

  // Back to the keyboard: the octave chosen before is still the one shown.
  await modes.getByTestId('modes-view-keyboard').click();
  await expect(modes.getByTestId('keyboard-octave').nth(0)).toHaveAttribute('aria-pressed', 'true');
});

test('«Χρόα»: Κλιτόν on Α΄ changes the ladder, is kept for the mode, and «Επαναφορά» clears it (1amndjnu38p)', async ({
  page,
}) => {
  await seed(page, { selected_mode_key: 'first' });
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');
  const card = modes.getByTestId('modes-chroa-card');
  const cells = async (): Promise<string> =>
    (await modes.locator('app-scale-ladder .cell').allInnerTexts()).map((text) => text.trim()).join(',');
  await expect(card.getByTestId('modes-chroa-none')).toHaveAttribute('aria-checked', 'true');
  // Top → bottom, one octave: Πα΄–Νη 12, Νη–Ζω 8, Ζω–Κε 10, Κε–Δι 12, Δι–Γα 12, Γα–Βου 8, Βου–Πα 10.
  expect(await cells()).toContain('12,8,10,12,12,8,10');

  await card.getByTestId('modes-chroa-KLITON').click();
  await expect(card.getByTestId('modes-chroa-KLITON')).toHaveAttribute('aria-checked', 'true');
  await expect(card.getByTestId('modes-chroa-summary')).toHaveText('Κλιτόν στον Δι: Βου +4, Γα +8 μόρια');
  // Πα 14 Βου 12 Γα 4 Δι, read top → bottom.
  await expect.poll(cells).toContain('12,8,10,12,4,12,14');
  await expect(modes.locator('app-scale-ladder .cell--chroa').first()).toBeVisible();
  await expect(modes.getByTestId('ladder-pill-delta').first()).toHaveText('+8');
  expect(await stored(page, 'eight_modes_chroa_first')).toBe('KLITON');

  // «Τι είναι;» opens the theory, with a diagram for each χρόα that fits.
  await card.getByTestId('modes-chroa-info').click();
  const sheet = page.locator('app-chroa-sheet');
  await expect(sheet.getByText('Χρόες: Ζυγός, Κλιτόν, Σπάθη')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Χρόες: Ζυγός, Κλιτόν, Σπάθη');
  await expect(sheet.locator('svg.diagram')).toHaveCount(3);
  // Its two captions, «Χωρίς χρόα» and «Με χρόα …», read as two (1amndjnxdtu).
  const gaps = await sheet.locator('svg.diagram').evaluateAll((diagrams) =>
    diagrams.map((diagram) => {
      const [before, after] = Array.from(diagram.querySelectorAll('.diagram__caption'), (caption) =>
        caption.getBoundingClientRect(),
      );
      return after.left - before.right;
    }),
  );
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(12);
  await sheet.getByTestId('modes-chroa-sheet-close').click();
  await expect(sheet).toHaveCount(0);

  await page.reload();
  await expect(modes.getByTestId('modes-chroa-KLITON')).toHaveAttribute('aria-checked', 'true');
  await modes.getByTestId('modes-shift-reset').click();
  await expect(modes.getByTestId('modes-chroa-none')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(cells).toContain('12,8,10,12,12,8,10');
  expect(await stored(page, 'eight_modes_chroa_first')).toBe('');
});

test('«Φθορά»: Νη on Γα on Πλ. Δ΄ changes the ladder and its names, is kept, and gives way to a χρόα (1amndjnwyan)', async ({
  page,
}) => {
  await seed(page, { selected_mode_key: 'plagal_fourth' });
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');
  const card = modes.getByTestId('modes-phthora-card');
  const summary = card.getByTestId('modes-phthora-summary');
  const pill = (name: string): Locator => modes.getByTestId('ladder-pill').filter({ hasText: name });
  const cells = async (): Promise<string> =>
    (await modes.locator('app-scale-ladder .cell').allInnerTexts()).map((text) => text.trim()).join(',');
  await expect(card.getByTestId('modes-phthora-none')).toHaveAttribute('aria-checked', 'true');
  await expect(card.getByTestId('modes-phthora-on-GA')).toHaveCount(0);
  // Top → bottom, one octave from Πα΄, three times over. Νη on Γα gives the same scale from another φθόγγος, so only the
  // whole row tells the two apart.
  const octaves = (moria: string): string => Array(3).fill(moria).join(',');
  await expect.poll(cells).toBe(octaves('12,8,10,12,12,8,10'));

  // Two taps: the φθορά, then its φθόγγος.
  await card.getByTestId('modes-phthora-DIATONIC_NI').click();
  await expect(summary).toHaveText('Διατονική φθορά (Νη) στον Νη: δεν μετακινείται κανένας φθόγγος.');
  await expect(modes.getByTestId('modes-chroa-summary')).toHaveText('Χωρίς χρόα: πάνω στη σκάλα είναι φθορά.');
  expect(await cells()).toBe(octaves('12,8,10,12,12,8,10'));
  await card.getByTestId('modes-phthora-on-GA').click();
  await expect(summary).toHaveText('Διατονική φθορά (Νη) στον Γα: Κε −2, Ζω −4 μόρια');
  await expect.poll(cells).toBe(octaves('12,12,8,10,12,8,10'));
  await expect(pill('Γα ως Νη')).toHaveCount(1);
  await expect(pill('Κε ως Βου')).toContainText('−2');
  await expect(modes.locator('app-scale-ladder app-phthora-sign')).toHaveCount(3);
  expect(await stored(page, 'eight_modes_phthora_plagal_fourth')).toBe('DIATONIC_NI:GA');
  await expectFingerWide(card.getByRole('radio'), '«Φθορά»');

  // «Τι είναι;»: the one chosen, before and after, and every sign.
  await card.getByTestId('modes-phthora-info').click();
  const sheet = page.locator('app-phthora-sheet');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Φθορές');
  await expect(sheet.locator('svg.diagram')).toHaveAccessibleName(
    /Διατονική φθορά \(Νη\) στον Γα\. Μετακινούνται: Κε −2, Ζω −4\./,
  );
  await expect(sheet.getByTestId('modes-phthora')).toHaveCount(13);
  await sheet.getByTestId('modes-phthora-sheet-close').click();
  await expect(sheet).toHaveCount(0);

  await page.reload();
  await expect(modes.getByTestId('modes-phthora-DIATONIC_NI')).toHaveAttribute('aria-checked', 'true');
  await expect(modes.getByTestId('modes-phthora-on-GA')).toHaveAttribute('aria-checked', 'true');

  // The keys show it too.
  await modes.getByTestId('modes-view-keyboard').click();
  await expect(
    modes.getByTestId('keyboard-key').filter({ hasText: 'Γα ως Νη' }).locator('app-phthora-sign'),
  ).toBeVisible();

  // One at a time.
  await modes.getByTestId('modes-chroa-KLITON').click();
  await expect(modes.getByTestId('modes-phthora-none')).toHaveAttribute('aria-checked', 'true');
  expect(await stored(page, 'eight_modes_phthora_plagal_fourth')).toBe('');
  await modes.getByTestId('modes-phthora-ENHARMONIC').click();
  await expect(modes.getByTestId('modes-chroa-none')).toHaveAttribute('aria-checked', 'true');
  await modes.getByTestId('modes-shift-reset').click();
  await expect(modes.getByTestId('modes-phthora-none')).toHaveAttribute('aria-checked', 'true');

  // The mode's card opens the page of all the signs.
  await modes.locator('[data-topic="phthores"]').click();
  await expect(page.locator('app-theory-topic').getByTestId('theory-topic-title')).toHaveText('Φθορές');
});

for (const language of ['el', 'en']) {
  test(`«Φθορά» on the narrowest phone with the largest letters: no word past its card or on another (${language}, 1amndjnwyan)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await seed(page, {
      selected_mode_key: 'first',
      app_font_step: '100',
      app_language_code: language,
      eight_modes_phthora_first: 'PLAGAL_SECOND_PA:VOU',
    });
    await page.goto('/lessons/eight-modes');
    const modes = page.locator('app-eight-modes');
    const card = modes.getByTestId('modes-phthora-card');
    await expect(card.getByTestId('modes-phthora-on-VOU')).toHaveAttribute('aria-checked', 'true');
    await page.evaluate(() => document.fonts.ready);
    expect(await card.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    // Each chip and rung holds its words, and its sign and its move stand clear of them.
    const wrong = await modes
      .locator('app-phthora-card [role="radio"], app-scale-ladder .pill, app-mode-keyboard .key')
      .evaluateAll((controls) =>
        controls.flatMap((control) => {
          const box = control.getBoundingClientRect();
          const words = [...control.childNodes].filter(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim(),
          );
          const range = document.createRange();
          range.selectNodeContents(words[0]);
          const name = range.getBoundingClientRect();
          const beside = [...control.querySelectorAll('app-phthora-sign, .pill__delta')].map((e) =>
            e.getBoundingClientRect(),
          );
          const meet = beside.some(
            (r) =>
              Math.min(r.right, name.right) - Math.max(r.left, name.left) > 1 &&
              Math.min(r.bottom, name.bottom) - Math.max(r.top, name.top) > 1,
          );
          return !meet && name.left >= box.left && name.right <= box.right ? [] : [control.textContent!.trim()];
        }),
      );
    expect(wrong).toEqual([]);
  });
}

test('«Κλίμακα»: Πλ. Β΄ on its mixed scale, kept for the mode, and «Επαναφορά» brings its own back (1amndjnwyb3)', async ({
  page,
}) => {
  await seed(page, { selected_mode_key: 'plagal_second' });
  await page.goto('/lessons/eight-modes');
  const modes = page.locator('app-eight-modes');
  const own = modes.getByTestId('modes-scale-own');
  const second = modes.getByTestId('modes-scale-second');
  const cells = async (): Promise<string> =>
    (await modes.locator('app-scale-ladder .cell').allInnerTexts()).map((text) => text.trim()).join(',');
  await expect(own).toHaveText('Χρωματική');
  await expect(own).toHaveAttribute('aria-checked', 'true');
  // Top → bottom, one octave: Πα΄–Νη 4, Νη–Ζω 20, Ζω–Κε 6, Κε–Δι 12, Δι–Γα 4, Γα–Βου 20, Βου–Πα 6.
  await expect.poll(cells).toContain('4,20,6,12,4,20,6');

  // By the keys of a radio group.
  await own.focus();
  await page.keyboard.press('ArrowRight');
  await expect(second).toHaveAttribute('aria-checked', 'true');
  await expect(second).toBeFocused();
  await expect(second).toHaveText('Μικτή');
  await expect(modes.getByTestId('modes-scale-note')).toContainText('όπως στον Δ΄ ήχο');
  await expect.poll(cells).toContain('12,8,10,12,4,20,6');
  expect(await stored(page, 'eight_modes_second_scale_plagal_second')).toBe('true');

  await page.reload();
  await expect(second).toHaveAttribute('aria-checked', 'true');
  await modes.getByTestId('modes-shift-reset').click();
  await expect(own).toHaveAttribute('aria-checked', 'true');
  await expect.poll(cells).toContain('4,20,6,12,4,20,6');

  // A mode of one scale has nothing to choose.
  await modes.getByTestId('modes-picker').click();
  await page.getByTestId('modes-option').first().click();
  await expect(modes.locator('app-scale-choice')).toHaveCount(0);
});

test('a finger moving down in the scrolled theory of «Χρόα» scrolls it back, and closes the sheet only from its top (1amndjnu38p)', async ({
  page,
}) => {
  await seed(page);
  await page.goto('/lessons/eight-modes');
  await page.getByTestId('modes-chroa-info').click();
  const sheet = page.locator('app-chroa-sheet');
  await expect(sheet.locator('svg.diagram').first()).toBeVisible();
  const scrolled = (): Promise<number> =>
    sheet.locator('ion-content').evaluate(async (content) => {
      return (await (content as unknown as IonContent).getScrollElement()).scrollTop;
    });
  const touch = await page.context().newCDPSession(page);
  const swipe = async (from: number, to: number): Promise<void> => {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: from }] });
    for (let i = 1; i <= 15; i++) {
      const y = from + ((to - from) * i) / 15;
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y }] });
      await page.waitForTimeout(16);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // The text glides on, and the sheet settles.
    await page.waitForTimeout(1000);
  };
  // Ionic's own opening animation ends before the sheet takes a finger.
  await page.waitForTimeout(800);

  await swipe(600, 200);
  const down = await scrolled();
  expect(down).toBeGreaterThan(200);
  await swipe(250, 400);
  await expect(sheet).toBeVisible();
  expect(await scrolled()).toBeLessThan(down);

  await sheet.locator('ion-content').evaluate((content) => (content as unknown as IonContent).scrollToTop(0));
  await swipe(250, 650);
  await expect(sheet).toHaveCount(0);
});
