import { TestBed } from '@angular/core/testing';

import { MetronomePrefs } from '../../../audio/metronome-prefs';
import { TimeExamplePlayer } from '../../../audio/time-example-player';
import { TIME_EQUATIONS } from '../../../logic/theory/time-characters';

import { TimePage } from './time.page';

describe('TimePage (review of PR 213)', () => {
  function setUp() {
    let resolveBpm: (bpm: number) => void = () => undefined;
    const play = vi.fn(() => Promise.resolve());
    TestBed.configureTestingModule({
      providers: [
        { provide: TimeExamplePlayer, useValue: { play, stop: vi.fn() } },
        {
          provide: MetronomePrefs,
          useValue: { savedBpm: () => new Promise<number>((resolve) => (resolveBpm = resolve)) },
        },
      ],
    });
    const page = TestBed.runInInjectionContext(() => new TimePage());
    return { page, play, resolveBpm: (bpm: number) => resolveBpm(bpm) };
  }

  it('drops a start overtaken by leaving the page while the tempo was being read', async () => {
    const { page, play, resolveBpm } = setUp();
    const started = page.toggleEquation(TIME_EQUATIONS['gorgo']);
    page.ionViewWillLeave();
    resolveBpm(80);
    await started;
    expect(play).not.toHaveBeenCalled();
    expect(page.now()).toBeNull();
    page.ngOnDestroy();
  });

  it('plays a start nothing overtook', async () => {
    const { page, play, resolveBpm } = setUp();
    const started = page.toggleEquation(TIME_EQUATIONS['gorgo']);
    resolveBpm(80);
    await started;
    expect(play).toHaveBeenCalledTimes(1);
    page.ngOnDestroy();
  });

  it('works out each reveal once, for every equation it shows', () => {
    const { page } = setUp();
    const gorgo = TIME_EQUATIONS['gorgo'];
    expect(page.schedule(gorgo)).toBe(page.schedule(gorgo));
    for (const equation of Object.values(TIME_EQUATIONS))
      expect(page.schedule(equation).parts.length).toBeGreaterThan(0);
    page.ngOnDestroy();
  });
});
