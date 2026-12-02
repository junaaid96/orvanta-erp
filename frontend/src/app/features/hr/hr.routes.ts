import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/guards';
import { ROLES } from '../../core/layout/nav';

export default [
  { path: '', pathMatch: 'full', redirectTo: 'leave' },
  { path: 'employees', canMatch: [roleGuard], data: { roles: ROLES.HR }, loadComponent: () => import('./employees.page'), title: 'Employees · Orvanta' },
  { path: 'leave', loadComponent: () => import('./leave.page'), title: 'Leave · Orvanta' },
  { path: 'payroll', canMatch: [roleGuard], data: { roles: ROLES.PAYROLL }, loadComponent: () => import('./payroll.page'), title: 'Payroll · Orvanta' },
  { path: 'payroll/:id', canMatch: [roleGuard], data: { roles: ROLES.PAYROLL }, loadComponent: () => import('./payroll-detail.page'), title: 'Payroll run · Orvanta' },
] satisfies Routes;
