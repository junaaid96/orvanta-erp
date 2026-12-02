import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards';
import { ROLES } from '../../core/layout/nav';

export default [
  { path: '', pathMatch: 'full', canMatch: [roleGuard], data: { roles: ROLES.TILL }, loadComponent: () => import('./terminal.page'), title: 'POS terminal · Orvanta' },
  { path: 'sales', canMatch: [roleGuard], data: { roles: ROLES.POS_READ }, loadComponent: () => import('./sales.page'), title: 'Receipts · Orvanta' },
  { path: 'sales/:id', canMatch: [roleGuard], data: { roles: ROLES.POS_READ }, loadComponent: () => import('./sale-detail.page'), title: 'Receipt · Orvanta' },
  { path: 'sessions', canMatch: [roleGuard], data: { roles: ROLES.POS_READ }, loadComponent: () => import('./sessions.page'), title: 'Register sessions · Orvanta' },
  { path: 'sessions/:id', canMatch: [roleGuard], data: { roles: ROLES.POS_READ }, loadComponent: () => import('./session-detail.page'), title: 'Session report · Orvanta' },
  { path: 'reports', canMatch: [roleGuard], data: { roles: ROLES.FINANCE }, loadComponent: () => import('./reports.page'), title: 'POS reports · Orvanta' },
] satisfies Routes;
