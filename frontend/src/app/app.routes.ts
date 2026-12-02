import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { authGuard, guestGuard, roleGuard } from './core/auth/guards';
import { ROLES } from './core/layout/nav';
import { Shell } from './core/layout/shell';

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.page'), title: 'Sign in · Orvanta' },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: () => (inject(AuthService).role() === 'CASHIER' ? '/pos' : '/dashboard') },
      { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.page'), title: 'Dashboard · Orvanta' },
      { path: 'inventory', loadChildren: () => import('./features/inventory/inventory.routes') },
      { path: 'sales', loadChildren: () => import('./features/sales/sales.routes') },
      { path: 'purchasing', loadChildren: () => import('./features/purchasing/purchasing.routes') },
      {
        path: 'accounting',
        canMatch: [roleGuard],
        data: { roles: ROLES.FINANCE },
        loadChildren: () => import('./features/accounting/accounting.routes'),
      },
      { path: 'hr', loadChildren: () => import('./features/hr/hr.routes') },
      { path: 'projects', loadChildren: () => import('./features/projects/projects.routes') },
      { path: 'pos', loadChildren: () => import('./features/pos/pos.routes') },
      { path: 'insights', loadChildren: () => import('./features/insights/insights.routes') },
      { path: 'ai', loadChildren: () => import('./features/ai/ai.routes') },
      { path: 'admin', loadChildren: () => import('./features/admin/admin.routes') },
    ],
  },
  { path: '**', loadComponent: () => import('./features/auth/not-found.page'), title: 'Not found · Orvanta' },
];
