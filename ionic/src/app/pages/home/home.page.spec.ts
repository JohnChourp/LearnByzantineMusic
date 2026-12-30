import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../../i18n/transloco';
import { LearningProgress } from '../../learning/learning-progress';
import { stubTickingDate } from '../../logic/testing/ticking-date';
import { TheoryNavigation } from '../../modes/theory-navigation';
import { PRACTICE_LOG_KEY, PracticeLogStore } from '../../practice/practice-log-store';

import { HomePage } from './home.page';

/** Practised on Friday 25 and Saturday 26 December 2026. */
const LOG = JSON.stringify({
  schemaVersion: 1,
  days: ['2026-12-25', '2026-12-26'].map((date) => ({ date, sessions: 1, minutes: 5 })),
});

/** The home left open on screen (ClickUp 1amndjnx99e); what its cards say is `home-cards.spec.ts`. */
describe('HomePage', () => {
  let fixture: ComponentFixture<HomePage>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideAppTransloco(),
        { provide: NavController, useValue: {} },
        { provide: TheoryNavigation, useValue: {} },
        { provide: LearningProgress, useValue: { completedSteps: () => Promise.resolve(new Set<string>()) } },
      ],
    });
    await firstValueFrom(TestBed.inject(TranslocoService).load('el'));
    TestBed.inject(PracticeLogStore).useStore({
      get: ({ key }) => Promise.resolve({ value: key === PRACTICE_LOG_KEY ? LOG : null }),
      set: () => Promise.resolve(),
    });
    fixture = TestBed.createComponent(HomePage);
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const text = (testId: string) =>
    (fixture.nativeElement as HTMLElement)
      .querySelector(`[data-testid="${testId}"]`)
      ?.textContent?.replace(/\s+/g, ' ')
      .trim() ?? '';

  /** Moves the clock by [millis], with the timers and the reads they start. */
  async function pass(millis: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(millis);
    fixture.detectChanges();
  }

  it('moves the tone at the vespers hour, and the tone and the practice at midnight, until it closes', async () => {
    vi.setSystemTime(new Date(2026, 11, 26, 11, 59));
    fixture.componentInstance.ionViewWillEnter();

    await pass(59_999);
    expect(text('home-weekly-tone')).toContain('Αυτή την εβδομάδα: Δ’ Ήχος');
    expect(text('home-weekly-tone')).not.toContain('Από τον εσπερινό απόψε');

    await pass(1);
    expect(text('home-weekly-tone')).toContain('Από τον εσπερινό απόψε: Πλάγιος του Α’');
    expect(text('home-practice-status')).toBe('Σήμερα ✓ · Συνέχεια ημερών: 2');

    await pass(12 * 60 * 60_000);
    expect(text('home-weekly-tone')).toContain('Αυτή την εβδομάδα: Πλάγιος του Α’');
    expect(text('home-weekly-tone')).not.toContain('Από τον εσπερινό απόψε');
    expect(text('home-practice-status')).toBe('Όχι ακόμη σήμερα · Συνέχεια ημερών: 2');

    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not lose a vespers hour that falls while it reads the clock', async () => {
    vi.useRealTimers();
    stubTickingDate(new Date(2026, 11, 26, 11, 59, 59, 999));
    try {
      fixture.componentInstance.ionViewWillEnter();
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(text('home-weekly-tone')).toContain('Από τον εσπερινό απόψε: Πλάγιος του Α’');
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
