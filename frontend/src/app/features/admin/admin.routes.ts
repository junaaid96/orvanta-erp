import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards';
import { ROLES } from '../../core/layout/nav';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'audit' },
  { path: 'users', canMatch: [roleGuard], data: { roles: ROLES.ADMINS }, loadComponent: () => import('./users.page'), title: 'Users · Orvanta' },
  { path: 'audit', canMatch: [roleGuard], data: { roles: ROLES.FINANCE }, loadComponent: () => import('./audit.page'), title: 'Audit trail · Orvanta' },
  { path: 'settings', canMatch: [roleGuard], data: { roles: ['ADMIN'] }, loadComponent: () => import('./settings.page'), title: 'Settings · Orvanta' },
] satisfies Routes;
