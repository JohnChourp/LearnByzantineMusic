import type { Routes } from '@angular/router';

import { pocRoutes } from './poc.routes';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage),
  },
  {
    // The look of subtask 04 (ClickUp 1amndjntq98) in one page, to set beside the native app.
    path: 'showcase',
    loadComponent: () => import('./pages/showcase/showcase.page').then((m) => m.ShowcasePage),
  },
  ...pocRoutes,
  {
    path: '**',
    redirectTo: '',
  },
];
