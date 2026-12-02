import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'assistant' },
  { path: 'assistant', loadComponent: () => import('./assistant.page'), title: 'AI assistant · Orvanta' },
  { path: 'reports', loadComponent: () => import('./report-builder.page'), title: 'Report builder · Orvanta' },
] satisfies Routes;
