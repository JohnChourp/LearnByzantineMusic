import { pocRoutes } from '../../poc.routes';
import { pocRoutes as productionPocRoutes } from '../../poc.routes.prod';

import { LADDER } from './audio-poc.page';

describe('audio PoC page', () => {
  it('plays the first-mode diatonic ladder, 12-10-8-12-12-10-8 μόρια', () => {
    const steps = LADDER.slice(1).map((step, i) => step.moria - LADDER[i].moria);
    expect(steps).toEqual([12, 10, 8, 12, 12, 10, 8]);
    expect(LADDER[LADDER.length - 1].moria).toBe(72);
  });

  it('is routed in debug builds and absent from production', () => {
    expect(pocRoutes.map((route) => route.path)).toEqual(['poc/audio']);
    expect(productionPocRoutes).toEqual([]);
  });
});
