import type { Routes } from '@angular/router';

/**
 * The audio PoC of gate subtask 02 (ClickUp 1amndjntq96), in debug builds only: the production build
 * replaces this file with `poc.routes.prod.ts` (angular.json `fileReplacements`), so the page is not
 * even bundled there.
 */
export const pocRoutes: Routes = [
  {
    path: 'poc/audio',
    loadComponent: () => import('./pages/audio-poc/audio-poc.page').then((m) => m.AudioPocPage),
  },
];
