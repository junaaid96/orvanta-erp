import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards';
import { ROLES } from '../../core/layout/nav';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'reorder' },
  { path: 'reorder', loadComponent: () => import('./reorder.page'), title: 'Smart reorder · Orvanta' },
  { path: 'cash-flow', canMatch: [roleGuard], data: { roles: ROLES.FINANCE }, loadComponent: () => import('./cash-flow.page'), title: 'Cash-flow forecast · Orvanta' },
  { path: 'anomalies', canMatch: [roleGuard], data: { roles: ROLES.FINANCE }, loadComponent: () => import('./anomalies.page'), title: 'Anomaly radar · Orvanta' },
] satisfies Routes;
