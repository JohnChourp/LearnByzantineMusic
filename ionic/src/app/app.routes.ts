import type { Routes } from '@angular/router';

import { pocRoutes } from './poc.routes';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage),
  },
  ...pocRoutes,
  {
    path: '**',
    redirectTo: '',
  },
];
