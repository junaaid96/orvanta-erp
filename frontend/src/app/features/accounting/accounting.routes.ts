import { Routes } from '@angular/router';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'reports' },
  { path: 'accounts', loadComponent: () => import('./accounts.page'), title: 'Chart of accounts · Orvanta' },
  { path: 'journal', loadComponent: () => import('./journal.page'), title: 'Journal · Orvanta' },
  { path: 'journal/:id', loadComponent: () => import('./journal-detail.page'), title: 'Journal entry · Orvanta' },
  { path: 'expenses', loadComponent: () => import('./expenses.page'), title: 'Expenses · Orvanta' },
  { path: 'reports', loadComponent: () => import('./reports.page'), title: 'Financial reports · Orvanta' },
] satisfies Routes;
